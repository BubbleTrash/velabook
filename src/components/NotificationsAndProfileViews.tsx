import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Bell,
  BellRing,
  Briefcase,
  CheckCheck,
  ClipboardCheck,
  Copy,
  Gift,
  Layers,
  LogOut,
  Package,
  QrCode,
  Receipt,
  Share2,
  User as UserIcon,
  XCircle,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { ProductOrder } from '../types/studio';
import {
  cancelPendingClientPackage,
  cancelPendingGiftCard,
  cancelProductOrder,
  deleteWaitlistEntry,
  markAllNotificationsRead,
  markNotificationRead,
  updateClientProfile,
} from '../services/studioData';
import { formatCurrency, formatShortDate, toDateStr } from '../utils/scheduling';
import { PWAInstallButton } from './PWAControls';
import { PaymentQrPanel } from './PaymentQrPanel';
import { ReceiptModal } from './ReceiptModal';

export const NotificationsView: React.FC = () => {
  const { user, isAdmin, notifications, signInWithGoogle, showToast } = useStudio();
  const [notifPerm, setNotifPerm] = useState<string>(
    typeof window !== 'undefined' && 'Notification' in window
      ? window.Notification.permission
      : 'unsupported'
  );

  const visibleNotifs = useMemo(() => {
    if (!user) return [];
    return notifications.filter(
      (n) => n.recipientId === user.uid || (isAdmin && n.recipientId === 'admin')
    );
  }, [notifications, user, isAdmin]);

  const unreadIds = useMemo(
    () => visibleNotifs.filter((n) => !n.read).map((n) => n.id),
    [visibleNotifs]
  );

  const enableBrowserReminders = async () => {
    if (!('Notification' in window)) {
      showToast('Browser notifications are not supported on this device.', 'info');
      return;
    }
    const result = await window.Notification.requestPermission();
    setNotifPerm(result);
    if (result === 'granted') {
      new window.Notification('VelaBook Reminders Enabled', {
        body: 'You will receive appointment reminders and booking updates here.',
        icon: '/pwa-192x192.png',
      });
      showToast('Push reminders enabled!', 'success');
    }
  };

  if (!user) {
    return (
      <div className="max-w-lg mx-auto my-8 bg-white border border-stone-200 rounded-2xl p-8 text-center">
        <Bell className="w-10 h-10 text-[#D93848] mx-auto" strokeWidth={1.6} />
        <h1 className="mt-4 text-xl font-bold text-stone-900">Appointment Notifications</h1>
        <p className="mt-2 text-sm text-stone-600">
          Sign in to receive booking confirmations, reschedule notices, and upcoming visit reminders.
        </p>
        <button
          type="button"
          onClick={() => void signInWithGoogle()}
          className="mt-6 min-h-[48px] px-6 py-3 rounded-xl bg-[#D93848] text-white text-sm font-semibold hover:bg-[#BE2B3B]"
        >
          Sign in with Google
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">Notifications</h1>
          <p className="text-sm text-stone-600 mt-0.5">
            Confirmations, reminders, and product order updates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {notifPerm === 'default' && (
            <button
              type="button"
              onClick={() => void enableBrowserReminders()}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-stone-200 bg-white text-stone-800 text-xs font-medium hover:bg-stone-50"
            >
              Enable Device Alerts
            </button>
          )}
          {unreadIds.length > 0 && (
            <button
              type="button"
              onClick={() => void markAllNotificationsRead(unreadIds)}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-medium hover:bg-stone-800 inline-flex items-center gap-1.5"
            >
              <CheckCheck className="w-4 h-4" />
              Mark All Read ({unreadIds.length})
            </button>
          )}
        </div>
      </div>

      {visibleNotifs.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center">
          <p className="text-sm font-medium text-stone-800">You&apos;re all caught up</p>
          <p className="text-xs text-stone-500 mt-1">
            Appointment confirmations and reminders will appear here.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-stone-200 rounded-2xl divide-y divide-stone-100">
          {visibleNotifs.map((notif) => (
            <div
              key={notif.id}
              className={`p-5 flex items-start justify-between gap-4 transition-colors ${
                notif.read ? 'bg-white' : 'bg-[#FFF7F7]'
              }`}
            >
              <div className="min-w-0 flex-1">
                <p className="text-xs text-stone-500">
                  {notif.recipientId === 'admin' ? 'Studio Pro Alert · ' : ''}
                  {notif.type.replace('_', ' ')}
                  {notif.createdAt
                    ? ` · ${notif.createdAt.toDate().toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      })}`
                    : ''}
                </p>
                <h2 className="mt-0.5 text-sm font-bold text-stone-900">{notif.title}</h2>
                <p className="mt-1 text-sm text-stone-700 leading-relaxed">{notif.body}</p>
              </div>
              {!notif.read && (
                <button
                  type="button"
                  onClick={() => void markNotificationRead(notif.id)}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg border border-stone-200 bg-white text-xs font-medium text-stone-700 hover:bg-stone-50 shrink-0"
                >
                  Mark read
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

interface ProfileViewProps {
  onOpenAdmin: () => void;
  onOpenPrivacy: () => void;
  onOpenTerms: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  onOpenAdmin,
  onOpenPrivacy,
  onOpenTerms,
}) => {
  const {
    user,
    isAdmin,
    userProfile,
    orders,
    waitlist,
    clientPackages,
    giftCards,
    businessConfig,
    signInWithGoogle,
    signOutUser,
    showToast,
  } = useStudio();

  const [displayName, setDisplayName] = useState(userProfile?.displayName || user?.displayName || '');
  const [phone, setPhone] = useState(userProfile?.phone || '');
  const [hairHistory, setHairHistory] = useState(userProfile?.intakeForm?.hairHistory || '');
  const [allergies, setAllergies] = useState(userProfile?.intakeForm?.allergies || '');
  const [preferences, setPreferences] = useState(userProfile?.intakeForm?.preferences || '');
  const [consentAccepted, setConsentAccepted] = useState(
    Boolean(userProfile?.intakeForm?.consentAccepted)
  );
  const [saving, setSaving] = useState(false);
  const [savingIntake, setSavingIntake] = useState(false);
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<ProductOrder | null>(null);
  const [openQrId, setOpenQrId] = useState<string | null>(null);

  useEffect(() => {
    if (userProfile) {
      setDisplayName(userProfile.displayName);
      setPhone(userProfile.phone || '');
      setHairHistory(userProfile.intakeForm?.hairHistory || '');
      setAllergies(userProfile.intakeForm?.allergies || '');
      setPreferences(userProfile.intakeForm?.preferences || '');
      setConsentAccepted(Boolean(userProfile.intakeForm?.consentAccepted));
    }
  }, [userProfile]);

  const myOrders = useMemo(
    () => (user ? orders.filter((o) => o.clientId === user.uid) : []),
    [orders, user]
  );

  const myWaitlist = useMemo(
    () =>
      user
        ? waitlist.filter(
            (w) => w.clientId === user.uid && (w.status === 'waiting' || w.status === 'notified')
          )
        : [],
    [waitlist, user]
  );

  const myPackages = useMemo(
    () =>
      user
        ? clientPackages.filter((cp) => cp.clientId === user.uid && cp.status !== 'cancelled')
        : [],
    [clientPackages, user]
  );

  const myGiftCards = useMemo(() => {
    if (!user) return [];
    const email = (user.email || '').toLowerCase();
    return giftCards.filter(
      (gc) =>
        gc.status !== 'cancelled' &&
        (gc.purchaserUid === user.uid || (email && gc.recipientEmail.toLowerCase() === email))
    );
  }, [giftCards, user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      await updateClientProfile({ uid: user.uid, displayName, phone });
      showToast('Profile saved.', 'success');
    } catch {
      showToast('Could not update profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveIntake = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingIntake(true);
    try {
      await updateClientProfile({
        uid: user.uid,
        displayName: displayName || userProfile?.displayName || user.displayName || 'Valued Client',
        phone: phone || userProfile?.phone || '',
        intakeForm: {
          hairHistory,
          allergies,
          preferences,
          consentAccepted,
          signedAtStr: consentAccepted
            ? userProfile?.intakeForm?.signedAtStr || toDateStr(new Date())
            : '',
        },
      });
      showToast('Digital intake & consent form saved!', 'success');
    } catch {
      showToast('Could not save intake form.', 'error');
    } finally {
      setSavingIntake(false);
    }
  };

  const handleCancelOrder = async (ord: ProductOrder) => {
    setCancellingOrderId(ord.id);
    try {
      await cancelProductOrder(ord);
      showToast('Product order cancelled.', 'info');
    } catch {
      showToast('Could not cancel this order.', 'error');
    } finally {
      setCancellingOrderId(null);
    }
  };

  const handleCopyBookingLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      showToast('Studio booking link copied!', 'success');
    } catch {
      showToast(window.location.origin, 'info');
    }
  };

  const handleCopyUid = async () => {
    if (!user) return;
    try {
      await navigator.clipboard.writeText(user.uid);
      showToast('Account ID copied to clipboard.', 'info');
    } catch {
      showToast(`Account ID: ${user.uid}`, 'info');
    }
  };

  if (!user) {
    return (
      <div className="max-w-lg mx-auto my-8 bg-white border border-stone-200 rounded-2xl p-8 text-center space-y-5">
        <UserIcon className="w-10 h-10 text-[#D93848] mx-auto" strokeWidth={1.6} />
        <div>
          <h1 className="text-xl font-bold text-stone-900">Your Studio Account</h1>
          <p className="mt-2 text-sm text-stone-600">
            Sign in with Google to manage your bookings, earn loyalty points, or access Studio Pro if you own the business.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void signInWithGoogle()}
          className="w-full min-h-[48px] px-6 py-3 rounded-xl bg-[#D93848] text-white text-sm font-semibold hover:bg-[#BE2B3B]"
        >
          Sign in with Google
        </button>
        <PWAInstallButton variant="card" />
        <div className="pt-2 flex items-center justify-center gap-3 text-xs text-stone-500">
          <button type="button" onClick={onOpenPrivacy} className="hover:text-stone-900 underline">
            Privacy Policy
          </button>
          <span aria-hidden="true">·</span>
          <button type="button" onClick={onOpenTerms} className="hover:text-stone-900 underline">
            Terms of Service
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">Profile &amp; Rewards</h1>
          <p className="text-sm text-stone-600 mt-0.5">{user.email}</p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleCopyBookingLink()}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-stone-200 bg-white text-stone-800 text-xs font-medium hover:bg-stone-50 inline-flex items-center gap-1.5"
          >
            <Share2 className="w-3.5 h-3.5" />
            Share Studio Link
          </button>
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-stone-200 bg-white text-stone-700 text-xs font-medium hover:bg-stone-50 inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Studio Pro Owner Switch Banner */}
      {isAdmin && (
        <section className="bg-stone-900 text-white rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <Briefcase className="w-6 h-6 text-[#F87171] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-bold">Studio Pro Business Dashboard</h2>
              <p className="text-sm text-stone-300 mt-0.5">
                Manage {businessConfig.name}&apos;s live calendar, services, products, daily deals, classes, client notes, and team access — $0/month.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenAdmin}
            className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#D93848] text-white text-sm font-semibold hover:bg-[#BE2B3B] transition-colors whitespace-nowrap shrink-0"
          >
            Open Studio Pro
          </button>
        </section>
      )}

      {/* Loyalty Rewards Summary */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-stone-200 rounded-2xl p-5">
          <p className="text-xs text-stone-500 flex items-center gap-1.5">
            <Award className="w-4 h-4 text-[#D93848]" />
            Loyalty Points
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-stone-900 tabular-nums">
            {userProfile?.loyaltyPoints ?? 0} pts
          </p>
          <p className="text-xs text-stone-500 mt-1">
            Earn {businessConfig.loyaltyPointsPerDollar} pt per $1 completed
          </p>
        </div>
        <div className="bg-white border border-stone-200 rounded-2xl p-5">
          <p className="text-xs text-stone-500">Completed Visits</p>
          <p className="mt-2 font-mono text-2xl font-bold text-stone-900 tabular-nums">
            {userProfile?.visitCount ?? 0}
          </p>
          <p className="text-xs text-stone-500 mt-1">at {businessConfig.name}</p>
        </div>
        <div className="bg-white border border-stone-200 rounded-2xl p-5">
          <p className="text-xs text-stone-500">Lifetime Spend</p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#15803D] tabular-nums">
            {formatCurrency(userProfile?.totalSpentCents ?? 0)}
          </p>
          <p className="text-xs text-stone-500 mt-1">Direct studio checkout</p>
        </div>
      </section>

      <PWAInstallButton variant="card" />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Editable Contact Info */}
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-6 bg-white border border-stone-200 rounded-2xl p-6 space-y-4"
        >
          <h2 className="text-base font-bold text-stone-900">Personal Details</h2>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1.5">Full Name</label>
            <input
              type="text"
              required
              maxLength={100}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-200 text-sm text-stone-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1.5">
              Mobile Number (for appointment reminders)
            </label>
            <input
              type="tel"
              maxLength={30}
              placeholder="(555) 123-4567"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-200 text-sm text-stone-900"
            />
          </div>
          <div className="pt-2 flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => void handleCopyUid()}
              className="text-xs text-stone-500 hover:text-stone-900 inline-flex items-center gap-1"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy Account ID
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-stone-900 text-white text-sm font-medium hover:bg-stone-800 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>

        {/* Product Order History */}
        <section className="lg:col-span-6 bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-stone-900 inline-flex items-center gap-2">
              <Package className="w-4 h-4 text-stone-500" />
              Recent Product Orders
            </h2>
            <span className="text-xs text-stone-500 tabular-nums">{myOrders.length} total</span>
          </div>
          {myOrders.length === 0 ? (
            <p className="text-sm text-stone-500 py-4">
              You haven&apos;t reserved any retail products yet.
            </p>
          ) : (
            <div className="divide-y divide-stone-100">
              {myOrders.slice(0, 6).map((ord) => (
                <div key={ord.id} className="py-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-stone-900">
                        {ord.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}
                      </p>
                      <p className="text-xs text-stone-500 mt-0.5">
                        {ord.fulfillmentMethod === 'salon_pickup'
                          ? 'Studio Pickup'
                          : 'Local Delivery'}{' '}
                        · Status:{' '}
                        <span className="font-medium capitalize text-stone-800">{ord.status}</span>
                      </p>
                    </div>
                    <span className="font-mono text-sm font-semibold text-[#15803D] tabular-nums shrink-0">
                      {formatCurrency(ord.totalCents)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setReceiptOrder(ord)}
                      className="min-h-[36px] px-3 rounded-lg border border-stone-200 bg-white text-xs font-medium text-stone-700 hover:bg-stone-50 inline-flex items-center gap-1.5"
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      Receipt &amp; Pay
                    </button>
                    {ord.status === 'placed' && (
                      <button
                        type="button"
                        disabled={cancellingOrderId === ord.id}
                        onClick={() => void handleCancelOrder(ord)}
                        className="min-h-[36px] px-3 rounded-lg border border-red-200 bg-white text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 inline-flex items-center gap-1.5"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        {cancellingOrderId === ord.id ? 'Cancelling...' : 'Cancel Order'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Prepaid Packages & Digital Gift Certificates Wallet */}
      {(myPackages.length > 0 || myGiftCards.length > 0) && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Prepaid Service Packages */}
          <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-stone-900 inline-flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#D93848]" />
                My Prepaid Packages
              </h2>
              <span className="text-xs text-stone-500 tabular-nums">{myPackages.length}</span>
            </div>
            {myPackages.length === 0 ? (
              <p className="text-xs text-stone-500">
                No prepaid packages yet. Visit the Shop tab to reserve a multi-visit bundle.
              </p>
            ) : (
              <div className="divide-y divide-stone-100">
                {myPackages.map((cp) => (
                  <div key={cp.id} className="py-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-stone-900">{cp.packageTitle}</p>
                        <p className="text-xs text-stone-500">
                          {cp.serviceName} ·{' '}
                          <span className="font-semibold capitalize text-stone-800">
                            {cp.status === 'pending' ? 'Awaiting Payment' : cp.status}
                          </span>
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono text-sm font-bold text-[#15803D] tabular-nums">
                          {cp.remainingSessions} / {cp.totalSessions} left
                        </p>
                        <p className="font-mono text-[11px] text-stone-500 tabular-nums">
                          {formatCurrency(cp.priceCents)}
                        </p>
                      </div>
                    </div>
                    {cp.status === 'pending' && (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setOpenQrId(openQrId === cp.id ? null : cp.id)}
                            className="min-h-[36px] px-3 rounded-lg bg-stone-900 text-white text-xs font-medium inline-flex items-center gap-1.5"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            {openQrId === cp.id ? 'Hide Pay QR' : 'Pay Now (QR)'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void cancelPendingClientPackage(cp.id).then(() =>
                                showToast('Package request cancelled.', 'info')
                              )
                            }
                            className="min-h-[36px] px-3 rounded-lg border border-red-200 text-red-600 text-xs font-medium hover:bg-red-50"
                          >
                            Cancel Request
                          </button>
                        </div>
                        {openQrId === cp.id && (
                          <PaymentQrPanel
                            businessConfig={businessConfig}
                            amountCents={cp.priceCents}
                            note={`${businessConfig.name} — ${cp.packageTitle}`}
                            compact
                            defaultOpen
                            onToast={showToast}
                          />
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Digital Gift Certificates */}
          <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-stone-900 inline-flex items-center gap-2">
                <Gift className="w-4 h-4 text-[#D93848]" />
                Gift Certificates
              </h2>
              <span className="text-xs text-stone-500 tabular-nums">{myGiftCards.length}</span>
            </div>
            {myGiftCards.length === 0 ? (
              <p className="text-xs text-stone-500">
                Gift certificates you purchase or receive appear here with live balances.
              </p>
            ) : (
              <div className="divide-y divide-stone-100">
                {myGiftCards.map((gc) => (
                  <div key={gc.id} className="py-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-bold text-stone-900">
                            {gc.code}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void navigator.clipboard
                                .writeText(gc.code)
                                .then(() => showToast(`Copied ${gc.code}`, 'success'))
                                .catch(() => showToast(`Gift code: ${gc.code}`, 'info'))
                            }
                            className="text-xs text-[#D93848] font-semibold hover:underline inline-flex items-center gap-1"
                          >
                            <Copy className="w-3 h-3" />
                            Copy
                          </button>
                        </div>
                        <p className="text-xs text-stone-500 mt-0.5">
                          For {gc.recipientName} ·{' '}
                          <span className="font-semibold capitalize text-stone-800">
                            {gc.status === 'pending' ? 'Awaiting Payment' : gc.status}
                          </span>
                        </p>
                        {gc.message && (
                          <p className="text-xs text-stone-600 italic mt-0.5">
                            &ldquo;{gc.message}&rdquo;
                          </p>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono text-sm font-bold text-[#15803D] tabular-nums">
                          {formatCurrency(gc.balanceCents)}
                        </p>
                        <p className="font-mono text-[11px] text-stone-500 tabular-nums">
                          of {formatCurrency(gc.initialBalanceCents)}
                        </p>
                      </div>
                    </div>
                    {gc.status === 'pending' && gc.purchaserUid === user.uid && (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setOpenQrId(openQrId === gc.id ? null : gc.id)}
                            className="min-h-[36px] px-3 rounded-lg bg-stone-900 text-white text-xs font-medium inline-flex items-center gap-1.5"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            {openQrId === gc.id ? 'Hide Pay QR' : 'Pay Now (QR)'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void cancelPendingGiftCard(gc.id).then(() =>
                                showToast('Gift certificate cancelled.', 'info')
                              )
                            }
                            className="min-h-[36px] px-3 rounded-lg border border-red-200 text-red-600 text-xs font-medium hover:bg-red-50"
                          >
                            Cancel Request
                          </button>
                        </div>
                        {openQrId === gc.id && (
                          <PaymentQrPanel
                            businessConfig={businessConfig}
                            amountCents={gc.initialBalanceCents}
                            note={`${businessConfig.name} — Gift Certificate ${gc.code}`}
                            compact
                            defaultOpen
                            onToast={showToast}
                          />
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Digital Intake & Consent Form */}
      <form
        onSubmit={(e) => void handleSaveIntake(e)}
        className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-stone-900 inline-flex items-center gap-2">
              <ClipboardCheck className="w-4.5 h-4.5 text-[#D93848]" />
              Client Intake &amp; Consent Form
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Share your hair/skin history and allergies once so your stylist has it on file for every visit.
            </p>
          </div>
          {userProfile?.intakeForm?.consentAccepted && (
            <span className="text-xs font-semibold text-[#15803D]">
              Signed{userProfile.intakeForm.signedAtStr ? ` · ${userProfile.intakeForm.signedAtStr}` : ''}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1.5">
              Hair / Skin History
            </label>
            <textarea
              rows={2}
              maxLength={500}
              placeholder="Box dye, highlights, retinol, chemical peels..."
              value={hairHistory}
              onChange={(e) => setHairHistory(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1.5">
              Allergies &amp; Sensitivities
            </label>
            <textarea
              rows={2}
              maxLength={400}
              placeholder="Latex, fragrances, PPD hair dye, essential oils..."
              value={allergies}
              onChange={(e) => setAllergies(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1.5">
              Visit Preferences
            </label>
            <textarea
              rows={2}
              maxLength={400}
              placeholder="Quiet chair, warm towel, drink preference..."
              value={preferences}
              onChange={(e) => setPreferences(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
          <label className="flex items-start gap-2.5 text-xs text-stone-700 cursor-pointer">
            <input
              type="checkbox"
              checked={consentAccepted}
              onChange={(e) => setConsentAccepted(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#D93848]"
            />
            <span>
              I confirm my intake details are accurate and consent to studio treatments and{' '}
              {businessConfig.name}&apos;s cancellation policy.
            </span>
          </label>
          <button
            type="submit"
            disabled={savingIntake}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-[#D93848] text-white text-sm font-semibold hover:bg-[#BE2B3B] disabled:opacity-50 shrink-0"
          >
            {savingIntake ? 'Saving...' : 'Save Intake Form'}
          </button>
        </div>
      </form>

      {/* Active Waitlist Requests */}
      {myWaitlist.length > 0 && (
        <section className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3">
          <h2 className="text-base font-bold text-stone-900 inline-flex items-center gap-2">
            <BellRing className="w-4 h-4 text-[#D93848]" />
            Your Waitlist Requests ({myWaitlist.length})
          </h2>
          <div className="divide-y divide-stone-100">
            {myWaitlist.map((entry) => (
              <div key={entry.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-stone-900">{entry.serviceName}</p>
                  <p className="text-xs text-stone-500">
                    {formatShortDate(entry.dateStr)} · {entry.preferredWindow} window · with{' '}
                    {entry.providerName} ·{' '}
                    <span className="font-semibold capitalize text-stone-800">{entry.status}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void deleteWaitlistEntry(entry.id).then(() =>
                      showToast('Removed from waitlist.', 'info')
                    );
                  }}
                  className="min-h-[38px] px-3 rounded-lg border border-stone-200 text-xs font-medium text-stone-600 hover:bg-stone-50"
                >
                  Leave
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="pt-2 flex items-center justify-center gap-3 text-xs text-stone-500">
        <button type="button" onClick={onOpenPrivacy} className="hover:text-stone-900 underline">
          Privacy Policy
        </button>
        <span aria-hidden="true">·</span>
        <button type="button" onClick={onOpenTerms} className="hover:text-stone-900 underline">
          Terms of Service
        </button>
      </div>

      <ReceiptModal
        order={receiptOrder}
        businessConfig={businessConfig}
        onClose={() => setReceiptOrder(null)}
        onToast={showToast}
      />
    </div>
  );
};
