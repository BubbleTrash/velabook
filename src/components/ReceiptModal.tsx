import React, { useEffect } from 'react';
import { Check, Printer, Receipt, X } from 'lucide-react';
import {
  Appointment,
  BusinessConfig,
  PAYMENT_METHOD_LABELS,
  ProductOrder,
} from '../types/studio';
import {
  formatCurrency,
  formatDisplayDate,
  formatDuration,
  formatTime12h,
} from '../utils/scheduling';
import { PaymentQrPanel } from './PaymentQrPanel';

interface ReceiptModalProps {
  appointment?: Appointment | null;
  order?: ProductOrder | null;
  businessConfig: BusinessConfig;
  onClose: () => void;
  onToast?: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  appointment,
  order,
  businessConfig,
  onClose,
  onToast,
}) => {
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  if (!appointment && !order) return null;

  const isAppointment = Boolean(appointment);
  const receiptId = (appointment?.id || order?.id || '').slice(-8).toUpperCase();
  const tipCents = appointment?.tipCents || 0;
  const giftCardAppliedCents = appointment?.giftCardAppliedCents || 0;
  const packageUsed = Boolean(appointment?.packageRedeemedTitle);
  const serviceCashDueCents = appointment
    ? Math.max(0, (packageUsed ? 0 : appointment.finalPriceCents) - giftCardAppliedCents)
    : 0;
  const totalDueCents = appointment
    ? serviceCashDueCents + tipCents
    : order?.totalCents || 0;

  const paymentNote = appointment
    ? `${businessConfig.name} — ${appointment.serviceName} (${appointment.dateStr})`
    : `${businessConfig.name} — Retail Order #${receiptId}`;

  const copyReceiptText = async () => {
    const lines: string[] = [
      `${businessConfig.name} — Digital Receipt`,
      `Receipt #${receiptId}`,
      businessConfig.address ? `${businessConfig.address}, ${businessConfig.city}, ${businessConfig.state}` : '',
      '----------------------------------------',
    ];
    if (appointment) {
      lines.push(`Client: ${appointment.clientName}`);
      lines.push(`Service: ${appointment.serviceName}`);
      lines.push(`Stylist: ${appointment.providerName}`);
      lines.push(
        `Date: ${formatDisplayDate(appointment.dateStr)} at ${formatTime12h(appointment.startTime)}`
      );
      lines.push(`Subtotal: ${formatCurrency(appointment.priceCents)}`);
      if (appointment.discountCents > 0) {
        lines.push(`Discount: -${formatCurrency(appointment.discountCents)}`);
      }
      if (appointment.packageRedeemedTitle) {
        lines.push(`Prepaid Package Used: ${appointment.packageRedeemedTitle} (1 session)`);
      }
      if (giftCardAppliedCents > 0) {
        lines.push(
          `Gift Certificate (${appointment.giftCardCode || 'Applied'}): -${formatCurrency(giftCardAppliedCents)}`
        );
      }
      if (tipCents > 0) {
        lines.push(`Tip: ${formatCurrency(tipCents)}`);
      }
      lines.push(`Net Balance Due: ${formatCurrency(totalDueCents)}`);
      if (appointment.paymentMethod) {
        lines.push(`Payment: ${PAYMENT_METHOD_LABELS[appointment.paymentMethod]}`);
      }
      lines.push(`Status: ${appointment.status.toUpperCase()}`);
    } else if (order) {
      lines.push(`Client: ${order.clientName}`);
      lines.push(
        `Fulfillment: ${order.fulfillmentMethod === 'salon_pickup' ? 'Studio Pickup' : 'Local Delivery'}`
      );
      for (const item of order.items) {
        lines.push(`${item.qty}x ${item.name} — ${formatCurrency(item.priceCents * item.qty)}`);
      }
      lines.push(`Total: ${formatCurrency(order.totalCents)}`);
      lines.push(`Status: ${order.status.toUpperCase()}`);
    }
    lines.push('----------------------------------------');
    lines.push('Thank you for supporting our studio!');

    try {
      await navigator.clipboard.writeText(lines.filter(Boolean).join('\n'));
      onToast?.('Receipt copied to clipboard.', 'success');
    } catch {
      onToast?.('Could not copy receipt text.', 'error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-stone-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FAF9F7] border border-stone-200 text-[#D93848]">
              <Receipt className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-stone-900">Digital Receipt</h3>
              <p className="text-xs text-stone-500 tabular-nums">Ref #{receiptId}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200 text-stone-500 hover:bg-stone-50 hover:text-stone-900"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 px-5 py-5">
          {/* Studio Identity */}
          <div className="rounded-xl border border-stone-200 bg-[#FAF9F7] p-4">
            <p className="text-sm font-bold text-stone-900">{businessConfig.name}</p>
            {businessConfig.address && (
              <p className="mt-0.5 text-xs text-stone-600">
                {businessConfig.address}, {businessConfig.city}, {businessConfig.state}
              </p>
            )}
            {businessConfig.phone && (
              <p className="mt-0.5 text-xs text-stone-500">{businessConfig.phone}</p>
            )}
          </div>

          {/* Appointment Details */}
          {isAppointment && appointment && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-stone-500">Client</span>
                  <p className="font-semibold text-stone-900">{appointment.clientName}</p>
                </div>
                <div>
                  <span className="text-stone-500">Provider</span>
                  <p className="font-semibold text-stone-900">{appointment.providerName}</p>
                </div>
                <div>
                  <span className="text-stone-500">Date &amp; Time</span>
                  <p className="font-semibold text-stone-900">
                    {formatDisplayDate(appointment.dateStr)} · {formatTime12h(appointment.startTime)}
                  </p>
                </div>
                <div>
                  <span className="text-stone-500">Status</span>
                  <p className="font-semibold capitalize text-stone-900">{appointment.status}</p>
                </div>
              </div>

              <div className="border-t border-dashed border-stone-200 pt-3 space-y-2 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-stone-900">{appointment.serviceName}</p>
                    <p className="text-xs text-stone-500">
                      {formatDuration(appointment.durationMinutes)}
                    </p>
                  </div>
                  <span className="font-medium text-stone-900 tabular-nums">
                    {formatCurrency(appointment.priceCents)}
                  </span>
                </div>

                {appointment.discountCents > 0 && (
                  <div className="flex items-center justify-between text-xs text-[#15803D]">
                    <span>
                      Discounts
                      {appointment.promoCode ? ` (${appointment.promoCode})` : ''}
                      {(appointment.pointsRedeemed || 0) > 0
                        ? ` · ${appointment.pointsRedeemed} pts`
                        : ''}
                    </span>
                    <span className="font-semibold tabular-nums">
                      -{formatCurrency(appointment.discountCents)}
                    </span>
                  </div>
                )}

                {appointment.packageRedeemedTitle && (
                  <div className="flex items-center justify-between text-xs text-[#15803D]">
                    <span>Package: {appointment.packageRedeemedTitle}</span>
                    <span className="font-semibold tabular-nums">
                      -{formatCurrency(appointment.finalPriceCents)}
                    </span>
                  </div>
                )}

                {giftCardAppliedCents > 0 && (
                  <div className="flex items-center justify-between text-xs text-[#15803D]">
                    <span>
                      Gift Certificate
                      {appointment.giftCardCode ? ` (${appointment.giftCardCode})` : ''}
                    </span>
                    <span className="font-semibold tabular-nums">
                      -{formatCurrency(giftCardAppliedCents)}
                    </span>
                  </div>
                )}

                {tipCents > 0 && (
                  <div className="flex items-center justify-between text-xs text-stone-600">
                    <span>Gratuity / Tip</span>
                    <span className="font-medium tabular-nums">{formatCurrency(tipCents)}</span>
                  </div>
                )}

                <div className="flex items-center justify-between border-t border-stone-200 pt-2.5 text-base font-bold text-stone-900">
                  <span>{packageUsed || giftCardAppliedCents > 0 ? 'Balance Due' : 'Total'}</span>
                  <span className="text-[#15803D] tabular-nums">
                    {formatCurrency(totalDueCents)}
                  </span>
                </div>

                {appointment.paymentMethod && (
                  <div className="flex items-center justify-between text-xs text-stone-500">
                    <span>Payment Method</span>
                    <span className="font-semibold text-stone-800">
                      {PAYMENT_METHOD_LABELS[appointment.paymentMethod]}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Product Order Details */}
          {!isAppointment && order && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-stone-500">Client</span>
                  <p className="font-semibold text-stone-900">{order.clientName}</p>
                </div>
                <div>
                  <span className="text-stone-500">Fulfillment</span>
                  <p className="font-semibold text-stone-900">
                    {order.fulfillmentMethod === 'salon_pickup'
                      ? 'Studio Pickup'
                      : 'Local Delivery'}
                  </p>
                </div>
              </div>

              <div className="border-t border-dashed border-stone-200 pt-3 space-y-2 text-sm">
                {order.items.map((item, idx) => (
                  <div key={`${item.productId}_${idx}`} className="flex items-center justify-between gap-2">
                    <span className="text-stone-800">
                      <span className="font-semibold tabular-nums">{item.qty}×</span> {item.name}
                    </span>
                    <span className="font-medium text-stone-900 tabular-nums">
                      {formatCurrency(item.priceCents * item.qty)}
                    </span>
                  </div>
                ))}

                <div className="flex items-center justify-between border-t border-stone-200 pt-2.5 text-base font-bold text-stone-900">
                  <span>Total</span>
                  <span className="text-[#15803D] tabular-nums">
                    {formatCurrency(order.totalCents)}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Zero-Fee Direct Pay Links + Scannable Offline QR */}
          <PaymentQrPanel
            businessConfig={businessConfig}
            amountCents={totalDueCents}
            note={paymentNote}
            compact
            defaultOpen
            onToast={onToast}
          />

          {/* Footer Actions */}
          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              onClick={copyReceiptText}
              className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-800 hover:bg-stone-50"
            >
              <Check className="h-4 w-4 text-[#15803D]" />
              Copy Receipt
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#D93848] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#b82c3a]"
            >
              <Printer className="h-4 w-4" />
              Print / PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
