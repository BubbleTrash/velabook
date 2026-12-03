import React, { useMemo, useState } from 'react';
import {
  Ban,
  BellRing,
  Calendar,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Columns3,
  CreditCard,
  FlaskConical,
  Gift,
  History,
  Layers,
  List,
  Mail,
  MessageSquare,
  Plus,
  Receipt,
  Repeat,
  RotateCcw,
  Trash2,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import {
  Appointment,
  AppointmentStatus,
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
  WaitlistEntry,
} from '../types/studio';
import {
  createWalkInAppointment,
  deleteBlockedTime,
  deleteFormulaLog,
  deleteWaitlistEntry,
  refundAppointmentPoints,
  saveBlockedTime,
  saveFormulaLog,
  sendClientReminderNotification,
  updateAppointmentStatus,
  updateClientCrm,
  updateWaitlistStatus,
} from '../services/studioData';
import {
  addDays,
  buildEmailReminderHref,
  buildSmsReminderHref,
  buildWaitlistSmsHref,
  formatCurrency,
  formatDisplayDate,
  formatDuration,
  formatShortDate,
  formatTime12h,
  getStudioProviders,
  parseDateStr,
  timeToMinutes,
  toDateStr,
} from '../utils/scheduling';
import { AdminCatalogViews, AdminSettingsTab } from './AdminCatalogViews';
import { AdminReportsAndReviews } from './AdminReportsAndReviews';
import { PaymentQrPanel } from './PaymentQrPanel';
import { ReceiptModal } from './ReceiptModal';

type AdminTab = 'schedule' | 'services' | 'catalog' | 'clients' | 'reports' | 'settings';
type ScheduleViewMode = 'day' | 'week' | 'list';

interface AdminDashboardProps {
  onExitAdmin: () => void;
}

const PIXELS_PER_HOUR = 72;

interface PositionedAppointment {
  apt: Appointment;
  startMin: number;
  endMin: number;
  lane: number;
  laneCount: number;
}

/**
 * Computes non-overlapping horizontal columns for concurrent appointments
 * (e.g. multiple stylists booked at the same time).
 */
function layoutDayAppointments(dayApts: Appointment[]): PositionedAppointment[] {
  const sorted = [...dayApts]
    .map((apt) => {
      const startMin = timeToMinutes(apt.startTime);
      const endMin = startMin + Math.max(15, apt.durationMinutes);
      return { apt, startMin, endMin };
    })
    .sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);

  const items: PositionedAppointment[] = [];
  const activeEnds: number[] = [];

  for (const entry of sorted) {
    let assignedLane = -1;
    for (let i = 0; i < activeEnds.length; i++) {
      if (activeEnds[i] <= entry.startMin) {
        assignedLane = i;
        break;
      }
    }
    if (assignedLane === -1) {
      assignedLane = activeEnds.length;
      activeEnds.push(entry.endMin);
    } else {
      activeEnds[assignedLane] = entry.endMin;
    }
    items.push({ ...entry, lane: assignedLane, laneCount: 1 });
  }

  // Compute max overlapping lane count per connected overlap cluster
  for (let i = 0; i < items.length; i++) {
    let maxLane = items[i].lane;
    for (let j = 0; j < items.length; j++) {
      if (items[i].startMin < items[j].endMin && items[i].endMin > items[j].startMin) {
        if (items[j].lane > maxLane) maxLane = items[j].lane;
      }
    }
    items[i].laneCount = maxLane + 1;
  }

  return items;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onExitAdmin }) => {
  const {
    businessConfig,
    services,
    appointments,
    waitlist,
    orders,
    clients,
    blockedTimes,
    clientPackages,
    giftCards,
    formulaLogs,
    showToast,
  } = useStudio();

  const todayStr = toDateStr(new Date());
  const [activeTab, setActiveTab] = useState<AdminTab>('schedule');
  const [scheduleView, setScheduleView] = useState<ScheduleViewMode>('day');
  const [calendarDate, setCalendarDate] = useState<string>(todayStr);
  const [providerFilter, setProviderFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'upcoming' | 'completed' | 'cancelled'>(
    'upcoming'
  );

  const [selectedApt, setSelectedApt] = useState<Appointment | null>(null);
  const [checkoutTarget, setCheckoutTarget] = useState<Appointment | null>(null);
  const [checkoutMethod, setCheckoutMethod] = useState<PaymentMethod>('cash');
  const [checkoutTipDollars, setCheckoutTipDollars] = useState<string>('0');
  const [checkoutPackageId, setCheckoutPackageId] = useState<string>('');
  const [checkoutGiftCardId, setCheckoutGiftCardId] = useState<string>('');
  const [receiptApt, setReceiptApt] = useState<Appointment | null>(null);

  const [showWalkInModal, setShowWalkInModal] = useState(false);
  const [showBlockModal, setShowBlockModal] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const studioProviders = useMemo(
    () => getStudioProviders(businessConfig, services),
    [businessConfig, services]
  );

  // Walk-in & recurring series form state
  const [walkInClientId, setWalkInClientId] = useState('walk_in');
  const [walkInName, setWalkInName] = useState('');
  const [walkInPhone, setWalkInPhone] = useState('');
  const [walkInEmail, setWalkInEmail] = useState('');
  const [walkInServiceIds, setWalkInServiceIds] = useState<string[]>([]);
  const [walkInProvider, setWalkInProvider] = useState('');
  const [walkInDate, setWalkInDate] = useState(todayStr);
  const [walkInTime, setWalkInTime] = useState('11:00');
  const [walkInNotes, setWalkInNotes] = useState('');
  const [walkInRepeatWeeks, setWalkInRepeatWeeks] = useState<number>(0);
  const [walkInRepeatCount, setWalkInRepeatCount] = useState<number>(3);
  const [walkInWaitlistSource, setWalkInWaitlistSource] = useState<WaitlistEntry | null>(null);

  // Time block form state (provider-scoped)
  const [blockProvider, setBlockProvider] = useState('All');
  const [blockDate, setBlockDate] = useState(todayStr);
  const [blockStart, setBlockStart] = useState('12:00');
  const [blockDuration, setBlockDuration] = useState(60);
  const [blockReason, setBlockReason] = useState('Lunch Break');

  // Client CRM search, editor, visit history & formula logs
  const [clientSearch, setClientSearch] = useState('');
  const [editingClientUid, setEditingClientUid] = useState<string | null>(null);
  const [expandedHistoryUid, setExpandedHistoryUid] = useState<string | null>(null);
  const [crmNotes, setCrmNotes] = useState('');
  const [crmPhone, setCrmPhone] = useState('');
  const [crmPoints, setCrmPoints] = useState(0);

  // Timestamped Stylist Formula Log form state (used in CRM & Appointment Detail Drawer)
  const [formulaFormKey, setFormulaFormKey] = useState<string | null>(null);
  const [fmlDate, setFmlDate] = useState(todayStr);
  const [fmlService, setFmlService] = useState('');
  const [fmlStylist, setFmlStylist] = useState(businessConfig.ownerName || 'Owner');
  const [fmlMix, setFmlMix] = useState('');
  const [fmlProcessing, setFmlProcessing] = useState('');
  const [savingFormula, setSavingFormula] = useState(false);

  const activeWaitlist = useMemo(
    () => waitlist.filter((w) => w.status === 'waiting' || w.status === 'notified'),
    [waitlist]
  );

  // Computed Studio KPIs
  const kpis = useMemo(() => {
    const todayCount = appointments.filter(
      (a) => a.dateStr === todayStr && a.status !== 'cancelled'
    ).length;
    const upcomingCount = appointments.filter(
      (a) => a.dateStr >= todayStr && (a.status === 'pending' || a.status === 'accepted')
    ).length;
    const completedRevenue = appointments
      .filter((a) => a.status === 'completed')
      .reduce((sum, a) => sum + a.finalPriceCents + (a.tipCents || 0), 0);
    const activeOrdersRevenue = orders
      .filter((o) => o.status === 'completed')
      .reduce((sum, o) => sum + o.totalCents, 0);
    const openOrders = orders.filter((o) => o.status === 'placed' || o.status === 'ready').length;
    return {
      todayCount,
      upcomingCount,
      totalRevenueCents: completedRevenue + activeOrdersRevenue,
      openOrders,
    };
  }, [appointments, orders, todayStr]);

  const providerFilteredAppointments = useMemo(() => {
    if (providerFilter === 'All') return appointments;
    return appointments.filter((a) => a.providerName === providerFilter);
  }, [appointments, providerFilter]);

  const filteredListAppointments = useMemo(() => {
    return providerFilteredAppointments
      .filter((a) => {
        if (statusFilter === 'upcoming') {
          return a.dateStr >= todayStr && (a.status === 'pending' || a.status === 'accepted');
        }
        if (statusFilter === 'completed') return a.status === 'completed';
        if (statusFilter === 'cancelled') return a.status === 'cancelled';
        return true;
      })
      .sort((a, b) => `${a.dateStr} ${a.startTime}`.localeCompare(`${b.dateStr} ${b.startTime}`));
  }, [providerFilteredAppointments, statusFilter, todayStr]);

  // Day calendar calculations
  const startHour = Math.max(6, Math.floor(timeToMinutes(businessConfig.openTime) / 60));
  const endHour = Math.min(23, Math.ceil(timeToMinutes(businessConfig.closeTime) / 60));
  const hoursList = useMemo(() => {
    const arr: number[] = [];
    for (let h = startHour; h < Math.max(startHour + 1, endHour); h++) {
      arr.push(h);
    }
    return arr;
  }, [startHour, endHour]);

  const dayStartMin = startHour * 60;
  const totalGridHeight = hoursList.length * PIXELS_PER_HOUR;

  const dayAppointments = useMemo(() => {
    const list = providerFilteredAppointments.filter(
      (a) => a.dateStr === calendarDate && a.status !== 'cancelled'
    );
    return layoutDayAppointments(list);
  }, [providerFilteredAppointments, calendarDate]);

  const dayBlocks = useMemo(() => {
    return blockedTimes.filter((b) => {
      if (!b.active || b.dateStr !== calendarDate) return false;
      if (providerFilter !== 'All' && b.providerName && b.providerName !== 'All' && b.providerName !== providerFilter) {
        return false;
      }
      return true;
    });
  }, [blockedTimes, calendarDate, providerFilter]);

  // Week calendar dates (Sunday..Saturday containing calendarDate)
  const weekDays = useMemo(() => {
    const base = parseDateStr(calendarDate);
    const sundayOffset = -base.getDay();
    return Array.from({ length: 7 }, (_, i) => {
      const ds = addDays(calendarDate, sundayOffset + i);
      const dObj = parseDateStr(ds);
      const dayApts = providerFilteredAppointments
        .filter((a) => a.dateStr === ds && a.status !== 'cancelled')
        .sort((a, b) => a.startTime.localeCompare(b.startTime));
      const dayBlks = blockedTimes.filter(
        (b) =>
          b.active &&
          b.dateStr === ds &&
          (providerFilter === 'All' || !b.providerName || b.providerName === 'All' || b.providerName === providerFilter)
      );
      return {
        dateStr: ds,
        weekday: dObj.toLocaleDateString('en-US', { weekday: 'short' }),
        dayNum: dObj.getDate(),
        isToday: ds === todayStr,
        isClosed: !businessConfig.workDays.includes(dObj.getDay()),
        appointments: dayApts,
        blocks: dayBlks,
      };
    });
  }, [calendarDate, providerFilteredAppointments, blockedTimes, providerFilter, todayStr, businessConfig.workDays]);

  const filteredClients = useMemo(() => {
    if (!clientSearch.trim()) return clients;
    const q = clientSearch.toLowerCase();
    return clients.filter(
      (c) =>
        c.displayName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q)
    );
  }, [clients, clientSearch]);

  const openWalkInAt = (dateStr: string, startTime: string) => {
    setWalkInClientId('walk_in');
    setWalkInWaitlistSource(null);
    setWalkInDate(dateStr);
    setWalkInTime(startTime);
    setWalkInRepeatWeeks(0);
    setWalkInRepeatCount(3);
    setWalkInProvider(
      providerFilter !== 'All' ? providerFilter : studioProviders[0] || businessConfig.ownerName
    );
    if (walkInServiceIds.length === 0 && services[0]) {
      setWalkInServiceIds([services[0].id]);
    }
    setShowWalkInModal(true);
  };

  const openRebookFromAppointment = (apt: Appointment, weeksAhead = 4) => {
    setWalkInClientId(apt.clientId || 'walk_in');
    setWalkInWaitlistSource(null);
    setWalkInName(apt.clientName);
    setWalkInPhone(apt.clientPhone || '');
    setWalkInEmail(apt.clientEmail || '');
    setWalkInServiceIds(apt.serviceIds && apt.serviceIds.length > 0 ? apt.serviceIds : [apt.serviceId]);
    setWalkInProvider(apt.providerName);
    setWalkInDate(addDays(apt.dateStr, weeksAhead * 7));
    setWalkInTime(apt.startTime);
    setWalkInNotes(apt.notes || '');
    setWalkInRepeatWeeks(weeksAhead);
    setWalkInRepeatCount(2);
    setSelectedApt(null);
    setShowWalkInModal(true);
  };

  const openBookFromWaitlist = (entry: WaitlistEntry) => {
    setWalkInClientId(entry.clientId || 'walk_in');
    setWalkInWaitlistSource(entry);
    setWalkInName(entry.clientName);
    setWalkInPhone(entry.clientPhone || '');
    setWalkInEmail(entry.clientEmail || '');
    setWalkInServiceIds(entry.serviceId ? [entry.serviceId] : services[0] ? [services[0].id] : []);
    setWalkInProvider(entry.providerName || studioProviders[0] || businessConfig.ownerName);
    setWalkInDate(entry.dateStr);
    setWalkInTime(
      entry.preferredWindow === 'morning'
        ? '10:00'
        : entry.preferredWindow === 'evening'
          ? '17:30'
          : '13:00'
    );
    setWalkInNotes(entry.notes || 'Booked from waitlist');
    setWalkInRepeatWeeks(0);
    setShowWalkInModal(true);
  };

  const openCheckoutModal = (apt: Appointment) => {
    setCheckoutTarget(apt);
    setCheckoutMethod(apt.paymentMethod && apt.paymentMethod !== 'unpaid' ? apt.paymentMethod : 'cash');
    setCheckoutTipDollars(apt.tipCents ? (apt.tipCents / 100).toFixed(2) : '0');
    setCheckoutPackageId('');
    setCheckoutGiftCardId('');
  };

  const openFormulaForm = (params: {
    formKey: string;
    dateStr?: string;
    serviceName?: string;
    stylistName?: string;
  }) => {
    setFormulaFormKey(params.formKey);
    setFmlDate(params.dateStr || todayStr);
    setFmlService(params.serviceName || services[0]?.name || 'Color / Gloss');
    setFmlStylist(params.stylistName || studioProviders[0] || businessConfig.ownerName);
    setFmlMix('');
    setFmlProcessing('');
  };

  const handleSaveFormulaLog = async (params: {
    clientId: string;
    clientName: string;
    appointmentId?: string;
  }) => {
    if (!fmlMix.trim()) {
      showToast('Enter the color/treatment formula mix first.', 'error');
      return;
    }
    setSavingFormula(true);
    try {
      await saveFormulaLog({
        clientId: params.clientId,
        clientName: params.clientName,
        appointmentId: params.appointmentId,
        serviceName: fmlService || 'Color / Treatment',
        stylistName: fmlStylist || businessConfig.ownerName,
        dateStr: fmlDate || todayStr,
        formulaText: fmlMix,
        processingNotes: fmlProcessing,
      });
      setFormulaFormKey(null);
      setFmlMix('');
      setFmlProcessing('');
      showToast('Formula logged to client history!', 'success');
    } catch {
      showToast('Could not save formula log.', 'error');
    } finally {
      setSavingFormula(false);
    }
  };

  const toggleWalkInService = (id: string) => {
    setWalkInServiceIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      }
      return prev.length < 10 ? [...prev, id] : prev;
    });
  };

  const selectedWalkInServices = useMemo(() => {
    const map = new Map(services.map((s) => [s.id, s]));
    const resolved = walkInServiceIds
      .map((id) => map.get(id))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
    return resolved.length > 0 ? resolved : services[0] ? [services[0]] : [];
  }, [services, walkInServiceIds]);

  const handleStatusChange = async (
    apt: Appointment,
    nextStatus: AppointmentStatus,
    checkoutOpts?: {
      paymentMethod: PaymentMethod;
      tipCents: number;
      clientPackageId?: string;
      giftCardId?: string;
      giftCardApplyCents?: number;
      openReceipt?: boolean;
    }
  ) => {
    setBusyId(apt.id);
    try {
      const redeemed = await updateAppointmentStatus({
        appointment: apt,
        newStatus: nextStatus,
        loyaltyPointsPerDollar: businessConfig.loyaltyPointsPerDollar,
        paymentMethod: checkoutOpts?.paymentMethod,
        tipCents: checkoutOpts?.tipCents,
        clientPackageId: checkoutOpts?.clientPackageId,
        giftCardId: checkoutOpts?.giftCardId,
        giftCardApplyCents: checkoutOpts?.giftCardApplyCents,
      });
      const updatedApt: Appointment = {
        ...apt,
        status: nextStatus,
        paymentMethod: checkoutOpts?.paymentMethod ?? apt.paymentMethod,
        tipCents: checkoutOpts?.tipCents ?? apt.tipCents,
        packageRedeemedId: checkoutOpts?.clientPackageId || apt.packageRedeemedId,
        packageRedeemedTitle: redeemed?.packageRedeemedTitle || apt.packageRedeemedTitle,
        giftCardCode: redeemed?.giftCardCode || apt.giftCardCode,
        giftCardAppliedCents: redeemed?.giftCardAppliedCents ?? apt.giftCardAppliedCents,
        pointsRefunded:
          nextStatus === 'cancelled' && (apt.pointsRedeemed || 0) > 0
            ? true
            : apt.pointsRefunded,
      };
      if (selectedApt?.id === apt.id) {
        setSelectedApt(updatedApt);
      }
      if (checkoutTarget?.id === apt.id) {
        setCheckoutTarget(null);
      }
      if (checkoutOpts?.openReceipt) {
        setReceiptApt(updatedApt);
      }
      showToast(
        nextStatus === 'completed'
          ? redeemed?.packageRedeemedTitle
            ? `Redeemed 1 session from ${redeemed.packageRedeemedTitle}!`
            : redeemed?.giftCardAppliedCents
              ? `Checkout complete (${formatCurrency(redeemed.giftCardAppliedCents)} gift card applied)!`
              : 'Checkout recorded & loyalty points awarded!'
          : nextStatus === 'cancelled' && (apt.pointsRedeemed || 0) > 0 && !apt.pointsRefunded
            ? `Cancelled & refunded ${apt.pointsRedeemed} loyalty pts.`
            : `Appointment marked ${nextStatus}.`,
        'success'
      );
    } catch (err) {
      if (err instanceof Error && err.message === 'PACKAGE_EXHAUSTED') {
        showToast('That prepaid package has no active sessions remaining.', 'error');
      } else if (err instanceof Error && err.message === 'GIFTCARD_UNAVAILABLE') {
        showToast('That gift certificate is inactive or has $0 remaining.', 'error');
      } else {
        showToast('Could not update appointment status.', 'error');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleRefundPoints = async (apt: Appointment) => {
    setBusyId(apt.id);
    try {
      await refundAppointmentPoints(apt);
      if (selectedApt?.id === apt.id) {
        setSelectedApt({ ...apt, pointsRefunded: true });
      }
      showToast(`Refunded ${apt.pointsRedeemed} loyalty points to ${apt.clientName}.`, 'success');
    } catch {
      showToast('Could not refund loyalty points.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleSendInAppReminder = async (apt: Appointment) => {
    setBusyId(apt.id);
    try {
      await sendClientReminderNotification(apt, businessConfig.name);
      showToast(`In-app reminder sent to ${apt.clientName}.`, 'success');
    } catch {
      showToast('Could not send reminder.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateWalkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedWalkInServices.length === 0) {
      showToast('Add a service first before creating a booking.', 'info');
      return;
    }
    try {
      const result = await createWalkInAppointment({
        clientId: walkInClientId,
        clientName: walkInName,
        clientEmail: walkInEmail,
        clientPhone: walkInPhone,
        services: selectedWalkInServices,
        providerName: walkInProvider || studioProviders[0] || businessConfig.ownerName,
        dateStr: walkInDate,
        startTime: walkInTime,
        notes: walkInNotes,
        repeatEveryWeeks: walkInRepeatWeeks,
        repeatCount: walkInRepeatCount,
      });
      if (walkInWaitlistSource) {
        await updateWaitlistStatus(walkInWaitlistSource, 'booked', businessConfig.name).catch(
          () => {}
        );
      }
      setWalkInClientId('walk_in');
      setWalkInWaitlistSource(null);
      setWalkInName('');
      setWalkInPhone('');
      setWalkInEmail('');
      setWalkInNotes('');
      setWalkInRepeatWeeks(0);
      setShowWalkInModal(false);
      showToast(
        result.count > 1
          ? `Scheduled ${result.count} recurring visits on your calendar!`
          : 'Booking added to calendar.',
        'success'
      );
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('SLOT_TAKEN')) {
        const conflictDate = err.message.split(':')[1] || walkInDate;
        showToast(`Time slot is already booked on ${conflictDate}. Choose another time.`, 'error');
      } else {
        showToast('Could not save booking.', 'error');
      }
    }
  };

  const handleCreateBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveBlockedTime({
        providerName: blockProvider,
        dateStr: blockDate,
        startTime: blockStart,
        durationMinutes: blockDuration,
        reason: blockReason,
        active: true,
      });
      setShowBlockModal(false);
      showToast('Time blocked on your public calendar.', 'success');
    } catch {
      showToast('Could not block time.', 'error');
    }
  };

  const handleSaveCrm = async (uid: string) => {
    const client = clients.find((c) => c.uid === uid);
    if (!client) return;
    try {
      await updateClientCrm({
        uid: client.uid,
        displayName: client.displayName,
        phone: crmPhone,
        notes: crmNotes,
        loyaltyPoints: crmPoints,
        visitCount: client.visitCount,
        totalSpentCents: client.totalSpentCents,
      });
      setEditingClientUid(null);
      showToast('Client notes and loyalty points updated.', 'success');
    } catch {
      showToast('Could not update client record.', 'error');
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Studio Pro Workspace Header */}
      <div className="bg-stone-900 text-white rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-stone-400">Studio Pro Management · $0/mo</p>
          <h1 className="text-xl sm:text-2xl font-bold mt-0.5">{businessConfig.name}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => openWalkInAt(calendarDate, '11:00')}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#D93848] text-white text-xs sm:text-sm font-semibold hover:bg-[#BE2B3B] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            Add Walk-In
          </button>
          <button
            type="button"
            onClick={() => {
              setBlockDate(calendarDate);
              setBlockProvider(providerFilter);
              setShowBlockModal(true);
            }}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-white/10 text-white text-xs sm:text-sm font-medium hover:bg-white/20 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Ban className="w-4 h-4" />
            Block Time
          </button>
          <button
            type="button"
            onClick={onExitAdmin}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-white text-stone-900 text-xs sm:text-sm font-medium hover:bg-stone-100 whitespace-nowrap"
          >
            View Client Storefront
          </button>
        </div>
      </div>

      {/* 4-Column Business KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-stone-500">Today&apos;s Bookings</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-stone-900 tabular-nums">
            {kpis.todayCount}
          </p>
        </div>
        <div className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-stone-500">Upcoming Scheduled</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-stone-900 tabular-nums">
            {kpis.upcomingCount}
          </p>
        </div>
        <div className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-stone-500">Completed Revenue</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[#15803D] tabular-nums">
            {formatCurrency(kpis.totalRevenueCents)}
          </p>
        </div>
        <div className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-stone-500">Open Retail Orders</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-stone-900 tabular-nums">
            {kpis.openOrders}
          </p>
        </div>
      </section>

      {/* Studio Pro Navigation Tabs */}
      <div className="border-b border-stone-200 flex items-center gap-6 overflow-x-auto no-scrollbar">
        {(
          [
            ['schedule', activeWaitlist.length > 0 ? `Schedule (${activeWaitlist.length} Waitlist)` : 'Schedule'],
            ['services', 'Services & Classes'],
            ['catalog', 'Shop, Packages & Gifts'],
            ['clients', `Clients (${clients.length})`],
            ['reports', 'Reports & Reviews'],
            ['settings', 'Studio Settings'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`pb-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 min-h-[44px] ${
              activeTab === key
                ? 'border-[#D93848] text-stone-900'
                : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: VISUAL DAY/WEEK CALENDAR GRID & LIST SCHEDULE */}
      {activeTab === 'schedule' && (
        <div className="space-y-5">
          {/* Calendar Toolbar: View Mode + Date Navigation + Provider Filter */}
          <div className="bg-white border border-stone-200 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              {/* View Switcher */}
              <div className="inline-flex p-1 bg-stone-100 rounded-xl">
                {(
                  [
                    ['day', 'Day', CalendarDays],
                    ['week', 'Week', Columns3],
                    ['list', 'List', List],
                  ] as const
                ).map(([val, label, Icon]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setScheduleView(val)}
                    className={`min-h-[38px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                      scheduleView === val
                        ? 'bg-white text-stone-900 shadow-sm'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {label}
                  </button>
                ))}
              </div>

              {/* Date Stepper (visible in Day & Week modes) */}
              {scheduleView !== 'list' && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setCalendarDate((d) => addDays(d, scheduleView === 'week' ? -7 : -1))
                    }
                    className="min-h-[38px] min-w-[38px] rounded-xl border border-stone-200 flex items-center justify-center text-stone-700 hover:bg-stone-50"
                    aria-label="Previous period"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCalendarDate(todayStr)}
                    className="min-h-[38px] px-3 rounded-xl border border-stone-200 text-xs font-medium text-stone-800 hover:bg-stone-50"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setCalendarDate((d) => addDays(d, scheduleView === 'week' ? 7 : 1))
                    }
                    className="min-h-[38px] min-w-[38px] rounded-xl border border-stone-200 flex items-center justify-center text-stone-700 hover:bg-stone-50"
                    aria-label="Next period"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <span className="ml-1.5 text-sm font-semibold text-stone-900">
                    {scheduleView === 'day'
                      ? formatDisplayDate(calendarDate)
                      : `${formatShortDate(weekDays[0].dateStr)} – ${formatShortDate(weekDays[6].dateStr)}`}
                  </span>
                </div>
              )}
            </div>

            {/* Provider Filter */}
            <div className="flex items-center gap-2">
              <label htmlFor="provider-filter" className="text-xs text-stone-500 whitespace-nowrap">
                Stylist:
              </label>
              <select
                id="provider-filter"
                value={providerFilter}
                onChange={(e) => setProviderFilter(e.target.value)}
                className="min-h-[38px] px-3 rounded-xl border border-stone-200 bg-white text-xs font-medium text-stone-800"
              >
                <option value="All">All Stylists ({studioProviders.length})</option>
                {studioProviders.map((prov) => (
                  <option key={prov} value={prov}>
                    {prov}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* VIEW 1: VISUAL HOURLY DAY CALENDAR GRID */}
          {scheduleView === 'day' && (
            <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-3 border-b border-stone-100 flex items-center justify-between text-xs text-stone-500">
                <span>Tap any open hour slot to book a walk-in, or tap a booking for actions.</span>
                <span className="font-mono tabular-nums">
                  {dayAppointments.length} booking{dayAppointments.length === 1 ? '' : 's'}
                </span>
              </div>

              <div className="relative overflow-x-auto">
                <div className="min-w-[340px] flex">
                  {/* Left Time Axis */}
                  <div className="w-20 shrink-0 border-r border-stone-100 bg-[#FAF9F7]">
                    {hoursList.map((hour) => (
                      <div
                        key={hour}
                        style={{ height: `${PIXELS_PER_HOUR}px` }}
                        className="px-2.5 pt-1.5 text-[11px] font-mono text-stone-500 tabular-nums border-b border-stone-100"
                      >
                        {formatTime12h(`${String(hour).padStart(2, '0')}:00`)}
                      </div>
                    ))}
                  </div>

                  {/* Interactive Day Timeline Surface */}
                  <div className="relative flex-1" style={{ height: `${totalGridHeight}px` }}>
                    {/* Clickable 30-min grid rows */}
                    {hoursList.map((hour) => {
                      const topSlot = `${String(hour).padStart(2, '0')}:00`;
                      const midSlot = `${String(hour).padStart(2, '0')}:30`;
                      return (
                        <div
                          key={hour}
                          style={{ height: `${PIXELS_PER_HOUR}px` }}
                          className="border-b border-stone-100 flex flex-col"
                        >
                          <button
                            type="button"
                            onClick={() => openWalkInAt(calendarDate, topSlot)}
                            className="flex-1 w-full text-left px-3 hover:bg-[#FFF5F5] transition-colors group border-b border-dashed border-stone-100"
                            aria-label={`Book walk-in at ${formatTime12h(topSlot)}`}
                          >
                            <span className="text-[10px] text-[#D93848] opacity-0 group-hover:opacity-100 font-medium">
                              + Book {formatTime12h(topSlot)}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openWalkInAt(calendarDate, midSlot)}
                            className="flex-1 w-full text-left px-3 hover:bg-[#FFF5F5] transition-colors group"
                            aria-label={`Book walk-in at ${formatTime12h(midSlot)}`}
                          >
                            <span className="text-[10px] text-[#D93848] opacity-0 group-hover:opacity-100 font-medium">
                              + Book {formatTime12h(midSlot)}
                            </span>
                          </button>
                        </div>
                      );
                    })}

                    {/* Blocked Time Overlays */}
                    {dayBlocks.map((blk) => {
                      const bStart = timeToMinutes(blk.startTime);
                      const topPx = Math.max(0, ((bStart - dayStartMin) / 60) * PIXELS_PER_HOUR);
                      const heightPx = Math.max(
                        28,
                        (blk.durationMinutes / 60) * PIXELS_PER_HOUR
                      );
                      return (
                        <div
                          key={blk.id}
                          style={{ top: `${topPx}px`, height: `${heightPx}px` }}
                          className="absolute left-2 right-2 rounded-xl bg-stone-100/95 border border-stone-300 px-3 py-1.5 flex items-center justify-between gap-2 z-10"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-stone-700 truncate">
                              Blocked: {blk.reason}
                            </p>
                            <p className="text-[11px] text-stone-500 font-mono tabular-nums">
                              {formatTime12h(blk.startTime)} · {blk.durationMinutes}m
                              {blk.providerName && blk.providerName !== 'All'
                                ? ` · ${blk.providerName}`
                                : ' · All Stylists'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void deleteBlockedTime(blk.id)}
                            className="text-stone-500 hover:text-red-600 p-1 shrink-0"
                            aria-label="Remove time block"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}

                    {/* Booked Appointment Blocks (with multi-stylist overlap lanes) */}
                    {dayAppointments.map(({ apt, startMin, lane, laneCount }) => {
                      const topPx = Math.max(0, ((startMin - dayStartMin) / 60) * PIXELS_PER_HOUR);
                      const heightPx = Math.max(
                        40,
                        (apt.durationMinutes / 60) * PIXELS_PER_HOUR - 3
                      );
                      const widthPct = 100 / laneCount;
                      const leftPct = lane * widthPct;
                      const isCompleted = apt.status === 'completed';

                      return (
                        <button
                          key={apt.id}
                          type="button"
                          onClick={() => setSelectedApt(apt)}
                          style={{
                            top: `${topPx + 1}px`,
                            height: `${heightPx}px`,
                            left: `calc(${leftPct}% + 6px)`,
                            width: `calc(${widthPct}% - 12px)`,
                          }}
                          className={`absolute z-20 rounded-xl px-3 py-1.5 text-left overflow-hidden border transition-all hover:shadow-md ${
                            isCompleted
                              ? 'bg-[#ECFDF5] border-[#86EFAC] text-stone-900'
                              : 'bg-[#FFF1F2] border-[#FDA4AF] text-stone-900'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold truncate">{apt.clientName}</span>
                            <span className="font-mono text-[11px] font-semibold text-[#15803D] tabular-nums shrink-0">
                              {formatCurrency(apt.finalPriceCents)}
                            </span>
                          </div>
                          <p className="text-[11px] text-stone-700 truncate">
                            {formatTime12h(apt.startTime)} · {apt.serviceName}
                          </p>
                          {heightPx >= 56 && (
                            <p className="text-[10px] text-stone-500 truncate">
                              {apt.providerName} · {formatDuration(apt.durationMinutes)} ·{' '}
                              <span className="capitalize font-medium">{apt.status}</span>
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* VIEW 2: VISUAL 7-DAY WEEK GRID */}
          {scheduleView === 'week' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
              {weekDays.map((day) => (
                <div
                  key={day.dateStr}
                  className={`bg-white border rounded-2xl p-3 flex flex-col justify-between gap-2.5 min-h-[240px] ${
                    day.isToday ? 'border-[#D93848]' : 'border-stone-200'
                  }`}
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        setCalendarDate(day.dateStr);
                        setScheduleView('day');
                      }}
                      className="w-full flex items-center justify-between pb-2 mb-2 border-b border-stone-100 text-left hover:text-[#D93848]"
                    >
                      <div>
                        <p className="text-[11px] font-semibold uppercase text-stone-500">
                          {day.weekday}
                        </p>
                        <p
                          className={`text-lg font-bold tabular-nums leading-tight ${
                            day.isToday ? 'text-[#D93848]' : 'text-stone-900'
                          }`}
                        >
                          {day.dayNum}
                        </p>
                      </div>
                      <span className="text-[11px] font-mono text-stone-500 tabular-nums">
                        {day.isClosed ? 'Closed' : `${day.appointments.length}`}
                      </span>
                    </button>

                    <div className="space-y-1.5">
                      {day.appointments.map((apt) => (
                        <button
                          key={apt.id}
                          type="button"
                          onClick={() => setSelectedApt(apt)}
                          className={`w-full text-left p-2 rounded-xl border text-xs transition-colors ${
                            apt.status === 'completed'
                              ? 'bg-[#ECFDF5] border-[#86EFAC]'
                              : 'bg-[#FFF1F2] border-[#FDA4AF] hover:bg-[#FFE4E6]'
                          }`}
                        >
                          <p className="font-mono text-[10px] font-semibold text-stone-700 tabular-nums">
                            {formatTime12h(apt.startTime)}
                          </p>
                          <p className="font-semibold text-stone-900 truncate">{apt.clientName}</p>
                          <p className="text-[11px] text-stone-600 truncate">{apt.serviceName}</p>
                        </button>
                      ))}
                      {day.blocks.map((blk) => (
                        <div
                          key={blk.id}
                          className="p-2 rounded-xl bg-stone-100 border border-stone-200 text-[11px] text-stone-600"
                        >
                          <span className="font-mono font-semibold tabular-nums">
                            {formatTime12h(blk.startTime)}
                          </span>{' '}
                          · {blk.reason}
                        </div>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openWalkInAt(day.dateStr, '10:00')}
                    className="w-full min-h-[34px] rounded-lg border border-dashed border-stone-300 text-[11px] font-medium text-stone-600 hover:border-[#D93848] hover:text-[#D93848] transition-colors"
                  >
                    + Book
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* VIEW 3: FILTERED LIST VIEW */}
          {scheduleView === 'list' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex p-1 bg-stone-100 rounded-xl">
                  {(
                    [
                      ['upcoming', 'Upcoming'],
                      ['all', 'All'],
                      ['completed', 'Completed'],
                      ['cancelled', 'Cancelled'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setStatusFilter(val)}
                      className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium transition-colors ${
                        statusFilter === val
                          ? 'bg-white text-stone-900 shadow-sm'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <span className="text-xs text-stone-500 tabular-nums">
                  {filteredListAppointments.length} booking
                  {filteredListAppointments.length === 1 ? '' : 's'}
                </span>
              </div>

              {filteredListAppointments.length === 0 ? (
                <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center">
                  <Calendar className="w-8 h-8 text-stone-400 mx-auto" />
                  <p className="mt-2 text-sm font-medium text-stone-800">
                    No bookings in this view
                  </p>
                  <p className="text-xs text-stone-500 mt-1">
                    New client bookings appear here instantly, or add a walk-in above.
                  </p>
                </div>
              ) : (
                <div className="bg-white border border-stone-200 rounded-2xl divide-y divide-stone-100">
                  {filteredListAppointments.map((apt) => (
                    <div
                      key={apt.id}
                      className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <p className="text-xs text-stone-500 font-mono tabular-nums">
                          {formatDisplayDate(apt.dateStr)} · {formatTime12h(apt.startTime)} ·{' '}
                          {apt.durationMinutes} min · {apt.providerName}
                        </p>
                        <h3 className="text-base font-bold text-stone-900">
                          {apt.clientName}{' '}
                          <span className="font-normal text-stone-500">— {apt.serviceName}</span>
                        </h3>
                        <p className="text-xs text-stone-600">
                          <span className="font-mono font-semibold text-[#15803D] tabular-nums">
                            {formatCurrency(apt.finalPriceCents)}
                          </span>{' '}
                          · Status:{' '}
                          <span className="font-semibold capitalize text-stone-900">
                            {apt.status}
                          </span>
                          {(apt.pointsRedeemed ?? 0) > 0
                            ? ` · ${apt.pointsRedeemed} pts redeemed`
                            : ''}
                          {apt.clientPhone ? ` · ${apt.clientPhone}` : ''}
                          {apt.notes ? ` · Note: ${apt.notes}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {(apt.status === 'pending' || apt.status === 'accepted') && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === apt.id}
                              onClick={() => openCheckoutModal(apt)}
                              className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#15803D] text-white text-xs font-medium hover:bg-[#166534] inline-flex items-center gap-1.5"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                              Checkout &amp; Complete
                            </button>
                            <button
                              type="button"
                              disabled={busyId === apt.id}
                              onClick={() => void handleSendInAppReminder(apt)}
                              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-stone-200 bg-white text-stone-800 text-xs font-medium hover:bg-stone-50 inline-flex items-center gap-1.5"
                            >
                              <BellRing className="w-3.5 h-3.5" />
                              Remind
                            </button>
                            {apt.clientPhone && (
                              <a
                                href={buildSmsReminderHref(apt, businessConfig.name)}
                                className="min-h-[40px] px-3 py-1.5 rounded-xl border border-stone-200 bg-white text-stone-800 text-xs font-medium hover:bg-stone-50 inline-flex items-center gap-1.5"
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                                SMS
                              </a>
                            )}
                            {apt.clientEmail && (
                              <a
                                href={buildEmailReminderHref(apt, businessConfig.name)}
                                className="min-h-[40px] px-3 py-1.5 rounded-xl border border-stone-200 bg-white text-stone-800 text-xs font-medium hover:bg-stone-50 inline-flex items-center gap-1.5"
                              >
                                <Mail className="w-3.5 h-3.5" />
                                Email
                              </a>
                            )}
                            <button
                              type="button"
                              disabled={busyId === apt.id}
                              onClick={() => void handleStatusChange(apt, 'cancelled')}
                              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-red-200 text-red-700 text-xs font-medium hover:bg-red-50 inline-flex items-center gap-1"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Cancel
                            </button>
                          </>
                        )}
                        {apt.status === 'completed' && (
                          <button
                            type="button"
                            onClick={() => openRebookFromAppointment(apt, 4)}
                            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-stone-200 bg-white text-stone-800 text-xs font-medium hover:bg-stone-50 inline-flex items-center gap-1.5"
                          >
                            <Repeat className="w-3.5 h-3.5 text-[#D93848]" />
                            Rebook +4w
                          </button>
                        )}
                        {apt.status === 'cancelled' &&
                          (apt.pointsRedeemed || 0) > 0 &&
                          !apt.pointsRefunded &&
                          apt.clientId !== 'walk_in' && (
                            <button
                              type="button"
                              disabled={busyId === apt.id}
                              onClick={() => void handleRefundPoints(apt)}
                              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 inline-flex items-center gap-1.5"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Refund {apt.pointsRedeemed} pts
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={() => setReceiptApt(apt)}
                          className="min-h-[40px] px-3 py-1.5 rounded-xl border border-stone-200 bg-white text-stone-700 text-xs font-medium hover:bg-stone-50 inline-flex items-center gap-1.5"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          Receipt
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Client Waitlist Queue */}
          {activeWaitlist.length > 0 && (
            <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-stone-900 inline-flex items-center gap-2">
                    <BellRing className="w-4 h-4 text-[#D93848]" />
                    Waitlist Queue ({activeWaitlist.length})
                  </h2>
                  <p className="text-xs text-stone-500 mt-0.5">
                    Clients waiting for an opening. Notify them or book directly into a cancelled slot.
                  </p>
                </div>
              </div>
              <div className="divide-y divide-stone-100">
                {activeWaitlist.map((entry) => (
                  <div
                    key={entry.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-stone-900">
                        {entry.clientName}{' '}
                        <span className="font-normal text-stone-500">— {entry.serviceName}</span>
                      </p>
                      <p className="text-xs text-stone-500">
                        {formatShortDate(entry.dateStr)} · {entry.preferredWindow} · {entry.providerName}
                        {entry.clientPhone ? ` · ${entry.clientPhone}` : ''}
                        {entry.status === 'notified' ? ' · Already notified' : ''}
                        {entry.notes ? ` · "${entry.notes}"` : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openBookFromWaitlist(entry)}
                        className="min-h-[38px] px-3 rounded-lg bg-[#D93848] text-white text-xs font-semibold hover:bg-[#BE2B3B]"
                      >
                        Book Now
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void updateWaitlistStatus(entry, 'notified', businessConfig.name).then(() =>
                            showToast(`Notified ${entry.clientName} in-app!`, 'success')
                          )
                        }
                        className="min-h-[38px] px-3 rounded-lg border border-stone-200 bg-white text-xs font-medium text-stone-800 hover:bg-stone-50"
                      >
                        Notify In-App
                      </button>
                      {entry.clientPhone && (
                        <a
                          href={buildWaitlistSmsHref({
                            clientName: entry.clientName,
                            clientPhone: entry.clientPhone,
                            serviceName: entry.serviceName,
                            dateStr: entry.dateStr,
                            studioName: businessConfig.name,
                          })}
                          className="min-h-[38px] px-3 rounded-lg border border-stone-200 bg-white text-xs font-medium text-stone-800 hover:bg-stone-50 inline-flex items-center gap-1"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          SMS
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void deleteWaitlistEntry(entry.id).then(() =>
                            showToast('Waitlist entry dismissed.', 'info')
                          )
                        }
                        className="min-h-[38px] px-2.5 rounded-lg text-xs text-stone-500 hover:text-red-600 hover:bg-red-50"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Active Blocked Times Summary */}
          {blockedTimes.length > 0 && (
            <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-stone-900">Blocked Personal Times</h2>
              <div className="divide-y divide-stone-100">
                {blockedTimes.map((blk) => (
                  <div
                    key={blk.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-sm"
                  >
                    <div>
                      <span className="font-mono text-xs font-semibold text-stone-900 tabular-nums">
                        {blk.dateStr} · {formatTime12h(blk.startTime)} ({blk.durationMinutes} min)
                      </span>
                      <span className="text-xs text-stone-500 ml-2">
                        — {blk.reason} ({blk.providerName || 'All'})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void deleteBlockedTime(blk.id)}
                      className="min-h-[36px] px-2.5 rounded-lg text-red-600 hover:bg-red-50 inline-flex items-center gap-1 text-xs font-medium"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2 & 3: SERVICES/CLASSES AND PRODUCTS/ORDERS/DEALS */}
      {(activeTab === 'services' || activeTab === 'catalog') && (
        <AdminCatalogViews mode={activeTab} />
      )}

      {/* TAB 4: CLIENTS CRM & FORMULA NOTES */}
      {activeTab === 'clients' && (
        <div className="space-y-4">
          <input
            type="text"
            placeholder="Search clients by name, email, or phone..."
            value={clientSearch}
            onChange={(e) => setClientSearch(e.target.value)}
            className="w-full max-w-md min-h-[44px] px-4 rounded-xl border border-stone-200 bg-white text-sm text-stone-900"
          />

          {filteredClients.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center text-sm text-stone-500">
              Client profiles are automatically created when guests sign in to book.
            </div>
          ) : (
            <div className="bg-white border border-stone-200 rounded-2xl divide-y divide-stone-100">
              {filteredClients.map((client) => {
                const isEditing = editingClientUid === client.uid;
                const isHistoryOpen = expandedHistoryUid === client.uid;
                const clientVisits = appointments.filter((a) => a.clientId === client.uid);
                return (
                  <div key={client.uid} className="p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-base font-bold text-stone-900 flex items-center gap-2">
                          <span>{client.displayName}</span>
                          {client.intakeForm?.consentAccepted && (
                            <span className="text-[11px] font-semibold text-[#15803D] inline-flex items-center gap-1">
                              <ClipboardCheck className="w-3.5 h-3.5" />
                              Intake Signed
                            </span>
                          )}
                        </h3>
                        <p className="text-xs text-stone-500 mt-0.5">
                          {client.email}
                          {client.phone ? ` · ${client.phone}` : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-stone-600 tabular-nums">
                        <span>{client.visitCount} visits</span>
                        <span className="font-mono font-semibold text-[#15803D]">
                          {formatCurrency(client.totalSpentCents)}
                        </span>
                        <span className="font-mono font-semibold text-stone-900">
                          {client.loyaltyPoints} pts
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedHistoryUid(isHistoryOpen ? null : client.uid)
                          }
                          className="min-h-[38px] px-3 rounded-lg border border-stone-200 text-stone-800 font-medium hover:bg-stone-50 inline-flex items-center gap-1.5"
                        >
                          <History className="w-3.5 h-3.5" />
                          {isHistoryOpen ? 'Hide History' : `History (${clientVisits.length})`}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditing) {
                              setEditingClientUid(null);
                            } else {
                              setEditingClientUid(client.uid);
                              setCrmNotes(client.notes || '');
                              setCrmPhone(client.phone || '');
                              setCrmPoints(client.loyaltyPoints || 0);
                            }
                          }}
                          className="min-h-[38px] px-3 rounded-lg border border-stone-200 text-stone-800 font-medium hover:bg-stone-50"
                        >
                          {isEditing ? 'Close' : 'Edit Notes'}
                        </button>
                      </div>
                    </div>

                    {!isEditing && client.notes && (
                      <p className="text-xs text-stone-700 bg-stone-50 rounded-xl px-3.5 py-2.5">
                        <span className="font-semibold text-stone-900">Formula / Notes:</span>{' '}
                        {client.notes}
                      </p>
                    )}

                    {/* Expandable Intake Form & Visit History */}
                    {isHistoryOpen && (
                      <div className="pt-3 border-t border-stone-100 space-y-3">
                        {client.intakeForm &&
                        (client.intakeForm.hairHistory ||
                          client.intakeForm.allergies ||
                          client.intakeForm.preferences ||
                          client.intakeForm.consentAccepted) ? (
                          <div className="rounded-xl border border-stone-200 bg-[#FAF9F7] p-3.5 space-y-1.5 text-xs">
                            <p className="font-bold text-stone-900">
                              Client Digital Intake Form
                              {client.intakeForm.signedAtStr
                                ? ` · Signed ${client.intakeForm.signedAtStr}`
                                : ''}
                            </p>
                            {client.intakeForm.allergies && (
                              <p className="text-red-700">
                                <span className="font-semibold">Allergies:</span>{' '}
                                {client.intakeForm.allergies}
                              </p>
                            )}
                            {client.intakeForm.hairHistory && (
                              <p className="text-stone-700">
                                <span className="font-semibold text-stone-900">History:</span>{' '}
                                {client.intakeForm.hairHistory}
                              </p>
                            )}
                            {client.intakeForm.preferences && (
                              <p className="text-stone-700">
                                <span className="font-semibold text-stone-900">Preferences:</span>{' '}
                                {client.intakeForm.preferences}
                              </p>
                            )}
                          </div>
                        ) : (
                          <p className="text-xs text-stone-500">
                            Client has not filled out their digital intake form yet.
                          </p>
                        )}

                        {/* Timestamped Stylist Formula Logs */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-bold text-stone-900 inline-flex items-center gap-1.5">
                              <FlaskConical className="w-3.5 h-3.5 text-[#D93848]" />
                              Color &amp; Treatment Formula History
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                formulaFormKey === `crm_${client.uid}`
                                  ? setFormulaFormKey(null)
                                  : openFormulaForm({ formKey: `crm_${client.uid}` })
                              }
                              className="min-h-[32px] px-2.5 rounded-lg bg-stone-900 text-white text-[11px] font-semibold hover:bg-stone-800 inline-flex items-center gap-1"
                            >
                              <Plus className="w-3 h-3" />
                              {formulaFormKey === `crm_${client.uid}` ? 'Close' : 'Log Formula'}
                            </button>
                          </div>

                          {formulaFormKey === `crm_${client.uid}` && (
                            <div className="rounded-xl border border-stone-200 bg-[#FAF9F7] p-3.5 space-y-2.5">
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <input
                                  type="date"
                                  value={fmlDate}
                                  onChange={(e) => setFmlDate(e.target.value)}
                                  className="min-h-[38px] px-2.5 rounded-lg border border-stone-200 bg-white text-xs"
                                />
                                <input
                                  type="text"
                                  placeholder="Service (e.g. Balayage)"
                                  maxLength={120}
                                  value={fmlService}
                                  onChange={(e) => setFmlService(e.target.value)}
                                  className="min-h-[38px] px-2.5 rounded-lg border border-stone-200 bg-white text-xs"
                                />
                                <select
                                  value={fmlStylist}
                                  onChange={(e) => setFmlStylist(e.target.value)}
                                  className="min-h-[38px] px-2.5 rounded-lg border border-stone-200 bg-white text-xs"
                                >
                                  {studioProviders.map((prov) => (
                                    <option key={prov} value={prov}>
                                      {prov}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <textarea
                                rows={2}
                                maxLength={600}
                                placeholder="Formula mix (e.g. Root: 6N 30g + 20vol 30g; Toner: 9V + 9P 1:1)"
                                value={fmlMix}
                                onChange={(e) => setFmlMix(e.target.value)}
                                className="w-full px-3 py-2 rounded-lg border border-stone-200 bg-white text-xs"
                              />
                              <input
                                type="text"
                                maxLength={400}
                                placeholder="Processing time / heat / results notes (optional)"
                                value={fmlProcessing}
                                onChange={(e) => setFmlProcessing(e.target.value)}
                                className="w-full min-h-[38px] px-3 rounded-lg border border-stone-200 bg-white text-xs"
                              />
                              <div className="flex justify-end">
                                <button
                                  type="button"
                                  disabled={savingFormula}
                                  onClick={() =>
                                    void handleSaveFormulaLog({
                                      clientId: client.uid,
                                      clientName: client.displayName,
                                    })
                                  }
                                  className="min-h-[36px] px-4 rounded-lg bg-[#D93848] text-white text-xs font-semibold hover:bg-[#BE2B3B] disabled:opacity-50"
                                >
                                  {savingFormula ? 'Saving...' : 'Save Formula Log'}
                                </button>
                              </div>
                            </div>
                          )}

                          {(() => {
                            const clientFormulas = formulaLogs.filter(
                              (f) => f.clientId === client.uid
                            );
                            if (clientFormulas.length === 0) {
                              return (
                                <p className="text-xs text-stone-500">
                                  No timestamped color or treatment formulas recorded yet.
                                </p>
                              );
                            }
                            return (
                              <div className="divide-y divide-stone-100 rounded-xl border border-stone-200 bg-white">
                                {clientFormulas.map((log) => (
                                  <div
                                    key={log.id}
                                    className="px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs"
                                  >
                                    <div className="space-y-0.5 min-w-0">
                                      <p className="font-mono text-[11px] text-stone-500 tabular-nums">
                                        {formatShortDate(log.dateStr)} · {log.serviceName} ·{' '}
                                        {log.stylistName}
                                      </p>
                                      <p className="font-semibold text-stone-900 whitespace-pre-wrap">
                                        {log.formulaText}
                                      </p>
                                      {log.processingNotes && (
                                        <p className="text-stone-600">{log.processingNotes}</p>
                                      )}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void deleteFormulaLog(log.id).then(() =>
                                          showToast('Formula log removed.', 'info')
                                        )
                                      }
                                      aria-label="Delete formula log"
                                      className="p-1.5 rounded-lg text-stone-400 hover:text-red-600 hover:bg-red-50 shrink-0"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            );
                          })()}
                        </div>

                        <div className="space-y-1.5">
                          <p className="text-xs font-bold text-stone-900">Visit History</p>
                          {clientVisits.length === 0 ? (
                            <p className="text-xs text-stone-500">No appointments logged yet.</p>
                          ) : (
                            <div className="divide-y divide-stone-100 rounded-xl border border-stone-200 bg-white">
                              {clientVisits.slice(0, 10).map((visit) => (
                                <div
                                  key={visit.id}
                                  className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                                >
                                  <div>
                                    <p className="font-semibold text-stone-900">
                                      {visit.serviceName}
                                    </p>
                                    <p className="text-stone-500 tabular-nums">
                                      {formatShortDate(visit.dateStr)} · {formatTime12h(visit.startTime)} ·{' '}
                                      {visit.providerName} ·{' '}
                                      <span className="capitalize font-medium text-stone-700">
                                        {visit.status}
                                      </span>
                                      {visit.paymentMethod && visit.paymentMethod !== 'unpaid'
                                        ? ` · ${PAYMENT_METHOD_LABELS[visit.paymentMethod]}`
                                        : ''}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-2.5">
                                    <span className="font-mono font-semibold text-[#15803D] tabular-nums">
                                      {formatCurrency(visit.finalPriceCents + (visit.tipCents || 0))}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => setReceiptApt(visit)}
                                      className="px-2.5 py-1 rounded-lg border border-stone-200 text-stone-700 hover:bg-stone-50 inline-flex items-center gap-1"
                                    >
                                      <Receipt className="w-3 h-3" />
                                      Receipt
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {isEditing && (
                      <div className="pt-3 border-t border-stone-100 grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-stone-600 mb-1">
                            Phone
                          </label>
                          <input
                            type="tel"
                            value={crmPhone}
                            onChange={(e) => setCrmPhone(e.target.value)}
                            className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-stone-600 mb-1">
                            Loyalty Points Balance
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={crmPoints}
                            onChange={(e) => setCrmPoints(Number(e.target.value))}
                            className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm font-mono"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-medium text-stone-600 mb-1">
                            Private Stylist Notes / Hair Formulas / Allergies
                          </label>
                          <textarea
                            rows={2}
                            maxLength={600}
                            value={crmNotes}
                            onChange={(e) => setCrmNotes(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm"
                          />
                        </div>
                        <div className="sm:col-span-2 flex justify-end">
                          <button
                            type="button"
                            onClick={() => void handleSaveCrm(client.uid)}
                            className="min-h-[42px] px-5 rounded-xl bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800"
                          >
                            Save Client Record
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: REVENUE REPORTS, TAX CSV & REVIEW MODERATION */}
      {activeTab === 'reports' && <AdminReportsAndReviews />}

      {/* TAB 6: STUDIO SETTINGS & PLAY STORE READINESS */}
      {activeTab === 'settings' && <AdminSettingsTab />}

      {/* Appointment Detail / Action Drawer (from clicking calendar block) */}
      {selectedApt && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-mono text-stone-500 tabular-nums">
                  {formatDisplayDate(selectedApt.dateStr)} · {formatTime12h(selectedApt.startTime)}
                </p>
                <h2 className="text-lg font-bold text-stone-900 mt-0.5">
                  {selectedApt.clientName}
                </h2>
                <p className="text-sm text-stone-600">{selectedApt.serviceName}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedApt(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-stone-500"
                aria-label="Close appointment details"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-xl bg-[#FAF9F7] p-3.5 space-y-1.5 text-xs text-stone-700">
              <div className="flex justify-between">
                <span className="text-stone-500">Stylist &amp; Duration</span>
                <span className="font-medium text-stone-900 tabular-nums">
                  {selectedApt.providerName} · {formatDuration(selectedApt.durationMinutes)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Total Due</span>
                <span className="font-mono font-bold text-[#15803D] tabular-nums">
                  {formatCurrency(selectedApt.finalPriceCents)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Status</span>
                <span className="font-semibold capitalize text-stone-900">
                  {selectedApt.status}
                </span>
              </div>
              {(selectedApt.pointsRedeemed ?? 0) > 0 && (
                <div className="flex justify-between">
                  <span className="text-stone-500">Points Redeemed</span>
                  <span className="font-mono font-semibold text-stone-900 tabular-nums">
                    {selectedApt.pointsRedeemed} pts
                  </span>
                </div>
              )}
              {selectedApt.clientPhone && (
                <div className="flex justify-between">
                  <span className="text-stone-500">Phone</span>
                  <span className="font-mono">{selectedApt.clientPhone}</span>
                </div>
              )}
              {selectedApt.notes && (
                <p className="pt-1.5 border-t border-stone-200 text-stone-700">
                  <span className="font-semibold">Notes:</span> {selectedApt.notes}
                </p>
              )}
            </div>

            {(selectedApt.status === 'pending' || selectedApt.status === 'accepted') && (
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={busyId === selectedApt.id}
                  onClick={() => openCheckoutModal(selectedApt)}
                  className="w-full min-h-[44px] rounded-xl bg-[#15803D] text-white text-sm font-semibold hover:bg-[#166534] inline-flex items-center justify-center gap-2"
                >
                  <CreditCard className="w-4 h-4" />
                  Checkout, Tip &amp; Complete
                </button>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={busyId === selectedApt.id}
                    onClick={() => void handleSendInAppReminder(selectedApt)}
                    className="min-h-[42px] rounded-xl border border-stone-200 text-stone-800 text-xs font-medium hover:bg-stone-50 inline-flex items-center justify-center gap-1.5"
                  >
                    <BellRing className="w-3.5 h-3.5" />
                    Remind
                  </button>
                  {selectedApt.clientPhone ? (
                    <a
                      href={buildSmsReminderHref(selectedApt, businessConfig.name)}
                      className="min-h-[42px] rounded-xl border border-stone-200 text-stone-800 text-xs font-medium hover:bg-stone-50 inline-flex items-center justify-center gap-1.5"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      SMS
                    </a>
                  ) : (
                    <span className="min-h-[42px] rounded-xl border border-stone-100 text-stone-400 text-xs inline-flex items-center justify-center">
                      No SMS
                    </span>
                  )}
                  {selectedApt.clientEmail ? (
                    <a
                      href={buildEmailReminderHref(selectedApt, businessConfig.name)}
                      className="min-h-[42px] rounded-xl border border-stone-200 text-stone-800 text-xs font-medium hover:bg-stone-50 inline-flex items-center justify-center gap-1.5"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      Email
                    </a>
                  ) : (
                    <span className="min-h-[42px] rounded-xl border border-stone-100 text-stone-400 text-xs inline-flex items-center justify-center">
                      No Email
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={busyId === selectedApt.id}
                  onClick={() => void handleStatusChange(selectedApt, 'cancelled')}
                  className="w-full min-h-[42px] rounded-xl border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 inline-flex items-center justify-center gap-1.5"
                >
                  <XCircle className="w-4 h-4" />
                  Cancel Appointment
                </button>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-1 border-t border-stone-100">
              <button
                type="button"
                onClick={() => {
                  setReceiptApt(selectedApt);
                  setSelectedApt(null);
                }}
                className="flex-1 min-h-[42px] rounded-xl border border-stone-200 bg-white text-stone-800 text-xs font-semibold hover:bg-stone-50 inline-flex items-center justify-center gap-1.5"
              >
                <Receipt className="w-3.5 h-3.5" />
                Digital Receipt
              </button>
              <button
                type="button"
                onClick={() =>
                  formulaFormKey === `apt_${selectedApt.id}`
                    ? setFormulaFormKey(null)
                    : openFormulaForm({
                        formKey: `apt_${selectedApt.id}`,
                        dateStr: selectedApt.dateStr,
                        serviceName: selectedApt.serviceName,
                        stylistName: selectedApt.providerName,
                      })
                }
                className="flex-1 min-h-[42px] rounded-xl border border-stone-200 bg-white text-stone-800 text-xs font-semibold hover:bg-stone-50 inline-flex items-center justify-center gap-1.5"
              >
                <FlaskConical className="w-3.5 h-3.5 text-[#D93848]" />
                Log Formula
              </button>
              {selectedApt.status === 'completed' && (
                <button
                  type="button"
                  onClick={() => openRebookFromAppointment(selectedApt, 4)}
                  className="flex-1 min-h-[42px] rounded-xl bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 inline-flex items-center justify-center gap-1.5"
                >
                  <Repeat className="w-3.5 h-3.5" />
                  Rebook (+4 wks)
                </button>
              )}
              {selectedApt.status === 'cancelled' &&
                (selectedApt.pointsRedeemed || 0) > 0 &&
                !selectedApt.pointsRefunded &&
                selectedApt.clientId !== 'walk_in' && (
                  <button
                    type="button"
                    disabled={busyId === selectedApt.id}
                    onClick={() => void handleRefundPoints(selectedApt)}
                    className="flex-1 min-h-[42px] rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 inline-flex items-center justify-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Refund {selectedApt.pointsRedeemed} pts
                  </button>
                )}
            </div>

            {formulaFormKey === `apt_${selectedApt.id}` && (
              <div className="rounded-xl border border-stone-200 bg-[#FAF9F7] p-3.5 space-y-2.5">
                <p className="text-xs font-bold text-stone-900">
                  Quick Formula Log — {selectedApt.clientName}
                </p>
                <textarea
                  rows={2}
                  maxLength={600}
                  placeholder="Color mix / treatment formula..."
                  value={fmlMix}
                  onChange={(e) => setFmlMix(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-stone-200 bg-white text-xs"
                />
                <input
                  type="text"
                  maxLength={400}
                  placeholder="Processing time / developer / notes (optional)"
                  value={fmlProcessing}
                  onChange={(e) => setFmlProcessing(e.target.value)}
                  className="w-full min-h-[38px] px-3 rounded-lg border border-stone-200 bg-white text-xs"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setFormulaFormKey(null)}
                    className="min-h-[36px] px-3 rounded-lg border border-stone-200 bg-white text-xs text-stone-600"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={savingFormula}
                    onClick={() =>
                      void handleSaveFormulaLog({
                        clientId: selectedApt.clientId || 'walk_in',
                        clientName: selectedApt.clientName,
                        appointmentId: selectedApt.id,
                      })
                    }
                    className="min-h-[36px] px-4 rounded-lg bg-[#D93848] text-white text-xs font-semibold hover:bg-[#BE2B3B] disabled:opacity-50"
                  >
                    {savingFormula ? 'Saving...' : 'Save Formula'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Walk-in Booking Modal (Multi-Service Combo + Provider) */}
      {showWalkInModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4">
          <form
            onSubmit={handleCreateWalkIn}
            className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-stone-900">Add Walk-In / Phone Booking</h2>
              <button
                type="button"
                onClick={() => setShowWalkInModal(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-stone-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Client Name</label>
              <input
                type="text"
                required
                value={walkInName}
                onChange={(e) => setWalkInName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-200 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Phone</label>
                <input
                  type="tel"
                  value={walkInPhone}
                  onChange={(e) => setWalkInPhone(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-stone-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Email</label>
                <input
                  type="email"
                  value={walkInEmail}
                  onChange={(e) => setWalkInEmail(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-stone-200 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">
                Stylist / Provider
              </label>
              <select
                value={walkInProvider || studioProviders[0] || ''}
                onChange={(e) => setWalkInProvider(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-stone-200 bg-white text-sm"
              >
                {studioProviders.map((prov) => (
                  <option key={prov} value={prov}>
                    {prov}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-stone-600">
                  Services (tap to combine)
                </label>
                <span className="text-[11px] font-mono text-stone-500 tabular-nums">
                  {formatDuration(
                    selectedWalkInServices.reduce((s, x) => s + x.durationMinutes, 0)
                  )}{' '}
                  ·{' '}
                  {formatCurrency(selectedWalkInServices.reduce((s, x) => s + x.priceCents, 0))}
                </span>
              </div>
              <div className="max-h-40 overflow-y-auto border border-stone-200 rounded-xl divide-y divide-stone-100">
                {services.map((s) => {
                  const checked = selectedWalkInServices.some((x) => x.id === s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => toggleWalkInService(s.id)}
                      className={`w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left text-xs ${
                        checked ? 'bg-[#FFF5F5]' : 'hover:bg-stone-50'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-[#D93848] border-[#D93848] text-white'
                              : 'border-stone-300 bg-white'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" strokeWidth={2.5} />}
                        </span>
                        <span className="font-medium text-stone-900 truncate">{s.name}</span>
                      </div>
                      <span className="font-mono text-stone-600 shrink-0 tabular-nums">
                        {formatCurrency(s.priceCents)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={walkInDate}
                  onChange={(e) => setWalkInDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-stone-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Start Time</label>
                <input
                  type="time"
                  required
                  value={walkInTime}
                  onChange={(e) => setWalkInTime(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-stone-200 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Recurring Schedule
                </label>
                <select
                  value={walkInRepeatWeeks}
                  onChange={(e) => setWalkInRepeatWeeks(Number(e.target.value))}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-stone-200 bg-white text-sm"
                >
                  <option value={0}>Single visit</option>
                  <option value={2}>Every 2 weeks</option>
                  <option value={4}>Every 4 weeks</option>
                  <option value={6}>Every 6 weeks</option>
                  <option value={8}>Every 8 weeks</option>
                </select>
              </div>
              {walkInRepeatWeeks > 0 && (
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Total Visits
                  </label>
                  <select
                    value={walkInRepeatCount}
                    onChange={(e) => setWalkInRepeatCount(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-stone-200 bg-white text-sm font-mono"
                  >
                    {[2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        {n} visits
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Notes</label>
              <input
                type="text"
                value={walkInNotes}
                onChange={(e) => setWalkInNotes(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-stone-200 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full min-h-[46px] rounded-xl bg-[#D93848] text-white text-sm font-semibold hover:bg-[#BE2B3B]"
            >
              {walkInRepeatWeeks > 0
                ? `Schedule ${walkInRepeatCount} Recurring Visits`
                : 'Add to Calendar'}
            </button>
          </form>
        </div>
      )}

      {/* Block Personal Time Modal (Provider-Scoped) */}
      {showBlockModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4">
          <form
            onSubmit={handleCreateBlock}
            className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-stone-900">Block Personal Time</h2>
              <button
                type="button"
                onClick={() => setShowBlockModal(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-stone-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">
                Applies to Stylist
              </label>
              <select
                value={blockProvider}
                onChange={(e) => setBlockProvider(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-stone-200 bg-white text-sm"
              >
                <option value="All">All Stylists (Entire Studio)</option>
                {studioProviders.map((prov) => (
                  <option key={prov} value={prov}>
                    {prov}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={blockDate}
                  onChange={(e) => setBlockDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-stone-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Start Time</label>
                <input
                  type="time"
                  required
                  value={blockStart}
                  onChange={(e) => setBlockStart(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-stone-200 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Duration (mins)
                </label>
                <input
                  type="number"
                  min={15}
                  max={720}
                  step={15}
                  value={blockDuration}
                  onChange={(e) => setBlockDuration(Number(e.target.value))}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-stone-200 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Reason</label>
                <input
                  type="text"
                  maxLength={120}
                  value={blockReason}
                  onChange={(e) => setBlockReason(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-stone-200 text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full min-h-[46px] rounded-xl bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800 inline-flex items-center justify-center gap-1.5"
            >
              <Clock className="w-4 h-4" />
              Save Time Block
            </button>
          </form>
        </div>
      )}

      {/* Checkout Register, Package/Gift Card Redemption & Front-Desk QR Modal */}
      {checkoutTarget &&
        (() => {
          const matchingPackages = clientPackages.filter(
            (cp) =>
              cp.status === 'active' &&
              cp.remainingSessions > 0 &&
              (checkoutTarget.clientId === 'walk_in' ||
                cp.clientId === checkoutTarget.clientId ||
                cp.clientName.toLowerCase() === checkoutTarget.clientName.toLowerCase())
          );
          const activeGiftCards = giftCards.filter(
            (gc) => gc.status === 'active' && gc.balanceCents > 0
          );
          const selectedPkg = matchingPackages.find((cp) => cp.id === checkoutPackageId) || null;
          const selectedGc = activeGiftCards.find((gc) => gc.id === checkoutGiftCardId) || null;

          const serviceAfterPkgCents = selectedPkg ? 0 : checkoutTarget.finalPriceCents;
          const giftCardApplyCents = selectedGc
            ? Math.min(selectedGc.balanceCents, serviceAfterPkgCents)
            : 0;
          const tipCents = Math.max(
            0,
            Math.round(parseFloat(checkoutTipDollars || '0') * 100)
          );
          const netCashDueCents = Math.max(0, serviceAfterPkgCents - giftCardApplyCents) + tipCents;

          return (
            <div
              className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
              onClick={() => setCheckoutTarget(null)}
            >
              <div
                className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-2xl p-6 space-y-4"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-stone-900">Studio Checkout Register</h2>
                    <p className="text-xs text-stone-500 mt-0.5">
                      {checkoutTarget.clientName} · {checkoutTarget.serviceName}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCheckoutTarget(null)}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center text-stone-500"
                    aria-label="Close checkout"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Prepaid Package Redemption */}
                {matchingPackages.length > 0 && (
                  <div className="rounded-xl border border-stone-200 bg-[#FAF9F7] p-3.5 space-y-2">
                    <label className="block text-xs font-bold text-stone-800 inline-flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-[#D93848]" />
                      Apply Prepaid Package Session
                    </label>
                    <select
                      value={checkoutPackageId}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCheckoutPackageId(val);
                        if (val) {
                          setCheckoutGiftCardId('');
                          setCheckoutMethod('package');
                        } else if (checkoutMethod === 'package') {
                          setCheckoutMethod('cash');
                        }
                      }}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-stone-200 bg-white text-xs text-stone-900"
                    >
                      <option value="">Do not redeem package</option>
                      {matchingPackages.map((cp) => (
                        <option key={cp.id} value={cp.id}>
                          {cp.packageTitle} ({cp.remainingSessions} of {cp.totalSessions} left)
                          {checkoutTarget.clientId === 'walk_in' ? ` — ${cp.clientName}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Gift Certificate Redemption */}
                {activeGiftCards.length > 0 && !selectedPkg && (
                  <div className="rounded-xl border border-stone-200 bg-[#FAF9F7] p-3.5 space-y-2">
                    <label className="block text-xs font-bold text-stone-800 inline-flex items-center gap-1.5">
                      <Gift className="w-3.5 h-3.5 text-[#D93848]" />
                      Apply Digital Gift Certificate
                    </label>
                    <select
                      value={checkoutGiftCardId}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCheckoutGiftCardId(val);
                        const gc = activeGiftCards.find((g) => g.id === val);
                        if (gc && gc.balanceCents >= checkoutTarget.finalPriceCents) {
                          setCheckoutMethod('giftcard');
                        } else if (!val && checkoutMethod === 'giftcard') {
                          setCheckoutMethod('cash');
                        }
                      }}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-stone-200 bg-white text-xs text-stone-900 font-mono"
                    >
                      <option value="">No gift certificate applied</option>
                      {activeGiftCards.map((gc) => (
                        <option key={gc.id} value={gc.id}>
                          {gc.code} · {formatCurrency(gc.balanceCents)} ({gc.recipientName})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Payment Method Picker */}
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-2">
                    Payment Method
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        'cash',
                        'card',
                        'venmo',
                        'zelle',
                        'cashapp',
                        'check',
                        'package',
                        'giftcard',
                      ] as PaymentMethod[]
                    ).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setCheckoutMethod(m)}
                        className={`min-h-[40px] px-2 rounded-xl text-[11px] font-semibold transition-colors ${
                          checkoutMethod === m
                            ? 'bg-stone-900 text-white'
                            : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                        }`}
                      >
                        {PAYMENT_METHOD_LABELS[m]}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Quick Tip Presets + Custom Tip */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-stone-700">
                    Tip / Gratuity ($)
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {[0, 15, 20, 25].map((pct) => {
                      const presetCents = Math.round((checkoutTarget.finalPriceCents * pct) / 100);
                      const presetStr = (presetCents / 100).toFixed(2);
                      return (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setCheckoutTipDollars(pct === 0 ? '0' : presetStr)}
                          className="min-h-[38px] rounded-xl border border-stone-200 bg-[#FAF9F7] text-xs font-semibold text-stone-800 hover:border-stone-400 tabular-nums"
                        >
                          {pct === 0 ? 'No Tip' : `${pct}%`}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={5000}
                    step="0.50"
                    value={checkoutTipDollars}
                    onChange={(e) => setCheckoutTipDollars(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 rounded-xl border border-stone-200 text-sm font-mono tabular-nums"
                  />
                </div>

                {/* Total Summary */}
                <div className="rounded-xl bg-[#FAF9F7] border border-stone-200 p-4 space-y-1.5 text-xs">
                  <div className="flex justify-between text-stone-600">
                    <span>Service Total</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(checkoutTarget.finalPriceCents)}
                    </span>
                  </div>
                  {selectedPkg && (
                    <div className="flex justify-between text-[#15803D] font-medium">
                      <span>Prepaid Package (1 session)</span>
                      <span className="font-mono tabular-nums">
                        -{formatCurrency(checkoutTarget.finalPriceCents)}
                      </span>
                    </div>
                  )}
                  {giftCardApplyCents > 0 && selectedGc && (
                    <div className="flex justify-between text-[#15803D] font-medium">
                      <span>Gift Card ({selectedGc.code})</span>
                      <span className="font-mono tabular-nums">
                        -{formatCurrency(giftCardApplyCents)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-stone-600">
                    <span>Tip</span>
                    <span className="font-mono tabular-nums">{formatCurrency(tipCents)}</span>
                  </div>
                  <div className="flex justify-between pt-1.5 border-t border-stone-200 text-sm font-bold text-stone-900">
                    <span>Balance Due Now</span>
                    <span className="font-mono text-[#15803D] tabular-nums">
                      {formatCurrency(netCashDueCents)}
                    </span>
                  </div>
                </div>

                {/* Scannable Front-Desk Payment QR Code */}
                <PaymentQrPanel
                  businessConfig={businessConfig}
                  amountCents={netCashDueCents}
                  note={`${businessConfig.name} — ${checkoutTarget.serviceName}`}
                  compact
                  defaultOpen={false}
                  onToast={showToast}
                />

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    disabled={busyId === checkoutTarget.id}
                    onClick={() =>
                      void handleStatusChange(checkoutTarget, 'completed', {
                        paymentMethod: checkoutMethod,
                        tipCents,
                        clientPackageId: selectedPkg?.id,
                        giftCardId: selectedGc?.id,
                        giftCardApplyCents,
                        openReceipt: false,
                      })
                    }
                    className="flex-1 min-h-[46px] rounded-xl bg-[#15803D] text-white text-sm font-semibold hover:bg-[#166534] disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Complete Visit
                  </button>
                  <button
                    type="button"
                    disabled={busyId === checkoutTarget.id}
                    onClick={() =>
                      void handleStatusChange(checkoutTarget, 'completed', {
                        paymentMethod: checkoutMethod,
                        tipCents,
                        clientPackageId: selectedPkg?.id,
                        giftCardId: selectedGc?.id,
                        giftCardApplyCents,
                        openReceipt: true,
                      })
                    }
                    className="flex-1 min-h-[46px] rounded-xl bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800 disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                  >
                    <Receipt className="w-4 h-4" />
                    Complete &amp; Receipt
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

      <ReceiptModal
        appointment={receiptApt}
        businessConfig={businessConfig}
        onClose={() => setReceiptApt(null)}
        onToast={showToast}
      />
    </div>
  );
};
