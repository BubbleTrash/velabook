import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  MoreHorizontal,
  Receipt,
  RefreshCw,
  X,
  XCircle,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { Appointment, PAYMENT_METHOD_LABELS } from '../types/studio';
import { cancelAppointment, rescheduleAppointment } from '../services/studioData';
import {
  computeAvailableSlots,
  downloadAppointmentIcs,
  formatCurrency,
  formatDisplayDate,
  formatTime12h,
  getUpcomingDates,
  toDateStr,
} from '../utils/scheduling';
import { ReceiptModal } from './ReceiptModal';

interface AppointmentsViewProps {
  onBookNew: () => void;
}

export const AppointmentsView: React.FC<AppointmentsViewProps> = ({ onBookNew }) => {
  const {
    user,
    businessConfig,
    appointments,
    classes,
    bookedSlots,
    blockedTimes,
    signInWithGoogle,
    showToast,
  } = useStudio();

  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const [typeFilter, setTypeFilter] = useState<'all' | 'service' | 'class'>('all');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  // Reschedule modal state
  const [rescheduleTarget, setRescheduleTarget] = useState<Appointment | null>(null);
  const [newDateStr, setNewDateStr] = useState<string>('');
  const [newStartTime, setNewStartTime] = useState<string>('');
  const [rescheduleNotes, setRescheduleNotes] = useState<string>('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [receiptApt, setReceiptApt] = useState<Appointment | null>(null);

  const todayStr = toDateStr(new Date());
  const dates = useMemo(() => getUpcomingDates(14), []);

  // Only show the signed-in user's own appointments in the Client Appointments view
  const myAppointments = useMemo(() => {
    if (!user) return [];
    return appointments.filter((a) => a.clientId === user.uid);
  }, [appointments, user]);

  const filteredAppointments = useMemo(() => {
    return myAppointments.filter((a) => {
      if (typeFilter !== 'all' && a.bookingType !== typeFilter) return false;
      const isUpcoming =
        (a.status === 'pending' || a.status === 'accepted') && a.dateStr >= todayStr;
      return tab === 'upcoming' ? isUpcoming : !isUpcoming;
    });
  }, [myAppointments, tab, typeFilter, todayStr]);

  const rescheduleSlots = useMemo(() => {
    if (!rescheduleTarget || !newDateStr) return [];
    const buckets = computeAvailableSlots({
      dateStr: newDateStr,
      durationMinutes: rescheduleTarget.durationMinutes,
      config: businessConfig,
      bookedSlots,
      blockedTimes,
      providerName: rescheduleTarget.providerName,
      ignoreAppointmentId: rescheduleTarget.id,
    });
    return [...buckets.morning, ...buckets.afternoon, ...buckets.evening];
  }, [rescheduleTarget, newDateStr, businessConfig, bookedSlots, blockedTimes]);

  const openRescheduleModal = (apt: Appointment) => {
    setRescheduleTarget(apt);
    setNewDateStr(apt.dateStr >= todayStr ? apt.dateStr : todayStr);
    setNewStartTime('');
    setRescheduleNotes(apt.notes || '');
    setOpenMenuId(null);
  };

  const handleConfirmReschedule = async () => {
    if (!rescheduleTarget || !newDateStr || !newStartTime) return;
    setBusyId(rescheduleTarget.id);
    try {
      await rescheduleAppointment({
        appointment: rescheduleTarget,
        newDateStr,
        newStartTime,
        notes: rescheduleNotes,
      });
      showToast('Appointment rescheduled successfully.', 'success');
      setRescheduleTarget(null);
    } catch (err) {
      if (err instanceof Error && err.message === 'SLOT_TAKEN') {
        showToast('Someone just claimed that time slot — please choose another.', 'error');
        setNewStartTime('');
      } else {
        showToast('Unable to reschedule right now.', 'error');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (apt: Appointment) => {
    setOpenMenuId(null);
    setBusyId(apt.id);
    try {
      const matchedClass =
        apt.bookingType === 'class' ? classes.find((c) => c.id === apt.serviceId) : undefined;
      await cancelAppointment(apt, matchedClass);
      showToast('Appointment cancelled.', 'info');
    } catch {
      showToast('Could not cancel appointment.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  if (!user) {
    return (
      <div className="max-w-lg mx-auto my-8 bg-white border border-stone-200 rounded-2xl p-8 text-center">
        <Calendar className="w-10 h-10 text-[#D93848] mx-auto" strokeWidth={1.6} />
        <h1 className="mt-4 text-xl font-bold text-stone-900">Your Appointments</h1>
        <p className="mt-2 text-sm text-stone-600">
          Sign in with Google to view upcoming bookings, reschedule visits, download calendar invites, and track your loyalty points.
        </p>
        <button
          type="button"
          onClick={() => void signInWithGoogle()}
          className="mt-6 min-h-[48px] px-6 py-3 rounded-xl bg-[#D93848] text-white text-sm font-semibold hover:bg-[#BE2B3B] transition-colors"
        >
          Sign in with Google
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-10">
      {/* Header + Filter Dropdown (Matching Vagaro Screenshot 2) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">Appointments</h1>
          <p className="text-sm text-stone-600 mt-0.5">
            Track upcoming bookings, reschedule in one tap, or add to your phone calendar.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            aria-label="Filter appointments"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | 'service' | 'class')}
            className="min-h-[44px] px-3.5 rounded-xl border border-stone-200 bg-white text-sm text-stone-800 focus:outline-none focus:ring-2 focus:ring-[#D93848]/20 focus:border-[#D93848]"
          >
            <option value="all">All Appointments</option>
            <option value="service">Services Only</option>
            <option value="class">Classes Only</option>
          </select>
          <button
            type="button"
            onClick={onBookNew}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#D93848] text-white text-sm font-medium hover:bg-[#BE2B3B] transition-colors whitespace-nowrap"
          >
            Book New
          </button>
        </div>
      </div>

      {/* Upcoming / Past Tabs */}
      <div className="border-b border-stone-200 flex items-center gap-8">
        <button
          type="button"
          onClick={() => setTab('upcoming')}
          className={`pb-3 text-sm font-semibold border-b-2 transition-colors min-h-[44px] ${
            tab === 'upcoming'
              ? 'border-stone-900 text-stone-900'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          Upcoming
        </button>
        <button
          type="button"
          onClick={() => setTab('past')}
          className={`pb-3 text-sm font-semibold border-b-2 transition-colors min-h-[44px] ${
            tab === 'past'
              ? 'border-stone-900 text-stone-900'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          Past &amp; Cancelled
        </button>
      </div>

      {/* Appointment Cards */}
      {filteredAppointments.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center">
          <p className="text-base font-semibold text-stone-900">
            {tab === 'upcoming' ? 'No upcoming appointments yet' : 'No past appointments'}
          </p>
          <p className="mt-1.5 text-sm text-stone-600">
            {tab === 'upcoming'
              ? `Ready for some you-time? Book your next visit at ${businessConfig.name}.`
              : 'Completed and cancelled appointments will appear here for easy rebooking.'}
          </p>
          {tab === 'upcoming' && (
            <button
              type="button"
              onClick={onBookNew}
              className="mt-5 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#D93848] text-white text-sm font-medium hover:bg-[#BE2B3B] transition-colors"
            >
              Browse Open Times
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredAppointments.map((apt) => {
            const canModify =
              (apt.status === 'pending' || apt.status === 'accepted') && apt.dateStr >= todayStr;
            const statusText =
              apt.status === 'accepted'
                ? 'Accepted'
                : apt.status === 'pending'
                  ? 'Pending Confirmation'
                  : apt.status === 'completed'
                    ? 'Completed'
                    : 'Cancelled';

            return (
              <article
                key={apt.id}
                className="bg-white border border-stone-200 rounded-2xl overflow-hidden flex flex-col justify-between"
              >
                {/* Warm Editorial Studio Banner Strip (inspired by Maeve & Co. card in Screenshot 2) */}
                <div className="bg-[#F6E2E0] px-6 py-7 flex items-center justify-center">
                  <span className="font-display text-lg font-bold tracking-[0.14em] uppercase text-[#6D4745] text-center">
                    {businessConfig.name}
                  </span>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="text-base font-bold text-stone-900">{apt.serviceName}</h2>
                        <p className="text-xs text-stone-600 mt-1">
                          with {apt.providerName} · {apt.bookingType === 'class' ? 'Group Class' : 'Appointment'}
                        </p>
                      </div>
                      <span className="font-mono text-base font-bold text-[#15803D] tabular-nums shrink-0">
                        {formatCurrency(apt.finalPriceCents)}
                      </span>
                    </div>

                    <div className="mt-3 space-y-1 text-sm text-stone-700">
                      <p className="inline-flex items-center gap-1.5 tabular-nums">
                        <Clock className="w-4 h-4 text-stone-400" />
                        <span>
                          {formatDisplayDate(apt.dateStr)} · {formatTime12h(apt.startTime)}
                        </span>
                      </p>
                      <div className="flex items-center gap-1.5 text-xs font-semibold pt-1">
                        {apt.status === 'cancelled' ? (
                          <XCircle className="w-3.5 h-3.5 text-red-600" />
                        ) : (
                          <CheckCircle2
                            className={`w-3.5 h-3.5 ${
                              apt.status === 'accepted' || apt.status === 'completed'
                                ? 'text-[#15803D]'
                                : 'text-amber-600'
                            }`}
                          />
                        )}
                        <span
                          className={
                            apt.status === 'cancelled'
                              ? 'text-red-700'
                              : apt.status === 'pending'
                                ? 'text-amber-700'
                                : 'text-[#15803D]'
                          }
                        >
                          {statusText}
                        </span>
                        {apt.promoCode && (
                          <span className="text-stone-500 font-normal">
                            · Promo {apt.promoCode}
                          </span>
                        )}
                        {(apt.pointsRedeemed ?? 0) > 0 && (
                          <span className="text-stone-500 font-normal tabular-nums">
                            · {apt.pointsRedeemed} pts redeemed
                          </span>
                        )}
                        {apt.status === 'completed' && apt.paymentMethod && apt.paymentMethod !== 'unpaid' && (
                          <span className="text-stone-500 font-normal">
                            · Paid via {PAYMENT_METHOD_LABELS[apt.paymentMethod]}
                            {(apt.tipCents || 0) > 0
                              ? ` (+${formatCurrency(apt.tipCents || 0)} tip)`
                              : ''}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Action Row (Reschedule + More) */}
                  <div className="pt-3 border-t border-stone-100 flex items-center gap-2.5 relative">
                    {canModify && apt.bookingType === 'service' ? (
                      <button
                        type="button"
                        disabled={busyId === apt.id}
                        onClick={() => openRescheduleModal(apt)}
                        className="flex-1 min-h-[44px] px-4 py-2 rounded-xl border border-stone-200 bg-white text-stone-900 text-sm font-medium hover:bg-stone-50 transition-colors inline-flex items-center justify-center gap-1.5"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Reschedule
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onBookNew}
                        className="flex-1 min-h-[44px] px-4 py-2 rounded-xl border border-stone-200 bg-white text-stone-900 text-sm font-medium hover:bg-stone-50 transition-colors"
                      >
                        Book Again
                      </button>
                    )}

                    <div className="relative flex-1">
                      <button
                        type="button"
                        onClick={() => setOpenMenuId(openMenuId === apt.id ? null : apt.id)}
                        className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-stone-200 bg-white text-stone-700 text-sm font-medium hover:bg-stone-50 transition-colors inline-flex items-center justify-center gap-1.5"
                      >
                        More
                        <MoreHorizontal className="w-4 h-4" />
                      </button>

                      {openMenuId === apt.id && (
                        <div className="absolute right-0 bottom-12 z-20 w-52 bg-white border border-stone-200 rounded-xl shadow-lg py-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setReceiptApt(apt);
                              setOpenMenuId(null);
                            }}
                            className="w-full px-3.5 py-2.5 text-left text-sm text-stone-800 hover:bg-stone-50 flex items-center gap-2"
                          >
                            <Receipt className="w-4 h-4 text-stone-500" />
                            View Receipt &amp; Pay
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              downloadAppointmentIcs(
                                apt,
                                businessConfig.name,
                                `${businessConfig.address}, ${businessConfig.city}, ${businessConfig.state}`
                              );
                              setOpenMenuId(null);
                              showToast('Calendar invite (.ics) downloaded!', 'success');
                            }}
                            className="w-full px-3.5 py-2.5 text-left text-sm text-stone-800 hover:bg-stone-50 flex items-center gap-2"
                          >
                            <CalendarPlus className="w-4 h-4 text-stone-500" />
                            Add to Calendar (.ics)
                          </button>
                          {canModify && (
                            <button
                              type="button"
                              onClick={() => void handleCancel(apt)}
                              className="w-full px-3.5 py-2.5 text-left text-sm text-red-600 hover:bg-red-50 flex items-center gap-2"
                            >
                              <XCircle className="w-4 h-4" />
                              Cancel Appointment
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Reschedule Bottom Sheet / Modal */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full max-w-lg bg-white rounded-t-3xl sm:rounded-2xl p-6 max-h-[90vh] overflow-y-auto space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-stone-900">Reschedule Appointment</h3>
                <p className="text-xs text-stone-500 mt-0.5">{rescheduleTarget.serviceName}</p>
              </div>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-stone-500 hover:text-stone-900"
                aria-label="Close reschedule dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <p className="text-xs font-medium text-stone-600 mb-2">Choose New Date</p>
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                {dates.map((d) => (
                  <button
                    key={d.dateStr}
                    type="button"
                    onClick={() => {
                      setNewDateStr(d.dateStr);
                      setNewStartTime('');
                    }}
                    className={`min-w-[58px] min-h-[62px] rounded-xl flex flex-col items-center justify-center shrink-0 transition-colors ${
                      newDateStr === d.dateStr
                        ? 'bg-[#D93848] text-white'
                        : 'border border-stone-200 bg-white text-stone-800'
                    }`}
                  >
                    <span className="text-[10px] font-medium">{d.weekdayShort}</span>
                    <span className="text-sm font-bold tabular-nums">{d.dayNum}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-stone-600 mb-2">Available Times</p>
              {rescheduleSlots.length === 0 ? (
                <p className="text-sm text-stone-500 py-4">No available slots on this date.</p>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {rescheduleSlots.map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => setNewStartTime(slot)}
                      className={`min-h-[44px] rounded-xl font-mono text-xs font-semibold tabular-nums transition-colors ${
                        newStartTime === slot
                          ? 'bg-stone-900 text-white'
                          : 'bg-[#D93848] text-white hover:bg-[#BE2B3B]'
                      }`}
                    >
                      {formatTime12h(slot)}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1.5">
                Update Notes (optional)
              </label>
              <input
                type="text"
                maxLength={400}
                value={rescheduleNotes}
                onChange={(e) => setRescheduleNotes(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-200 text-sm text-stone-900"
              />
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="flex-1 min-h-[46px] rounded-xl border border-stone-200 text-stone-700 text-sm font-medium hover:bg-stone-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!newStartTime || busyId === rescheduleTarget.id}
                onClick={() => void handleConfirmReschedule()}
                className="flex-1 min-h-[46px] rounded-xl bg-[#D93848] text-white text-sm font-semibold hover:bg-[#BE2B3B] disabled:opacity-45"
              >
                {busyId === rescheduleTarget.id ? 'Saving...' : 'Save New Time'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ReceiptModal
        appointment={receiptApt}
        businessConfig={businessConfig}
        onClose={() => setReceiptApt(null)}
        onToast={showToast}
      />
    </div>
  );
};
