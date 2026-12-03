import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Bell,
  Briefcase,
  CheckCheck,
  Copy,
  LogOut,
  Package,
  Share2,
  User as UserIcon,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import {
  markAllNotificationsRead,
  markNotificationRead,
  updateClientProfile,
} from '../services/studioData';
import { formatCurrency } from '../utils/scheduling';
import { PWAInstallButton } from './PWAControls';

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
    businessConfig,
    signInWithGoogle,
    signOutUser,
    showToast,
  } = useStudio();

  const [displayName, setDisplayName] = useState(userProfile?.displayName || user?.displayName || '');
  const [phone, setPhone] = useState(userProfile?.phone || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (userProfile) {
      setDisplayName(userProfile.displayName);
      setPhone(userProfile.phone || '');
    }
  }, [userProfile]);

  const myOrders = useMemo(
    () => (user ? orders.filter((o) => o.clientId === user.uid) : []),
    [orders, user]
  );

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
                <div key={ord.id} className="py-3.5 flex items-start justify-between gap-3">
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
              ))}
            </div>
          )}
        </section>
      </div>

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
};
