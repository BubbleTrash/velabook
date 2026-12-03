import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Download,
  Eye,
  EyeOff,
  MessageSquareReply,
  Percent,
  Star,
  Trash2,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { PAYMENT_METHOD_LABELS, PaymentMethod, StudioReview } from '../types/studio';
import { deleteReview, moderateReview, saveCommissionConfig } from '../services/studioData';
import {
  addDays,
  downloadPayoutsCsv,
  downloadRevenueCsv,
  formatCurrency,
  getStudioProviders,
  toDateStr,
} from '../utils/scheduling';

type ReportRange = 'today' | '7d' | 'month' | 'year' | 'all';

export const AdminReportsAndReviews: React.FC = () => {
  const {
    appointments,
    orders,
    reviews,
    services,
    businessConfig,
    commissionConfig,
    showToast,
  } = useStudio();
  const [range, setRange] = useState<ReportRange>('month');

  // Commission rate editor state (private admin-only config)
  const [showRatesEditor, setShowRatesEditor] = useState(false);
  const [defaultRateDraft, setDefaultRateDraft] = useState<number>(commissionConfig.defaultRate);
  const [ratesDraft, setRatesDraft] = useState<Record<string, number>>(commissionConfig.rates);
  const [savingRates, setSavingRates] = useState(false);

  // Review moderation state
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [editingReplyId, setEditingReplyId] = useState<string | null>(null);
  const [savingReviewId, setSavingReviewId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const todayStr = toDateStr(new Date());

  useEffect(() => {
    setDefaultRateDraft(commissionConfig.defaultRate);
    setRatesDraft(commissionConfig.rates || {});
  }, [commissionConfig]);

  const dateBounds = useMemo(() => {
    const now = new Date();
    if (range === 'today') {
      return { start: todayStr, end: todayStr, label: 'Today' };
    }
    if (range === '7d') {
      return { start: addDays(todayStr, -6), end: todayStr, label: 'Last 7 Days' };
    }
    if (range === 'month') {
      const firstOfMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      return { start: firstOfMonth, end: todayStr, label: 'This Month' };
    }
    if (range === 'year') {
      return { start: `${now.getFullYear()}-01-01`, end: todayStr, label: 'This Year' };
    }
    return { start: '1900-01-01', end: '2999-12-31', label: 'All Time' };
  }, [range, todayStr]);

  const completedApts = useMemo(() => {
    return appointments.filter(
      (a) =>
        a.status === 'completed' &&
        a.dateStr >= dateBounds.start &&
        a.dateStr <= dateBounds.end
    );
  }, [appointments, dateBounds]);

  const completedOrders = useMemo(() => {
    return orders.filter((o) => {
      if (o.status !== 'completed') return false;
      const dStr = o.createdAt ? toDateStr(o.createdAt.toDate()) : todayStr;
      return dStr >= dateBounds.start && dStr <= dateBounds.end;
    });
  }, [orders, dateBounds, todayStr]);

  const totals = useMemo(() => {
    const serviceRevenueCents = completedApts.reduce((s, a) => s + a.finalPriceCents, 0);
    const tipsCents = completedApts.reduce((s, a) => s + (a.tipCents || 0), 0);
    const retailRevenueCents = completedOrders.reduce((s, o) => s + o.totalCents, 0);
    return {
      serviceRevenueCents,
      tipsCents,
      retailRevenueCents,
      combinedCents: serviceRevenueCents + tipsCents + retailRevenueCents,
    };
  }, [completedApts, completedOrders]);

  const byPaymentMethod = useMemo(() => {
    const map = new Map<PaymentMethod, { count: number; totalCents: number }>();
    for (const apt of completedApts) {
      const m: PaymentMethod = apt.paymentMethod || 'unpaid';
      const cur = map.get(m) || { count: 0, totalCents: 0 };
      cur.count += 1;
      cur.totalCents += apt.finalPriceCents + (apt.tipCents || 0);
      map.set(m, cur);
    }
    return Array.from(map.entries()).sort((a, b) => b[1].totalCents - a[1].totalCents);
  }, [completedApts]);

  const knownStylists = useMemo(() => {
    const set = new Set<string>(getStudioProviders(businessConfig, services));
    for (const apt of completedApts) {
      if (apt.providerName && apt.providerName.trim()) {
        set.add(apt.providerName.trim());
      }
    }
    return Array.from(set);
  }, [businessConfig, services, completedApts]);

  const stylistPayouts = useMemo(() => {
    const map = new Map<
      string,
      { visits: number; serviceCents: number; tipCents: number }
    >();
    for (const apt of completedApts) {
      const key = apt.providerName || businessConfig.ownerName || 'Studio';
      const cur = map.get(key) || { visits: 0, serviceCents: 0, tipCents: 0 };
      cur.visits += 1;
      cur.serviceCents += apt.finalPriceCents;
      cur.tipCents += apt.tipCents || 0;
      map.set(key, cur);
    }
    return Array.from(map.entries())
      .map(([stylist, stats]) => {
        const rawRate = commissionConfig.rates?.[stylist];
        const commissionRate =
          typeof rawRate === 'number' && !Number.isNaN(rawRate)
            ? rawRate
            : commissionConfig.defaultRate;
        const commissionPayoutCents = Math.round((stats.serviceCents * commissionRate) / 100);
        const totalPayoutCents = commissionPayoutCents + stats.tipCents;
        const studioNetCents = stats.serviceCents - commissionPayoutCents;
        return {
          stylist,
          visits: stats.visits,
          serviceCents: stats.serviceCents,
          commissionRate,
          commissionPayoutCents,
          tipCents: stats.tipCents,
          totalPayoutCents,
          studioNetCents,
        };
      })
      .sort((a, b) => b.totalPayoutCents - a.totalPayoutCents);
  }, [completedApts, businessConfig.ownerName, commissionConfig]);

  const payoutTotals = useMemo(() => {
    return stylistPayouts.reduce(
      (acc, r) => ({
        visits: acc.visits + r.visits,
        serviceCents: acc.serviceCents + r.serviceCents,
        commissionPayoutCents: acc.commissionPayoutCents + r.commissionPayoutCents,
        tipCents: acc.tipCents + r.tipCents,
        totalPayoutCents: acc.totalPayoutCents + r.totalPayoutCents,
        studioNetCents: acc.studioNetCents + r.studioNetCents,
      }),
      {
        visits: 0,
        serviceCents: 0,
        commissionPayoutCents: 0,
        tipCents: 0,
        totalPayoutCents: 0,
        studioNetCents: 0,
      }
    );
  }, [stylistPayouts]);

  const handleSaveRates = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRates(true);
    try {
      await saveCommissionConfig({
        defaultRate: defaultRateDraft,
        rates: ratesDraft,
      });
      setShowRatesEditor(false);
      showToast('Stylist commission rates saved!', 'success');
    } catch {
      showToast('Could not save commission rates.', 'error');
    } finally {
      setSavingRates(false);
    }
  };

  const handleExportPayoutsCsv = () => {
    if (stylistPayouts.length === 0) {
      showToast('No completed stylist visits in this date range to export.', 'info');
      return;
    }
    downloadPayoutsCsv(stylistPayouts, `velabook-stylist-payouts-${range}-${todayStr}.csv`);
    showToast(`Exported payouts for ${stylistPayouts.length} stylist(s).`, 'success');
  };

  const handleExportCsv = () => {
    const rows = [
      ...completedApts.map((a) => ({
        date: a.dateStr,
        type: a.bookingType === 'class' ? 'Class' : 'Service',
        client: a.clientName,
        description: a.serviceName,
        stylist: a.providerName,
        paymentMethod: PAYMENT_METHOD_LABELS[a.paymentMethod || 'unpaid'],
        subtotalCents: a.priceCents,
        discountCents: a.discountCents,
        giftCardAppliedCents: a.giftCardAppliedCents || 0,
        packageRedeemedTitle: a.packageRedeemedTitle || '',
        tipCents: a.tipCents || 0,
        totalCents: a.finalPriceCents + (a.tipCents || 0),
        status: a.status,
      })),
      ...completedOrders.map((o) => ({
        date: o.createdAt ? toDateStr(o.createdAt.toDate()) : todayStr,
        type: 'Retail Order',
        client: o.clientName,
        description: o.items.map((i) => `${i.qty}x ${i.name}`).join('; '),
        stylist: businessConfig.ownerName,
        paymentMethod: 'Studio Retail',
        subtotalCents: o.totalCents,
        discountCents: 0,
        giftCardAppliedCents: 0,
        packageRedeemedTitle: '',
        tipCents: 0,
        totalCents: o.totalCents,
        status: o.status,
      })),
    ].sort((a, b) => a.date.localeCompare(b.date));

    if (rows.length === 0) {
      showToast('No completed transactions in this date range to export.', 'info');
      return;
    }

    downloadRevenueCsv(rows, `velabook-revenue-${range}-${todayStr}.csv`);
    showToast(`Exported ${rows.length} completed records to CSV.`, 'success');
  };

  const handleToggleVisibility = async (rev: StudioReview) => {
    setSavingReviewId(rev.id);
    try {
      await moderateReview(rev.id, { visible: !rev.visible });
      showToast(rev.visible ? 'Review hidden from public page.' : 'Review published.', 'info');
    } catch {
      showToast('Could not update review visibility.', 'error');
    } finally {
      setSavingReviewId(null);
    }
  };

  const handleSaveReply = async (rev: StudioReview) => {
    setSavingReviewId(rev.id);
    try {
      const text = replyDrafts[rev.id] ?? rev.ownerReply ?? '';
      await moderateReview(rev.id, { visible: rev.visible, ownerReply: text });
      setEditingReplyId(null);
      showToast(text.trim() ? 'Studio reply published.' : 'Studio reply cleared.', 'success');
    } catch {
      showToast('Could not save reply.', 'error');
    } finally {
      setSavingReviewId(null);
    }
  };

  const handleDeleteReview = async (id: string) => {
    setSavingReviewId(id);
    try {
      await deleteReview(id);
      setConfirmDeleteId(null);
      showToast('Review deleted.', 'info');
    } catch {
      showToast('Could not delete review.', 'error');
    } finally {
      setSavingReviewId(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Revenue & Tax Export Section */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-stone-900 inline-flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-[#D93848]" />
              Revenue &amp; Tax Register
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Completed services, tips, and retail sales for {dateBounds.label.toLowerCase()}.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 inline-flex items-center justify-center gap-2 self-start sm:self-auto"
          >
            <Download className="w-4 h-4" />
            Export CSV for Taxes
          </button>
        </div>

        {/* Date Range Switcher */}
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['today', 'Today'],
              ['7d', 'Last 7 Days'],
              ['month', 'This Month'],
              ['year', 'This Year'],
              ['all', 'All Time'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setRange(key)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold transition-colors ${
                range === key
                  ? 'bg-[#D93848] text-white'
                  : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* 4-Column Financial Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white border border-stone-200 rounded-2xl p-4">
            <p className="text-xs text-stone-500">Service Revenue</p>
            <p className="mt-1.5 font-mono text-xl font-bold text-stone-900 tabular-nums">
              {formatCurrency(totals.serviceRevenueCents)}
            </p>
            <p className="text-[11px] text-stone-500 mt-0.5 tabular-nums">
              {completedApts.length} completed visit{completedApts.length === 1 ? '' : 's'}
            </p>
          </div>
          <div className="bg-white border border-stone-200 rounded-2xl p-4">
            <p className="text-xs text-stone-500">Tips Collected</p>
            <p className="mt-1.5 font-mono text-xl font-bold text-stone-900 tabular-nums">
              {formatCurrency(totals.tipsCents)}
            </p>
            <p className="text-[11px] text-stone-500 mt-0.5">Logged at checkout</p>
          </div>
          <div className="bg-white border border-stone-200 rounded-2xl p-4">
            <p className="text-xs text-stone-500">Retail Products</p>
            <p className="mt-1.5 font-mono text-xl font-bold text-stone-900 tabular-nums">
              {formatCurrency(totals.retailRevenueCents)}
            </p>
            <p className="text-[11px] text-stone-500 mt-0.5 tabular-nums">
              {completedOrders.length} completed order{completedOrders.length === 1 ? '' : 's'}
            </p>
          </div>
          <div className="bg-white border border-stone-200 rounded-2xl p-4">
            <p className="text-xs text-stone-500">Total Collected</p>
            <p className="mt-1.5 font-mono text-xl font-bold text-[#15803D] tabular-nums">
              {formatCurrency(totals.combinedCents)}
            </p>
            <p className="text-[11px] text-stone-500 mt-0.5">$0 platform commission</p>
          </div>
        </div>

        {/* Payment Methods Breakdown */}
        <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-stone-900">By Payment Method</h3>
          {byPaymentMethod.length === 0 && completedOrders.length === 0 ? (
            <p className="text-xs text-stone-500 py-3">
              Complete appointments in Schedule to see payment breakdowns here.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 divide-y sm:divide-y-0 divide-stone-100">
              {byPaymentMethod.map(([method, stats]) => (
                <div
                  key={method}
                  className="py-2.5 flex items-center justify-between text-xs border-b border-stone-100"
                >
                  <div>
                    <span className="font-semibold text-stone-900">
                      {PAYMENT_METHOD_LABELS[method]}
                    </span>
                    <span className="text-stone-500 ml-2 tabular-nums">
                      {stats.count} {stats.count === 1 ? 'visit' : 'visits'}
                    </span>
                  </div>
                  <span className="font-mono font-semibold text-stone-900 tabular-nums">
                    {formatCurrency(stats.totalCents)}
                  </span>
                </div>
              ))}
              {completedOrders.length > 0 && (
                <div className="py-2.5 flex items-center justify-between text-xs border-b border-stone-100">
                  <div>
                    <span className="font-semibold text-stone-900">Retail Shop Orders</span>
                    <span className="text-stone-500 ml-2 tabular-nums">
                      {completedOrders.length} {completedOrders.length === 1 ? 'order' : 'orders'}
                    </span>
                  </div>
                  <span className="font-mono font-semibold text-stone-900 tabular-nums">
                    {formatCurrency(totals.retailRevenueCents)}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Stylist Commission & Payout Report */}
        <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-stone-900">
                Stylist Commission &amp; Payouts
              </h3>
              <p className="text-xs text-stone-500 mt-0.5">
                Service commission split plus 100% of tips paid directly to each stylist (private to Studio Pro).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowRatesEditor((prev) => !prev)}
                className="min-h-[38px] px-3 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-stone-800 hover:bg-stone-50 inline-flex items-center gap-1.5"
              >
                <Percent className="w-3.5 h-3.5 text-[#D93848]" />
                {showRatesEditor ? 'Close Rates' : 'Edit Commission %'}
              </button>
              <button
                type="button"
                onClick={handleExportPayoutsCsv}
                className="min-h-[38px] px-3 rounded-xl bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                Export Payouts CSV
              </button>
            </div>
          </div>

          {showRatesEditor && (
            <form
              onSubmit={(e) => void handleSaveRates(e)}
              className="rounded-xl border border-stone-200 bg-[#FAF9F7] p-4 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                    Default Stylist Rate (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={defaultRateDraft}
                    onChange={(e) => setDefaultRateDraft(Number(e.target.value))}
                    className="w-full min-h-[38px] px-3 rounded-lg border border-stone-200 bg-white text-xs font-mono"
                  />
                </div>
                {knownStylists.map((stylist) => (
                  <div key={stylist}>
                    <label className="block text-[11px] font-semibold text-stone-700 mb-1 truncate">
                      {stylist} (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      placeholder={String(defaultRateDraft)}
                      value={ratesDraft[stylist] ?? defaultRateDraft}
                      onChange={(e) =>
                        setRatesDraft((prev) => ({
                          ...prev,
                          [stylist]: Math.max(0, Math.min(100, Number(e.target.value))),
                        }))
                      }
                      className="w-full min-h-[38px] px-3 rounded-lg border border-stone-200 bg-white text-xs font-mono"
                    />
                  </div>
                ))}
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowRatesEditor(false)}
                  className="min-h-[36px] px-3 rounded-lg border border-stone-200 bg-white text-xs text-stone-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingRates}
                  className="min-h-[36px] px-4 rounded-lg bg-[#D93848] text-white text-xs font-semibold hover:bg-[#BE2B3B] disabled:opacity-50"
                >
                  {savingRates ? 'Saving...' : 'Save Commission Rates'}
                </button>
              </div>
            </form>
          )}

          {stylistPayouts.length === 0 ? (
            <p className="text-xs text-stone-500 py-3">
              No completed appointments for this period yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-stone-200 text-stone-500">
                    <th className="py-2 pr-3 font-semibold">Stylist</th>
                    <th className="py-2 px-2 font-semibold text-right">Visits</th>
                    <th className="py-2 px-2 font-semibold text-right">Services</th>
                    <th className="py-2 px-2 font-semibold text-right">Split %</th>
                    <th className="py-2 px-2 font-semibold text-right">Commission</th>
                    <th className="py-2 px-2 font-semibold text-right">Tips (100%)</th>
                    <th className="py-2 px-2 font-semibold text-right">Total Payout</th>
                    <th className="py-2 pl-2 font-semibold text-right">Studio Net</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {stylistPayouts.map((row) => (
                    <tr key={row.stylist}>
                      <td className="py-2.5 pr-3 font-semibold text-stone-900 whitespace-nowrap">
                        {row.stylist}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-stone-600">
                        {row.visits}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-stone-800">
                        {formatCurrency(row.serviceCents)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-stone-600">
                        {row.commissionRate}%
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-stone-800">
                        {formatCurrency(row.commissionPayoutCents)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-stone-800">
                        {formatCurrency(row.tipCents)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono font-bold tabular-nums text-[#15803D]">
                        {formatCurrency(row.totalPayoutCents)}
                      </td>
                      <td className="py-2.5 pl-2 text-right font-mono font-semibold tabular-nums text-stone-900">
                        {formatCurrency(row.studioNetCents)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-stone-200 bg-[#FAF9F7] font-bold text-stone-900">
                    <td className="py-2.5 pr-3">Totals</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                      {payoutTotals.visits}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                      {formatCurrency(payoutTotals.serviceCents)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono text-stone-400">—</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                      {formatCurrency(payoutTotals.commissionPayoutCents)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                      {formatCurrency(payoutTotals.tipCents)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#15803D]">
                      {formatCurrency(payoutTotals.totalPayoutCents)}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-mono tabular-nums">
                      {formatCurrency(payoutTotals.studioNetCents)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Review Moderation & Owner Replies */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-bold text-stone-900">Client Reviews &amp; Replies</h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Thank clients publicly, hide off-topic posts, or remove spam reviews.
          </p>
        </div>

        {reviews.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-2xl p-6 text-center text-sm text-stone-500">
            No client reviews submitted yet.
          </div>
        ) : (
          <div className="space-y-3">
            {reviews.map((rev) => {
              const isEditing = editingReplyId === rev.id;
              const draft = replyDrafts[rev.id] ?? rev.ownerReply ?? '';
              return (
                <article
                  key={rev.id}
                  className={`bg-white border rounded-2xl p-5 space-y-3 ${
                    rev.visible ? 'border-stone-200' : 'border-amber-200 bg-amber-50/30'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-0.5">
                          {Array.from({ length: 5 }).map((_, i) => (
                            <Star
                              key={i}
                              className={`w-3.5 h-3.5 ${
                                i < rev.rating ? 'fill-amber-400 text-amber-400' : 'text-stone-200'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="text-xs font-semibold text-stone-900">
                          {rev.clientName}
                        </span>
                        <span className="text-xs text-stone-500">· {rev.serviceName}</span>
                        {!rev.visible && (
                          <span className="text-xs font-semibold text-amber-700">
                            · Hidden from storefront
                          </span>
                        )}
                      </div>
                      <p className="mt-2 text-sm text-stone-700">{rev.comment}</p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={savingReviewId === rev.id}
                        onClick={() => {
                          setEditingReplyId(isEditing ? null : rev.id);
                          setReplyDrafts((prev) => ({
                            ...prev,
                            [rev.id]: prev[rev.id] ?? rev.ownerReply ?? '',
                          }));
                        }}
                        className="min-h-[38px] px-3 rounded-lg border border-stone-200 bg-white text-xs font-medium text-stone-700 hover:bg-stone-50 inline-flex items-center gap-1.5"
                      >
                        <MessageSquareReply className="w-3.5 h-3.5" />
                        {rev.ownerReply ? 'Edit Reply' : 'Reply'}
                      </button>
                      <button
                        type="button"
                        disabled={savingReviewId === rev.id}
                        onClick={() => void handleToggleVisibility(rev)}
                        className="min-h-[38px] px-3 rounded-lg border border-stone-200 bg-white text-xs font-medium text-stone-700 hover:bg-stone-50 inline-flex items-center gap-1.5"
                      >
                        {rev.visible ? (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            Hide
                          </>
                        ) : (
                          <>
                            <Eye className="w-3.5 h-3.5" />
                            Show
                          </>
                        )}
                      </button>
                      {confirmDeleteId === rev.id ? (
                        <button
                          type="button"
                          disabled={savingReviewId === rev.id}
                          onClick={() => void handleDeleteReview(rev.id)}
                          className="min-h-[38px] px-3 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700"
                        >
                          Confirm Delete
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(rev.id)}
                          aria-label="Delete review"
                          className="min-h-[38px] w-[38px] flex items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-500 hover:text-red-600 hover:border-red-200"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {rev.ownerReply && !isEditing && (
                    <div className="rounded-xl border border-stone-200 bg-[#FAF9F7] p-3">
                      <p className="text-[11px] font-semibold text-stone-900">
                        Your Public Reply
                      </p>
                      <p className="text-xs text-stone-600 mt-0.5">{rev.ownerReply}</p>
                    </div>
                  )}

                  {isEditing && (
                    <div className="rounded-xl border border-stone-200 bg-[#FAF9F7] p-3 space-y-2.5">
                      <textarea
                        rows={2}
                        maxLength={500}
                        placeholder="Write a warm public reply from your studio..."
                        value={draft}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({ ...prev, [rev.id]: e.target.value }))
                        }
                        className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs text-stone-900"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingReplyId(null)}
                          className="min-h-[36px] px-3 rounded-lg border border-stone-200 bg-white text-xs text-stone-600"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={savingReviewId === rev.id}
                          onClick={() => void handleSaveReply(rev)}
                          className="min-h-[36px] px-4 rounded-lg bg-[#D93848] text-white text-xs font-semibold hover:bg-[#BE2B3B] disabled:opacity-50"
                        >
                          {savingReviewId === rev.id ? 'Saving...' : 'Save Reply'}
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
