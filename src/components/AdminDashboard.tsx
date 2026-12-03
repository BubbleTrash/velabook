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
  Clock,
  Columns3,
  List,
  Mail,
  MessageSquare,
  Plus,
  Trash2,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { Appointment, AppointmentStatus } from '../types/studio';
import {
  createWalkInAppointment,
  deleteBlockedTime,
  saveBlockedTime,
  sendClientReminderNotification,
  updateAppointmentStatus,
  updateClientCrm,
} from '../services/studioData';
import {
  addDays,
  buildEmailReminderHref,
  buildSmsReminderHref,
  formatCurrency,
  formatDisplayDate,
  formatDuration,
  formatShortDate,
  formatTime12h,
  getStudioProviders,
  minutesToTime,
  parseDateStr,
  timeToMinutes,
  toDateStr,
} from '../utils/scheduling';
import { AdminCatalogViews, AdminSettingsTab } from './AdminCatalogViews';

type AdminTab = 'schedule' | 'services' | 'catalog' | 'clients' | 'settings';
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
    orders,
    clients,
    blockedTimes,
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
  const [showWalkInModal, setShowWalkInModal] = useState(false);
  const [showBlockModal, setShowBlockModal] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const studioProviders = useMemo(
    () => getStudioProviders(businessConfig, services),
    [businessConfig, services]
  );

  // Walk-in form state (supports multi-service combo + provider)
  const [walkInName, setWalkInName] = useState('');
  const [walkInPhone, setWalkInPhone] = useState('');
  const [walkInEmail, setWalkInEmail] = useState('');
  const [walkInServiceIds, setWalkInServiceIds] = useState<string[]>([]);
  const [walkInProvider, setWalkInProvider] = useState('');
  const [walkInDate, setWalkInDate] = useState(todayStr);
  const [walkInTime, setWalkInTime] = useState('11:00');
  const [walkInNotes, setWalkInNotes] = useState('');

  // Time block form state (provider-scoped)
  const [blockProvider, setBlockProvider] = useState('All');
  const [blockDate, setBlockDate] = useState(todayStr);
  const [blockStart, setBlockStart] = useState('12:00');
  const [blockDuration, setBlockDuration] = useState(60);
  const [blockReason, setBlockReason] = useState('Lunch Break');

  // Client CRM search & editor
  const [clientSearch, setClientSearch] = useState('');
  const [editingClientUid, setEditingClientUid] = useState<string | null>(null);
  const [crmNotes, setCrmNotes] = useState('');
  const [crmPhone, setCrmPhone] = useState('');
  const [crmPoints, setCrmPoints] = useState(0);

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
      .reduce((sum, a) => sum + a.finalPriceCents, 0);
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
    setWalkInDate(dateStr);
    setWalkInTime(startTime);
    setWalkInProvider(providerFilter !== 'All' ? providerFilter : studioProviders[0] || businessConfig.ownerName);
    if (walkInServiceIds.length === 0 && services[0]) {
      setWalkInServiceIds([services[0].id]);
    }
    setShowWalkInModal(true);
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

  const handleStatusChange = async (apt: Appointment, nextStatus: AppointmentStatus) => {
    setBusyId(apt.id);
    try {
      await updateAppointmentStatus({
        appointment: apt,
        newStatus: nextStatus,
        loyaltyPointsPerDollar: businessConfig.loyaltyPointsPerDollar,
      });
      if (selectedApt?.id === apt.id) {
        setSelectedApt({ ...apt, status: nextStatus });
      }
      showToast(
        nextStatus === 'completed'
          ? 'Marked complete and awarded loyalty points.'
          : nextStatus === 'cancelled' && (apt.pointsRedeemed || 0) > 0
            ? `Cancelled & refunded ${apt.pointsRedeemed} loyalty pts.`
            : `Appointment marked ${nextStatus}.`,
        'success'
      );
    } catch {
      showToast('Could not update appointment status.', 'error');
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
      await createWalkInAppointment({
        clientName: walkInName,
        clientEmail: walkInEmail,
        clientPhone: walkInPhone,
        services: selectedWalkInServices,
        providerName: walkInProvider || studioProviders[0] || businessConfig.ownerName,
        dateStr: walkInDate,
        startTime: walkInTime,
        notes: walkInNotes,
      });
      setWalkInName('');
      setWalkInPhone('');
      setWalkInEmail('');
      setWalkInNotes('');
      setShowWalkInModal(false);
      showToast('Walk-in appointment added to calendar.', 'success');
    } catch {
      showToast('Could not save walk-in booking.', 'error');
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
            ['schedule', 'Schedule'],
            ['services', 'Services & Classes'],
            ['catalog', 'Products, Orders & Deals'],
            ['clients', `Clients (${clients.length})`],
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
                              onClick={() => void handleStatusChange(apt, 'completed')}
                              className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#15803D] text-white text-xs font-medium hover:bg-[#166534] inline-flex items-center gap-1.5"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Complete &amp; Award Pts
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
                      </div>
                    </div>
                  ))}
                </div>
              )}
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
                return (
                  <div key={client.uid} className="p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-base font-bold text-stone-900">{client.displayName}</h3>
                        <p className="text-xs text-stone-500 mt-0.5">
                          {client.email}
                          {client.phone ? ` · ${client.phone}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-4 text-xs text-stone-600 tabular-nums">
                        <span>{client.visitCount} visits</span>
                        <span className="font-mono font-semibold text-[#15803D]">
                          {formatCurrency(client.totalSpentCents)}
                        </span>
                        <span className="font-mono font-semibold text-stone-900">
                          {client.loyaltyPoints} pts
                        </span>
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

      {/* TAB 5: STUDIO SETTINGS & PLAY STORE READINESS */}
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
                  onClick={() => void handleStatusChange(selectedApt, 'completed')}
                  className="w-full min-h-[44px] rounded-xl bg-[#15803D] text-white text-sm font-semibold hover:bg-[#166534] inline-flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Complete &amp; Award Loyalty Pts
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
              Add to Calendar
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
    </div>
  );
};
