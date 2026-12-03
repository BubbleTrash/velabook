import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BellRing,
  Building2,
  CalendarCheck2,
  Car,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  Globe,
  MapPin,
  Plus,
  Search,
  Star,
  Tag,
  Users,
  X,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import {
  CLASS_CATEGORIES,
  ClassCategory,
  ClassLocationType,
  LOYALTY_CENTS_PER_POINT,
  MIN_REDEEMABLE_POINTS,
  StudioClass,
  StudioService,
  WaitlistWindow,
} from '../types/studio';
import {
  bookClassReservation,
  bookServiceAppointment,
  joinWaitlist,
  updateClientProfile,
} from '../services/studioData';
import {
  computeAvailableSlots,
  formatCurrency,
  formatDisplayDate,
  formatDuration,
  formatTime12h,
  getStudioProviders,
  getUpcomingDates,
  toDateStr,
} from '../utils/scheduling';

interface BookingViewProps {
  initialMode?: 'services' | 'classes';
  initialService?: StudioService | null;
  initialPromoCode?: string;
  onBookedSuccess: () => void;
}

export const BookingView: React.FC<BookingViewProps> = ({
  initialMode = 'services',
  initialService = null,
  initialPromoCode = '',
  onBookedSuccess,
}) => {
  const {
    user,
    userProfile,
    businessConfig,
    services,
    classes,
    deals,
    reviews,
    bookedSlots,
    blockedTimes,
    signInWithGoogle,
    showToast,
  } = useStudio();

  const [mode, setMode] = useState<'services' | 'classes'>(initialMode);
  const activeServices = useMemo(() => services.filter((s) => s.active), [services]);
  const activeClasses = useMemo(() => classes.filter((c) => c.active), [classes]);
  const activeDeals = useMemo(() => deals.filter((d) => d.active), [deals]);

  // Multi-service combo selection (1 to 10 services)
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>(
    initialService?.id ? [initialService.id] : []
  );
  const [showServicePicker, setShowServicePicker] = useState(false);
  const [showBusinessDetails, setShowBusinessDetails] = useState(false);
  const [locationType, setLocationType] = useState<ClassLocationType>('at_business');

  // Multi-stylist / provider selection
  const studioProviders = useMemo(
    () => getStudioProviders(businessConfig, activeServices),
    [businessConfig, activeServices]
  );
  const [selectedProvider, setSelectedProvider] = useState<string>(
    initialService?.providerName || businessConfig.ownerName || ''
  );

  const dates = useMemo(() => getUpcomingDates(14), []);
  const [selectedDateStr, setSelectedDateStr] = useState<string>(
    dates[0]?.dateStr || toDateStr(new Date())
  );
  const [selectedTime, setSelectedTime] = useState<string>('');
  const [promoCodeInput, setPromoCodeInput] = useState<string>(initialPromoCode);
  const [redeemEnabled, setRedeemEnabled] = useState(false);
  const [pointsToRedeem, setPointsToRedeem] = useState(0);
  const [clientPhone, setClientPhone] = useState<string>(userProfile?.phone || '');
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Waitlist drawer state
  const [showWaitlistForm, setShowWaitlistForm] = useState(false);
  const [waitlistWindow, setWaitlistWindow] = useState<WaitlistWindow>('any');
  const [waitlistNotes, setWaitlistNotes] = useState('');
  const [joiningWaitlist, setJoiningWaitlist] = useState(false);

  // Optional first-visit Intake & Consent capture
  const [showIntakeSection, setShowIntakeSection] = useState(false);
  const [intakeHairHistory, setIntakeHairHistory] = useState('');
  const [intakeAllergies, setIntakeAllergies] = useState('');
  const [intakeConsent, setIntakeConsent] = useState(false);

  // Class filters
  const [classLocationFilter, setClassLocationFilter] = useState<'all' | ClassLocationType>('all');
  const [classCategoryFilter, setClassCategoryFilter] = useState<'All' | ClassCategory>('All');
  const [classSearch, setClassSearch] = useState('');
  const [bookingClassId, setBookingClassId] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (initialService?.id) {
      setSelectedServiceIds([initialService.id]);
      setSelectedProvider(initialService.providerName || studioProviders[0] || businessConfig.ownerName);
    } else if (selectedServiceIds.length === 0 && activeServices.length > 0) {
      setSelectedServiceIds([activeServices[0].id]);
      setSelectedProvider(activeServices[0].providerName || studioProviders[0] || businessConfig.ownerName);
    }
  }, [initialService, activeServices, selectedServiceIds.length, studioProviders, businessConfig.ownerName]);

  useEffect(() => {
    if (!selectedProvider && studioProviders.length > 0) {
      setSelectedProvider(studioProviders[0]);
    }
  }, [selectedProvider, studioProviders]);

  useEffect(() => {
    if (initialPromoCode) {
      setPromoCodeInput(initialPromoCode);
    }
  }, [initialPromoCode]);

  useEffect(() => {
    if (userProfile?.phone && !clientPhone) {
      setClientPhone(userProfile.phone);
    }
  }, [userProfile?.phone, clientPhone]);

  const selectedServices = useMemo(() => {
    const map = new Map(activeServices.map((s) => [s.id, s]));
    const resolved = selectedServiceIds
      .map((id) => map.get(id))
      .filter((s): s is StudioService => Boolean(s));
    if (resolved.length === 0 && activeServices.length > 0) {
      return [activeServices[0]];
    }
    return resolved;
  }, [activeServices, selectedServiceIds]);

  const totalDurationMinutes = useMemo(
    () =>
      Math.max(
        5,
        Math.min(
          600,
          selectedServices.reduce((sum, s) => sum + s.durationMinutes, 0)
        )
      ),
    [selectedServices]
  );

  const supportsMobile = useMemo(
    () =>
      selectedServices.length > 0 &&
      selectedServices.every((s) => s.serviceType === 'mobile' || s.serviceType === 'both'),
    [selectedServices]
  );

  const supportsStudio = useMemo(
    () =>
      selectedServices.length > 0 &&
      selectedServices.every((s) => s.serviceType === 'at_business' || s.serviceType === 'both'),
    [selectedServices]
  );

  // Keep locationType valid when services change
  useEffect(() => {
    if (selectedServices.length === 0) return;
    if (!supportsMobile && locationType === 'mobile') {
      setLocationType('at_business');
    } else if (!supportsStudio && supportsMobile && locationType === 'at_business') {
      setLocationType('mobile');
    }
  }, [selectedServices.length, supportsMobile, supportsStudio, locationType]);

  const activeProviderName =
    selectedProvider || selectedServices[0]?.providerName || businessConfig.ownerName || 'Stylist';

  const slotBuckets = useMemo(() => {
    if (selectedServices.length === 0) return { morning: [], afternoon: [], evening: [] };
    return computeAvailableSlots({
      dateStr: selectedDateStr,
      durationMinutes: totalDurationMinutes,
      config: businessConfig,
      bookedSlots,
      blockedTimes,
      providerName: activeProviderName,
    });
  }, [
    selectedServices.length,
    selectedDateStr,
    totalDurationMinutes,
    businessConfig,
    bookedSlots,
    blockedTimes,
    activeProviderName,
  ]);

  // Clear selected time if date/services/provider changed and slot is no longer available
  useEffect(() => {
    const allSlots = [...slotBuckets.morning, ...slotBuckets.afternoon, ...slotBuckets.evening];
    if (selectedTime && !allSlots.includes(selectedTime)) {
      setSelectedTime('');
    }
  }, [slotBuckets, selectedTime]);

  const matchedDeal = useMemo(() => {
    const code = promoCodeInput.trim().toUpperCase();
    if (!code) return null;
    const today = toDateStr(new Date());
    return (
      activeDeals.find((d) => d.promoCode.toUpperCase() === code && d.validUntilStr >= today) ||
      null
    );
  }, [promoCodeInput, activeDeals]);

  const availablePoints = Math.max(0, Math.floor(userProfile?.loyaltyPoints ?? 0));

  const pricing = useMemo(() => {
    const base = selectedServices.reduce((sum, s) => sum + s.priceCents, 0);
    const promoDiscount = matchedDeal ? Math.round((base * matchedDeal.discountPercent) / 100) : 0;
    const afterPromo = Math.max(0, base - promoDiscount);
    const maxRedeemablePts = Math.min(
      availablePoints,
      Math.floor(afterPromo / LOYALTY_CENTS_PER_POINT)
    );
    const appliedPoints =
      redeemEnabled && maxRedeemablePts >= MIN_REDEEMABLE_POINTS
        ? Math.max(MIN_REDEEMABLE_POINTS, Math.min(pointsToRedeem, maxRedeemablePts))
        : 0;
    const loyaltyDiscount = appliedPoints * LOYALTY_CENTS_PER_POINT;
    const totalDiscount = Math.min(base, promoDiscount + loyaltyDiscount);
    return {
      base,
      promoDiscount,
      maxRedeemablePts,
      appliedPoints,
      loyaltyDiscount,
      final: base - totalDiscount,
    };
  }, [selectedServices, matchedDeal, availablePoints, redeemEnabled, pointsToRedeem]);

  // Keep pointsToRedeem bounded when price or toggle changes
  useEffect(() => {
    if (!redeemEnabled) return;
    if (pricing.maxRedeemablePts < MIN_REDEEMABLE_POINTS) {
      setRedeemEnabled(false);
      setPointsToRedeem(0);
    } else if (pointsToRedeem < MIN_REDEEMABLE_POINTS) {
      setPointsToRedeem(Math.min(100, pricing.maxRedeemablePts));
    } else if (pointsToRedeem > pricing.maxRedeemablePts) {
      setPointsToRedeem(pricing.maxRedeemablePts);
    }
  }, [redeemEnabled, pricing.maxRedeemablePts, pointsToRedeem]);

  const toggleServiceInCombo = (svc: StudioService) => {
    setSelectedServiceIds((prev) => {
      const exists = prev.includes(svc.id);
      if (exists) {
        if (prev.length <= 1) {
          showToast('Keep at least one service selected.', 'info');
          return prev;
        }
        return prev.filter((id) => id !== svc.id);
      }
      if (prev.length >= 10) {
        showToast('You can combine up to 10 services per appointment.', 'info');
        return prev;
      }
      return [...prev, svc.id];
    });
  };

  const averageRating = useMemo(() => {
    if (reviews.length === 0) return '5.0';
    return (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1);
  }, [reviews]);

  const filteredClasses = useMemo(() => {
    return activeClasses.filter((cls) => {
      if (classLocationFilter !== 'all' && cls.locationType !== classLocationFilter) return false;
      if (classCategoryFilter !== 'All' && cls.category !== classCategoryFilter) return false;
      if (classSearch.trim()) {
        const q = classSearch.toLowerCase();
        if (
          !cls.title.toLowerCase().includes(q) &&
          !cls.instructorName.toLowerCase().includes(q) &&
          !cls.category.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [activeClasses, classLocationFilter, classCategoryFilter, classSearch]);

  const handleConfirmServiceBooking = async () => {
    if (selectedServices.length === 0 || !selectedTime) {
      showToast('Please pick an available time slot first.', 'info');
      return;
    }
    if (!user) {
      await signInWithGoogle();
      return;
    }
    setIsSubmitting(true);
    try {
      await bookServiceAppointment({
        clientId: user.uid,
        clientName: userProfile?.displayName || user.displayName || 'Valued Client',
        clientEmail: user.email || '',
        clientPhone: clientPhone || userProfile?.phone || '',
        services: selectedServices,
        providerName: activeProviderName,
        dateStr: selectedDateStr,
        startTime: selectedTime,
        locationType,
        promoCode: matchedDeal?.promoCode || '',
        discountPercent: matchedDeal?.discountPercent || 0,
        pointsToRedeem: pricing.appliedPoints,
        currentLoyaltyPoints: availablePoints,
        notes,
        studioName: businessConfig.name,
      });

      if (
        !userProfile?.intakeForm?.consentAccepted &&
        (intakeConsent || intakeHairHistory.trim() || intakeAllergies.trim())
      ) {
        await updateClientProfile({
          uid: user.uid,
          displayName: userProfile?.displayName || user.displayName || 'Valued Client',
          phone: clientPhone || userProfile?.phone || '',
          intakeForm: {
            hairHistory: intakeHairHistory.trim(),
            allergies: intakeAllergies.trim(),
            preferences: userProfile?.intakeForm?.preferences || '',
            consentAccepted: intakeConsent,
            signedAtStr: intakeConsent ? toDateStr(new Date()) : '',
          },
        }).catch(() => {
          // Non-blocking: booking already succeeded
        });
      }

      const label =
        selectedServices.length === 1
          ? selectedServices[0].name
          : `${selectedServices.length}-service combo`;
      showToast(`Booked ${label} for ${formatTime12h(selectedTime)}!`, 'success');
      setSelectedTime('');
      setNotes('');
      setRedeemEnabled(false);
      setPointsToRedeem(0);
      setShowIntakeSection(false);
      onBookedSuccess();
    } catch (err) {
      if (err instanceof Error && err.message === 'SLOT_TAKEN') {
        showToast('Someone just claimed that exact time slot — please pick another.', 'error');
        setSelectedTime('');
      } else {
        showToast('Could not complete booking. Please try again.', 'error');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleJoinWaitlist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedServices.length === 0) return;
    if (!user) {
      await signInWithGoogle();
      return;
    }
    setJoiningWaitlist(true);
    try {
      await joinWaitlist({
        clientId: user.uid,
        clientName: userProfile?.displayName || user.displayName || 'Valued Client',
        clientEmail: user.email || '',
        clientPhone: clientPhone || userProfile?.phone || '',
        serviceId: selectedServices[0].id,
        serviceName: selectedServices.map((s) => s.name).join(' + '),
        providerName: activeProviderName,
        dateStr: selectedDateStr,
        preferredWindow: waitlistWindow,
        notes: waitlistNotes,
      });
      showToast(`You're on the waitlist for ${formatDisplayDate(selectedDateStr)}!`, 'success');
      setShowWaitlistForm(false);
      setWaitlistNotes('');
    } catch {
      showToast('Could not join waitlist right now.', 'error');
    } finally {
      setJoiningWaitlist(false);
    }
  };

  const handleReserveClass = async (studioClass: StudioClass) => {
    if (studioClass.bookedCount >= studioClass.capacity) {
      showToast('This class is currently full.', 'info');
      return;
    }
    if (!user) {
      await signInWithGoogle();
      return;
    }
    setBookingClassId(studioClass.id);
    try {
      await bookClassReservation({
        clientId: user.uid,
        clientName: userProfile?.displayName || user.displayName || 'Valued Client',
        clientEmail: user.email || '',
        clientPhone: clientPhone || userProfile?.phone || '',
        studioClass,
        studioName: businessConfig.name,
      });
      showToast(`Spot reserved for ${studioClass.title}!`, 'success');
      onBookedSuccess();
    } catch {
      showToast('Unable to reserve class right now.', 'error');
    } finally {
      setBookingClassId(null);
    }
  };

  const selectedMonthHeading = useMemo(() => {
    const match = dates.find((d) => d.dateStr === selectedDateStr);
    return match ? match.monthLong : 'Schedule';
  }, [dates, selectedDateStr]);

  const totalOpenSlots =
    slotBuckets.morning.length + slotBuckets.afternoon.length + slotBuckets.evening.length;
  const bufferMinutes = businessConfig.bufferMinutes ?? 0;

  return (
    <div className="space-y-6 pb-10">
      {/* Studio Summary + Mode Switcher */}
      <div className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-stone-900">{businessConfig.name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-stone-600">
              <span className="inline-flex items-center gap-1 font-medium text-stone-900 tabular-nums">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                {averageRating} ({reviews.length})
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {businessConfig.city}, {businessConfig.state}
              </span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => setShowBusinessDetails((v) => !v)}
                className="text-[#2563EB] hover:underline font-medium inline-flex items-center gap-0.5"
              >
                View Business Details
                {showBusinessDetails ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          <div className="inline-flex items-center p-1 bg-stone-100 rounded-xl self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setMode('services')}
              className={`min-h-[40px] px-4 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                mode === 'services'
                  ? 'bg-white text-stone-900 shadow-sm'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Appointments
            </button>
            <button
              type="button"
              onClick={() => setMode('classes')}
              className={`min-h-[40px] px-4 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                mode === 'classes'
                  ? 'bg-white text-stone-900 shadow-sm'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Classes ({activeClasses.length})
            </button>
          </div>
        </div>

        {showBusinessDetails && (
          <div className="mt-4 pt-4 border-t border-stone-100 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-stone-600">
            <div>
              <p className="font-semibold text-stone-900 mb-1">Location</p>
              <p className="inline-flex items-start gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-stone-400 shrink-0 mt-0.5" />
                <span>
                  {businessConfig.address}, {businessConfig.city}, {businessConfig.state}
                </span>
              </p>
            </div>
            <div>
              <p className="font-semibold text-stone-900 mb-1">Hours &amp; Contact</p>
              <p>
                {formatTime12h(businessConfig.openTime)} – {formatTime12h(businessConfig.closeTime)}
              </p>
              <p className="mt-0.5">
                {businessConfig.phone} · {businessConfig.email}
              </p>
            </div>
            <div>
              <p className="font-semibold text-stone-900 mb-1">Cancellation Policy</p>
              <p>{businessConfig.cancellationPolicy}</p>
            </div>
          </div>
        )}
      </div>

      {/* MODE A: 1-on-1 & Multi-Service Combo Booking */}
      {mode === 'services' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Date Scroller, Multi-Service Picker, Provider & Time Slots */}
          <div className="lg:col-span-8 space-y-5">
            {/* Horizontal Weekly Date Scroller */}
            <div className="bg-white border border-stone-200 rounded-2xl p-5">
              <div className="flex items-baseline justify-between mb-4">
                <h2 className="text-lg font-bold text-stone-900">
                  {selectedMonthHeading}{' '}
                  <span className="text-sm font-normal text-stone-500">Select a Day</span>
                </h2>
                <span className="text-xs text-stone-500 tabular-nums">
                  {totalOpenSlots} open {totalOpenSlots === 1 ? 'slot' : 'slots'}
                </span>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                {dates.map((d) => {
                  const isSelected = d.dateStr === selectedDateStr;
                  const isClosed = !businessConfig.workDays.includes(d.dayOfWeek);
                  return (
                    <button
                      key={d.dateStr}
                      type="button"
                      onClick={() => setSelectedDateStr(d.dateStr)}
                      className={`min-w-[60px] min-h-[68px] px-2 py-2.5 rounded-xl flex flex-col items-center justify-center transition-colors shrink-0 ${
                        isSelected
                          ? 'bg-[#D93848] text-white'
                          : isClosed
                            ? 'bg-stone-50 text-stone-400 hover:bg-stone-100'
                            : 'bg-white border border-stone-200 text-stone-800 hover:border-stone-400'
                      }`}
                    >
                      <span className="text-[11px] font-medium tracking-wide">
                        {d.weekdayShort}
                      </span>
                      <span className="text-base font-bold mt-0.5 tabular-nums">{d.dayNum}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selected Services (Multi-Service Combo Builder) + Provider Selector */}
            <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-stone-500">
                    {selectedServices.length > 1
                      ? `Combo Appointment (${selectedServices.length} services)`
                      : 'Selected Service'}
                  </p>
                  <h3 className="text-base font-semibold text-stone-900 mt-0.5">
                    {selectedServices.length > 0
                      ? selectedServices.map((s) => s.name).join(' + ')
                      : 'No active services available'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowServicePicker((v) => !v)}
                  className="min-h-[40px] px-3 py-1.5 text-sm font-medium text-[#2563EB] hover:bg-blue-50 rounded-lg transition-colors whitespace-nowrap inline-flex items-center gap-1"
                >
                  {showServicePicker ? (
                    'Done'
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      Add / Change
                    </>
                  )}
                </button>
              </div>

              {/* Selected services list when multiple are stacked */}
              {selectedServices.length > 1 && !showServicePicker && (
                <div className="divide-y divide-stone-100 border-t border-stone-100 pt-2">
                  {selectedServices.map((svc) => (
                    <div
                      key={svc.id}
                      className="py-2 flex items-center justify-between gap-3 text-xs"
                    >
                      <span className="text-stone-800 font-medium">
                        {svc.name}{' '}
                        <span className="text-stone-500 font-normal">
                          · {formatDuration(svc.durationMinutes)}
                        </span>
                      </span>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="font-mono font-semibold text-stone-900 tabular-nums">
                          {formatCurrency(svc.priceCents)}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleServiceInCombo(svc)}
                          className="text-stone-400 hover:text-red-600 p-1"
                          aria-label={`Remove ${svc.name}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {selectedServices.length > 0 && !showServicePicker && (
                <div className="pt-3 border-t border-stone-100 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-full bg-[#F4ECE7] text-[#B91C2E] font-bold text-sm flex items-center justify-center shrink-0">
                      {activeProviderName
                        .split(' ')
                        .map((w) => w[0])
                        .join('')
                        .slice(0, 2)
                        .toUpperCase()}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-stone-900">{activeProviderName}</p>
                      <p className="text-xs text-stone-500 tabular-nums">
                        Total {formatDuration(totalDurationMinutes)} ·{' '}
                        <span className="font-mono font-semibold text-stone-900">
                          {formatCurrency(pricing.base)}
                        </span>
                      </p>
                    </div>
                  </div>

                  {supportsMobile && supportsStudio && (
                    <div className="inline-flex p-1 bg-stone-100 rounded-xl">
                      <button
                        type="button"
                        onClick={() => setLocationType('at_business')}
                        className={`min-h-[36px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                          locationType === 'at_business'
                            ? 'bg-white text-stone-900 shadow-sm'
                            : 'text-stone-600'
                        }`}
                      >
                        <Building2 className="w-3.5 h-3.5" />
                        At Studio
                      </button>
                      <button
                        type="button"
                        onClick={() => setLocationType('mobile')}
                        className={`min-h-[36px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                          locationType === 'mobile'
                            ? 'bg-white text-stone-900 shadow-sm'
                            : 'text-stone-600'
                        }`}
                      >
                        <Car className="w-3.5 h-3.5" />
                        Mobile
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Stylist / Provider Selector when studio has multiple providers */}
              {studioProviders.length > 1 && !showServicePicker && (
                <div className="pt-3 border-t border-stone-100">
                  <p className="text-xs font-medium text-stone-500 mb-2">Choose Stylist / Provider</p>
                  <div className="flex flex-wrap gap-2">
                    {studioProviders.map((prov) => {
                      const active = activeProviderName === prov;
                      return (
                        <button
                          key={prov}
                          type="button"
                          onClick={() => setSelectedProvider(prov)}
                          className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium transition-colors ${
                            active
                              ? 'bg-stone-900 text-white'
                              : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                          }`}
                        >
                          {prov}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Multi-Service Picker Drawer */}
              {showServicePicker && (
                <div className="pt-3 border-t border-stone-100 space-y-2">
                  <p className="text-xs text-stone-500">
                    Tap to combine multiple services into one visit (combined duration &amp; price).
                  </p>
                  <div className="divide-y divide-stone-100 max-h-80 overflow-y-auto">
                    {activeServices.map((svc) => {
                      const checked = selectedServices.some((s) => s.id === svc.id);
                      return (
                        <button
                          key={svc.id}
                          type="button"
                          onClick={() => toggleServiceInCombo(svc)}
                          className={`w-full py-3 px-2.5 flex items-center justify-between gap-3 text-left rounded-lg transition-colors ${
                            checked ? 'bg-[#FFF5F5]' : 'hover:bg-stone-50'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                checked
                                  ? 'bg-[#D93848] border-[#D93848] text-white'
                                  : 'border-stone-300 bg-white'
                              }`}
                            >
                              {checked && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-stone-900 truncate">
                                {svc.name}
                              </p>
                              <p className="text-xs text-stone-500">
                                {svc.category} · {formatDuration(svc.durationMinutes)} ·{' '}
                                {svc.providerName}
                              </p>
                            </div>
                          </div>
                          <span className="font-mono text-sm font-semibold text-[#15803D] tabular-nums shrink-0">
                            {formatCurrency(svc.priceCents)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Available Time Slots Grid */}
            <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold text-stone-900">
                  {formatDisplayDate(selectedDateStr)}
                </h3>
                <span className="text-xs text-stone-500">
                  {businessConfig.city}, {businessConfig.state}
                  {bufferMinutes > 0 ? ` · ${bufferMinutes}m prep buffer` : ''}
                </span>
              </div>

              {totalOpenSlots === 0 ? (
                <div className="py-6 text-center space-y-3">
                  <div>
                    <p className="text-sm font-medium text-stone-800">
                      No available times for {formatDuration(totalDurationMinutes)} with{' '}
                      {activeProviderName} on this date.
                    </p>
                    <p className="text-xs text-stone-500 mt-1">
                      Try another day{studioProviders.length > 1 ? ' or another stylist' : ''} above, or join the waitlist for cancellations.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowWaitlistForm((v) => !v)}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 inline-flex items-center gap-1.5"
                  >
                    <BellRing className="w-3.5 h-3.5" />
                    {showWaitlistForm ? 'Hide Waitlist Form' : 'Join Waitlist for This Date'}
                  </button>
                </div>
              ) : (
                <div className="space-y-5">
                  {(
                    [
                      ['Morning', slotBuckets.morning],
                      ['Afternoon', slotBuckets.afternoon],
                      ['Evening', slotBuckets.evening],
                    ] as const
                  ).map(
                    ([label, slots]) =>
                      slots.length > 0 && (
                        <div key={label}>
                          <p className="text-xs font-medium text-stone-500 mb-2.5">{label}</p>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                            {slots.map((timeStr) => {
                              const isChosen = selectedTime === timeStr;
                              return (
                                <button
                                  key={timeStr}
                                  type="button"
                                  onClick={() => setSelectedTime(timeStr)}
                                  className={`min-h-[44px] px-3 py-2.5 rounded-xl font-mono text-sm font-semibold tabular-nums transition-all ${
                                    isChosen
                                      ? 'bg-stone-900 text-white ring-2 ring-stone-900 ring-offset-2'
                                      : 'bg-[#D93848] text-white hover:bg-[#BE2B3B] active:scale-[0.98]'
                                  }`}
                                >
                                  {formatTime12h(timeStr)}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )
                  )}
                  <div className="pt-2 border-t border-stone-100 flex items-center justify-between gap-2 text-xs">
                    <span className="text-stone-500">Need a different time on this day?</span>
                    <button
                      type="button"
                      onClick={() => setShowWaitlistForm((v) => !v)}
                      className="font-semibold text-[#D93848] hover:underline inline-flex items-center gap-1"
                    >
                      <BellRing className="w-3.5 h-3.5" />
                      {showWaitlistForm ? 'Close waitlist' : 'Join waitlist'}
                    </button>
                  </div>
                </div>
              )}

              {showWaitlistForm && selectedServices.length > 0 && (
                <form
                  onSubmit={(e) => void handleJoinWaitlist(e)}
                  className="rounded-xl border border-stone-200 bg-[#FAF9F7] p-4 space-y-3 text-left"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-stone-900">
                      Waitlist for {formatDisplayDate(selectedDateStr)}
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowWaitlistForm(false)}
                      className="text-stone-400 hover:text-stone-700"
                      aria-label="Close waitlist form"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-stone-600 mb-1">
                        Preferred Window
                      </label>
                      <select
                        value={waitlistWindow}
                        onChange={(e) => setWaitlistWindow(e.target.value as WaitlistWindow)}
                        className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 bg-white text-xs text-stone-900"
                      >
                        <option value="any">Any time of day</option>
                        <option value="morning">Morning (Before 12 PM)</option>
                        <option value="afternoon">Afternoon (12 – 5 PM)</option>
                        <option value="evening">Evening (After 5 PM)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-600 mb-1">
                        Mobile Phone (for opening alert)
                      </label>
                      <input
                        type="tel"
                        maxLength={30}
                        placeholder="(555) 123-4567"
                        value={clientPhone}
                        onChange={(e) => setClientPhone(e.target.value)}
                        className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 bg-white text-xs text-stone-900"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-600 mb-1">
                      Note (optional)
                    </label>
                    <input
                      type="text"
                      maxLength={300}
                      placeholder="Flexible after 2 PM, prefer quick trim..."
                      value={waitlistNotes}
                      onChange={(e) => setWaitlistNotes(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 bg-white text-xs text-stone-900"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={joiningWaitlist}
                    className="w-full min-h-[44px] rounded-xl bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 disabled:opacity-50"
                  >
                    {joiningWaitlist
                      ? 'Saving Request...'
                      : user
                        ? 'Notify Me If a Spot Opens'
                        : 'Sign in with Google to Join Waitlist'}
                  </button>
                </form>
              )}
            </div>
          </div>

          {/* Right Column: Booking Summary, Loyalty Points Redemption & Confirmation */}
          <aside className="lg:col-span-4 bg-white border border-stone-200 rounded-2xl p-5 sm:p-6 space-y-5 lg:sticky lg:top-20">
            <h3 className="text-base font-bold text-stone-900">Booking Summary</h3>

            {selectedServices.length > 0 ? (
              <>
                <div className="space-y-2.5 text-sm border-b border-stone-100 pb-4">
                  {selectedServices.map((svc) => (
                    <div key={svc.id} className="flex justify-between gap-2">
                      <span className="text-stone-700">{svc.name}</span>
                      <span className="font-mono font-medium text-stone-900 tabular-nums shrink-0">
                        {formatCurrency(svc.priceCents)}
                      </span>
                    </div>
                  ))}
                  <div className="flex justify-between gap-2 text-xs text-stone-500 pt-1">
                    <span>Date &amp; Time</span>
                    <span className="font-medium text-stone-800 tabular-nums">
                      {selectedTime
                        ? `${formatDisplayDate(selectedDateStr).split(',')[0]} · ${formatTime12h(selectedTime)}`
                        : 'Select a time slot'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2 text-xs text-stone-500">
                    <span>Stylist &amp; Total Time</span>
                    <span className="text-stone-800 tabular-nums">
                      {activeProviderName} · {formatDuration(totalDurationMinutes)}
                    </span>
                  </div>
                  {matchedDeal && (
                    <div className="flex justify-between gap-2 text-xs text-[#15803D] font-medium">
                      <span>Promo ({matchedDeal.promoCode})</span>
                      <span className="font-mono tabular-nums">
                        -{formatCurrency(pricing.promoDiscount)}
                      </span>
                    </div>
                  )}
                  {pricing.appliedPoints > 0 && (
                    <div className="flex justify-between gap-2 text-xs text-[#15803D] font-medium">
                      <span>Loyalty ({pricing.appliedPoints} pts)</span>
                      <span className="font-mono tabular-nums">
                        -{formatCurrency(pricing.loyaltyDiscount)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Promo Code Input */}
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1.5">
                    Promo / Deal Code
                  </label>
                  <div className="relative">
                    <Tag className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      maxLength={24}
                      placeholder="e.g. WELCOME20"
                      value={promoCodeInput}
                      onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
                      className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-stone-200 text-sm font-mono uppercase text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#D93848]/20 focus:border-[#D93848]"
                    />
                  </div>
                  {promoCodeInput.trim() && !matchedDeal && (
                    <p className="mt-1 text-xs text-stone-500">
                      No active deal matches that code.
                    </p>
                  )}
                </div>

                {/* Loyalty Points Redemption */}
                {user && availablePoints >= MIN_REDEEMABLE_POINTS && pricing.maxRedeemablePts >= MIN_REDEEMABLE_POINTS && (
                  <div className="rounded-xl border border-stone-200 bg-[#FAF9F7] p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Award className="w-4 h-4 text-[#D93848] shrink-0" />
                        <div>
                          <p className="text-xs font-semibold text-stone-900">
                            Redeem Loyalty Points
                          </p>
                          <p className="text-[11px] text-stone-500 tabular-nums">
                            Balance: {availablePoints} pts (100 pts = $5.00 off)
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={redeemEnabled}
                        onClick={() => {
                          const next = !redeemEnabled;
                          setRedeemEnabled(next);
                          if (next) {
                            setPointsToRedeem(
                              Math.min(pricing.maxRedeemablePts, Math.max(MIN_REDEEMABLE_POINTS, 100))
                            );
                          } else {
                            setPointsToRedeem(0);
                          }
                        }}
                        className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
                          redeemEnabled ? 'bg-[#D93848]' : 'bg-stone-300'
                        }`}
                      >
                        <span
                          className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                            redeemEnabled ? 'translate-x-5.5' : 'translate-x-0.5'
                          }`}
                        />
                      </button>
                    </div>

                    {redeemEnabled && (
                      <div className="space-y-2 pt-1">
                        <div className="flex items-center justify-between text-xs tabular-nums">
                          <span className="text-stone-600">Using {pricing.appliedPoints} pts</span>
                          <span className="font-mono font-semibold text-[#15803D]">
                            Save {formatCurrency(pricing.loyaltyDiscount)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={MIN_REDEEMABLE_POINTS}
                          max={pricing.maxRedeemablePts}
                          step={20}
                          value={pricing.appliedPoints}
                          onChange={(e) => setPointsToRedeem(Number(e.target.value))}
                          className="w-full accent-[#D93848]"
                        />
                        <div className="flex items-center justify-between text-[11px] text-stone-500 tabular-nums">
                          <span>{MIN_REDEEMABLE_POINTS} pts</span>
                          <button
                            type="button"
                            onClick={() => setPointsToRedeem(pricing.maxRedeemablePts)}
                            className="text-[#D93848] font-medium hover:underline"
                          >
                            Use Max ({pricing.maxRedeemablePts} pts)
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Phone & Notes */}
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-stone-600 mb-1.5">
                      Mobile Phone (for reminders)
                    </label>
                    <input
                      type="tel"
                      maxLength={30}
                      placeholder="(555) 123-4567"
                      value={clientPhone}
                      onChange={(e) => setClientPhone(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-200 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#D93848]/20 focus:border-[#D93848]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-600 mb-1.5">
                      Notes for Stylist / Provider
                    </label>
                    <textarea
                      rows={2}
                      maxLength={400}
                      placeholder="Hair goals, allergies, or parking notes..."
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#D93848]/20 focus:border-[#D93848]"
                    />
                  </div>
                </div>

                {/* First-Visit Digital Intake & Consent */}
                {user && !userProfile?.intakeForm?.consentAccepted && (
                  <div className="rounded-xl border border-stone-200 bg-[#FAF9F7] p-3.5 space-y-2.5">
                    <button
                      type="button"
                      onClick={() => setShowIntakeSection((v) => !v)}
                      className="w-full flex items-center justify-between text-left"
                    >
                      <span className="inline-flex items-center gap-2 text-xs font-semibold text-stone-900">
                        <ClipboardCheck className="w-4 h-4 text-[#D93848]" />
                        First-Visit Intake &amp; Consent (Optional)
                      </span>
                      {showIntakeSection ? (
                        <ChevronUp className="w-4 h-4 text-stone-500" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-stone-500" />
                      )}
                    </button>
                    {showIntakeSection && (
                      <div className="space-y-2.5 pt-1">
                        <input
                          type="text"
                          maxLength={500}
                          placeholder="Recent hair/skin treatments (color, keratin, retinol)..."
                          value={intakeHairHistory}
                          onChange={(e) => setIntakeHairHistory(e.target.value)}
                          className="w-full min-h-[40px] px-3 rounded-lg border border-stone-200 bg-white text-xs text-stone-900"
                        />
                        <input
                          type="text"
                          maxLength={400}
                          placeholder="Allergies or product sensitivities (latex, fragrance)..."
                          value={intakeAllergies}
                          onChange={(e) => setIntakeAllergies(e.target.value)}
                          className="w-full min-h-[40px] px-3 rounded-lg border border-stone-200 bg-white text-xs text-stone-900"
                        />
                        <label className="flex items-start gap-2 text-xs text-stone-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={intakeConsent}
                            onChange={(e) => setIntakeConsent(e.target.checked)}
                            className="mt-0.5 h-4 w-4 accent-[#D93848]"
                          />
                          <span>
                            I confirm this intake info is accurate and agree to {businessConfig.name}&apos;s studio service &amp; cancellation policy.
                          </span>
                        </label>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-stone-100">
                  <span className="text-sm font-semibold text-stone-900">Estimated Total</span>
                  <span className="font-mono text-lg font-bold text-[#15803D] tabular-nums">
                    {formatCurrency(pricing.final)}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={!selectedTime || isSubmitting}
                  onClick={() => void handleConfirmServiceBooking()}
                  className="w-full min-h-[48px] rounded-xl bg-[#D93848] text-white text-sm font-semibold hover:bg-[#BE2B3B] disabled:opacity-45 active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2"
                >
                  <CalendarCheck2 className="w-4 h-4" />
                  {isSubmitting
                    ? 'Confirming...'
                    : user
                      ? 'Confirm Appointment'
                      : 'Sign In & Confirm'}
                </button>
                <p className="text-[11px] text-stone-500 text-center">
                  Pay directly at the studio — zero online booking fees.
                </p>
              </>
            ) : (
              <p className="text-sm text-stone-500">
                No services are currently published. Sign in as the studio owner to add services.
              </p>
            )}
          </aside>
        </div>
      ) : (
        /* MODE B: Group Classes & Virtual / Mobile Sessions */
        <div className="space-y-5">
          <div className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  ['all', 'All Formats', Clock],
                  ['at_business', 'At Studio', Building2],
                  ['mobile', 'Mobile Services', Car],
                  ['virtual', 'Virtual Live', Globe],
                ] as const
              ).map(([val, label, Icon]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setClassLocationFilter(val)}
                  className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors ${
                    classLocationFilter === val
                      ? 'border-stone-900 bg-stone-900 text-white'
                      : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search classes, workshops, or instructors..."
                value={classSearch}
                onChange={(e) => setClassSearch(e.target.value)}
                className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-stone-200 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#D93848]/20 focus:border-[#D93848]"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setClassCategoryFilter('All')}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  classCategoryFilter === 'All'
                    ? 'bg-[#D93848] text-white'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }`}
              >
                All Categories
              </button>
              {CLASS_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setClassCategoryFilter(cat)}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    classCategoryFilter === cat
                      ? 'bg-[#D93848] text-white'
                      : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {filteredClasses.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center">
              <p className="text-sm font-medium text-stone-800">
                No upcoming classes match your filters.
              </p>
              <p className="text-xs text-stone-500 mt-1">
                Try switching format or clearing your search query.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredClasses.map((cls) => {
                const spotsLeft = Math.max(0, cls.capacity - cls.bookedCount);
                const isFull = spotsLeft <= 0;
                return (
                  <article
                    key={cls.id}
                    className="bg-white border border-stone-200 rounded-2xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs text-stone-500">
                        <span className="font-mono font-semibold text-stone-900 tabular-nums">
                          {formatDisplayDate(cls.dateStr).split(',')[0]} ·{' '}
                          {formatTime12h(cls.startTime)}
                        </span>
                        <span>
                          {formatDuration(cls.durationMinutes)} ·{' '}
                          {cls.locationType === 'virtual'
                            ? 'Virtual Live'
                            : cls.locationType === 'mobile'
                              ? 'Mobile'
                              : 'At Studio'}
                        </span>
                      </div>
                      <h3 className="mt-2 text-base font-bold text-stone-900">{cls.title}</h3>
                      <p className="mt-1 text-xs text-stone-600">
                        Instructor:{' '}
                        <span className="font-medium text-stone-800">{cls.instructorName}</span> ·{' '}
                        {cls.category}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-base font-bold text-stone-900 tabular-nums">
                          {formatCurrency(cls.priceCents)}
                        </span>
                        <span className="text-xs text-stone-500 inline-flex items-center gap-1 tabular-nums">
                          <Users className="w-3.5 h-3.5" />
                          {isFull ? 'Class Full' : `${spotsLeft} of ${cls.capacity} spots left`}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={isFull || bookingClassId === cls.id}
                        onClick={() => void handleReserveClass(cls)}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-[#D93848] text-white text-sm font-medium hover:bg-[#BE2B3B] disabled:opacity-45 transition-colors whitespace-nowrap"
                      >
                        {bookingClassId === cls.id
                          ? 'Reserving...'
                          : isFull
                            ? 'Full'
                            : 'Reserve Spot'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
