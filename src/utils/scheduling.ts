import { Appointment, BlockedTime, BookedSlot, BusinessConfig } from '../types/studio';

export function formatCurrency(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins === 0 ? `${hrs} hr` : `${hrs} hr ${mins} min`;
}

export function toDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateStr(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(dateStr: string, delta: number): string {
  const d = parseDateStr(dateStr);
  d.setDate(d.getDate() + delta);
  return toDateStr(d);
}

export function getUpcomingDates(count = 14, startDateStr?: string): {
  dateStr: string;
  weekdayShort: string;
  dayNum: number;
  monthLong: string;
  dayOfWeek: number;
  fullLabel: string;
}[] {
  const start = startDateStr ? parseDateStr(startDateStr) : new Date();
  const list = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    list.push({
      dateStr: toDateStr(d),
      weekdayShort: d.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase(),
      dayNum: d.getDate(),
      monthLong: d.toLocaleDateString('en-US', { month: 'long' }),
      dayOfWeek: d.getDay(),
      fullLabel: d.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      }),
    });
  }
  return list;
}

export function formatDisplayDate(dateStr: string): string {
  const d = parseDateStr(dateStr);
  return d.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}

export function formatShortDate(dateStr: string): string {
  const d = parseDateStr(dateStr);
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToTime(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatTime12h(hhmm: string): string {
  const [hRaw, mRaw] = hhmm.split(':').map(Number);
  const h = hRaw || 0;
  const m = mRaw || 0;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export interface TimeSlotBuckets {
  morning: string[];
  afternoon: string[];
  evening: string[];
}

export function getStudioProviders(
  config: BusinessConfig,
  services: { providerName: string }[]
): string[] {
  const set = new Set<string>();
  if (config.ownerName) set.add(config.ownerName.trim());
  if (Array.isArray(config.providers)) {
    for (const p of config.providers) {
      if (p && p.trim()) set.add(p.trim());
    }
  }
  for (const s of services) {
    if (s.providerName && s.providerName.trim()) set.add(s.providerName.trim());
  }
  return Array.from(set);
}

/**
 * Generates available time slots for a selected date, provider, and total service duration,
 * excluding studio closed days, existing active booked slots (with symmetric cleanup buffer),
 * provider/studio blocked times, and past times for today.
 */
export function computeAvailableSlots(params: {
  dateStr: string;
  durationMinutes: number;
  config: BusinessConfig;
  bookedSlots: BookedSlot[];
  blockedTimes: BlockedTime[];
  providerName?: string;
  ignoreAppointmentId?: string;
}): TimeSlotBuckets {
  const {
    dateStr,
    durationMinutes,
    config,
    bookedSlots,
    blockedTimes,
    providerName,
    ignoreAppointmentId,
  } = params;
  const dateObj = parseDateStr(dateStr);
  const dayOfWeek = dateObj.getDay();

  if (!config.workDays.includes(dayOfWeek)) {
    return { morning: [], afternoon: [], evening: [] };
  }

  const openMin = timeToMinutes(config.openTime);
  const closeMin = timeToMinutes(config.closeTime);
  const step = Math.max(15, config.slotIntervalMinutes || 30);
  const buffer = Math.max(0, config.bufferMinutes ?? 0);

  const now = new Date();
  const isToday = dateStr === toDateStr(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes() + 15;

  const bookedRanges: [number, number][] = [];
  const blockRanges: [number, number][] = [];

  for (const slot of bookedSlots) {
    if (!slot.active || slot.dateStr !== dateStr) continue;
    if (ignoreAppointmentId && slot.appointmentId === ignoreAppointmentId) continue;
    // Match specific provider when multi-stylist is enabled; legacy slots without providerName block everyone
    if (
      providerName &&
      slot.providerName &&
      slot.providerName !== 'All' &&
      slot.providerName !== providerName
    ) {
      continue;
    }
    const s = timeToMinutes(slot.startTime);
    bookedRanges.push([s, s + slot.durationMinutes]);
  }

  for (const block of blockedTimes) {
    if (!block.active || block.dateStr !== dateStr) continue;
    if (
      providerName &&
      block.providerName &&
      block.providerName !== 'All' &&
      block.providerName !== providerName
    ) {
      continue;
    }
    const s = timeToMinutes(block.startTime);
    blockRanges.push([s, s + block.durationMinutes]);
  }

  const buckets: TimeSlotBuckets = { morning: [], afternoon: [], evening: [] };

  for (let start = openMin; start + durationMinutes <= closeMin; start += step) {
    if (isToday && start < nowMinutes) continue;
    const end = start + durationMinutes;
    // Symmetric buffer guard around booked appointments (cleanup before & after)
    const overlapsBooked = bookedRanges.some(
      ([os, oe]) => start < oe + buffer && end + buffer > os
    );
    if (overlapsBooked) continue;
    const overlapsBlock = blockRanges.some(([os, oe]) => start < oe && end > os);
    if (overlapsBlock) continue;

    const hhmm = minutesToTime(start);
    if (start < 12 * 60) {
      buckets.morning.push(hhmm);
    } else if (start < 17 * 60) {
      buckets.afternoon.push(hhmm);
    } else {
      buckets.evening.push(hhmm);
    }
  }

  return buckets;
}

/**
 * Generates an iCalendar (.ics) download so clients can add bookings to Apple/Google Calendar for free.
 */
export function downloadAppointmentIcs(appointment: Appointment, studioName: string, studioAddress: string): void {
  const [y, m, d] = appointment.dateStr.split('-').map(Number);
  const [hh, mm] = appointment.startTime.split(':').map(Number);
  const start = new Date(y, m - 1, d, hh, mm, 0);
  const end = new Date(start.getTime() + appointment.durationMinutes * 60 * 1000);

  const fmt = (dt: Date) =>
    `${dt.getFullYear()}${String(dt.getMonth() + 1).padStart(2, '0')}${String(dt.getDate()).padStart(2, '0')}T${String(dt.getHours()).padStart(2, '0')}${String(dt.getMinutes()).padStart(2, '0')}00`;

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//VelaBook//Studio Appointment//EN',
    'BEGIN:VEVENT',
    `UID:${appointment.id}@velabook.app`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${appointment.serviceName} at ${studioName}`,
    `DESCRIPTION:Provider: ${appointment.providerName}\\nPrice: ${formatCurrency(appointment.finalPriceCents)}\\nNotes: ${appointment.notes || 'None'}`,
    `LOCATION:${studioAddress}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `appointment-${appointment.dateStr}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Zero-cost SMS / Email reminder link generators for the business owner.
 */
export function buildSmsReminderHref(appointment: Appointment, studioName: string): string {
  const body = `Hi ${appointment.clientName}! Friendly reminder of your ${appointment.serviceName} appointment at ${studioName} on ${formatShortDate(appointment.dateStr)} at ${formatTime12h(appointment.startTime)}. See you soon!`;
  const phone = (appointment.clientPhone || '').replace(/[^\d+]/g, '');
  return `sms:${phone}?body=${encodeURIComponent(body)}`;
}

export function buildEmailReminderHref(appointment: Appointment, studioName: string): string {
  const subject = `Appointment Reminder: ${appointment.serviceName} at ${studioName}`;
  const body = `Hi ${appointment.clientName},\n\nThis is a reminder for your upcoming appointment:\n\nService: ${appointment.serviceName}\nProvider: ${appointment.providerName}\nDate: ${formatDisplayDate(appointment.dateStr)}\nTime: ${formatTime12h(appointment.startTime)}\nPrice: ${formatCurrency(appointment.finalPriceCents)}\n\nWe look forward to seeing you!\n${studioName}`;
  return `mailto:${encodeURIComponent(appointment.clientEmail || '')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildWaitlistSmsHref(params: {
  clientName: string;
  clientPhone: string;
  serviceName: string;
  dateStr: string;
  studioName: string;
}): string {
  const phone = (params.clientPhone || '').replace(/[^\d+]/g, '');
  const body = `Hi ${params.clientName}! Good news — an opening just appeared at ${params.studioName} on ${formatShortDate(params.dateStr)} for ${params.serviceName}. Reply or open VelaBook to grab it!`;
  return `sms:${phone}?body=${encodeURIComponent(body)}`;
}

export function buildVenmoPayUrl(handle: string, amountCents: number, note: string): string {
  const clean = handle.trim().replace(/^@/, '');
  const amt = (Math.max(0, amountCents) / 100).toFixed(2);
  return `https://venmo.com/${encodeURIComponent(clean)}?txn=pay&amount=${amt}&note=${encodeURIComponent(note)}`;
}

export function buildCashAppPayUrl(cashtag: string, amountCents: number): string {
  const clean = cashtag.trim().replace(/^\$/, '');
  const amt = (Math.max(0, amountCents) / 100).toFixed(2);
  return `https://cash.app/$${encodeURIComponent(clean)}/${amt}`;
}

function escapeCsvCell(value: string | number): string {
  const s = String(value ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function generateGiftCardCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const seg = (len: number) =>
    Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `VELA-${seg(4)}-${seg(4)}`;
}

export function downloadRevenueCsv(
  rows: {
    date: string;
    type: string;
    client: string;
    description: string;
    stylist: string;
    paymentMethod: string;
    subtotalCents: number;
    discountCents: number;
    giftCardAppliedCents?: number;
    packageRedeemedTitle?: string;
    tipCents: number;
    totalCents: number;
    status: string;
  }[],
  filename = 'velabook-revenue-report.csv'
): void {
  const header = [
    'Date',
    'Type',
    'Client',
    'Service / Items',
    'Stylist',
    'Payment Method',
    'Subtotal',
    'Discount',
    'Gift Card Applied',
    'Package Used',
    'Tip',
    'Total Collected',
    'Status',
  ];
  const lines = [
    header.join(','),
    ...rows.map((r) =>
      [
        r.date,
        r.type,
        r.client,
        r.description,
        r.stylist,
        r.paymentMethod,
        (r.subtotalCents / 100).toFixed(2),
        (r.discountCents / 100).toFixed(2),
        ((r.giftCardAppliedCents || 0) / 100).toFixed(2),
        r.packageRedeemedTitle || '',
        (r.tipCents / 100).toFixed(2),
        (r.totalCents / 100).toFixed(2),
        r.status,
      ]
        .map(escapeCsvCell)
        .join(',')
    ),
  ];

  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadPayoutsCsv(
  rows: {
    stylist: string;
    visits: number;
    serviceCents: number;
    commissionRate: number;
    commissionPayoutCents: number;
    tipCents: number;
    totalPayoutCents: number;
    studioNetCents: number;
  }[],
  filename = 'velabook-stylist-payouts.csv'
): void {
  const header = [
    'Stylist',
    'Completed Visits',
    'Service Revenue',
    'Commission %',
    'Service Commission Payout',
    'Tips (100% Stylist)',
    'Total Stylist Payout',
    'Studio Net Retained',
  ];
  const lines = [
    header.join(','),
    ...rows.map((r) =>
      [
        r.stylist,
        r.visits,
        (r.serviceCents / 100).toFixed(2),
        `${r.commissionRate}%`,
        (r.commissionPayoutCents / 100).toFixed(2),
        (r.tipCents / 100).toFixed(2),
        (r.totalPayoutCents / 100).toFixed(2),
        (r.studioNetCents / 100).toFixed(2),
      ]
        .map(escapeCsvCell)
        .join(',')
    ),
  ];

  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

