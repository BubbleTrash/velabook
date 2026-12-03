import React, { useState } from 'react';
import {
  Bell,
  Calendar,
  CalendarCheck,
  Home,
  ShoppingBag,
  Tag,
  User as UserIcon,
  X,
} from 'lucide-react';
import { StudioProvider, useStudio } from './context/StudioContext';
import { StudioService } from './types/studio';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeView } from './components/HomeView';
import { BookingView } from './components/BookingView';
import { AppointmentsView } from './components/AppointmentsView';
import { DealsView, ShopView } from './components/ShopAndDealsViews';
import { NotificationsView, ProfileView } from './components/NotificationsAndProfileViews';
import { AdminDashboard } from './components/AdminDashboard';
import { LegalViews } from './components/LegalViews';
import { OfflineIndicator } from './components/PWAControls';

type ActiveView =
  | 'home'
  | 'book'
  | 'appointments'
  | 'shop'
  | 'deals'
  | 'notifications'
  | 'profile'
  | 'admin'
  | 'privacy'
  | 'terms';

function resolveInitialView(): ActiveView {
  if (typeof window === 'undefined') return 'home';
  const params = new URLSearchParams(window.location.search);
  const page = (params.get('page') || '').toLowerCase();
  const pathname = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  if (page === 'privacy' || pathname === '/privacy') return 'privacy';
  if (page === 'terms' || pathname === '/terms') return 'terms';
  if (page === 'book') return 'book';
  if (page === 'appointments') return 'appointments';
  if (page === 'deals') return 'deals';
  if (page === 'shop') return 'shop';
  return 'home';
}

const AppShell: React.FC = () => {
  const {
    user,
    isAdmin,
    cartCount,
    unreadNotificationsCount,
    toasts,
    dismissToast,
    signInWithGoogle,
  } = useStudio();

  const [view, setView] = useState<ActiveView>(() => resolveInitialView());
  const [bookingMode, setBookingMode] = useState<'services' | 'classes'>('services');
  const [bookingService, setBookingService] = useState<StudioService | null>(null);
  const [bookingPromo, setBookingPromo] = useState<string>('');

  const navigate = (next: ActiveView) => {
    setView(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openBookWithService = (service?: StudioService, promoCode = '') => {
    setBookingMode('services');
    setBookingService(service ?? null);
    setBookingPromo(promoCode);
    navigate('book');
  };

  const openClasses = () => {
    setBookingMode('classes');
    navigate('book');
  };

  return (
    <div className="min-h-screen bg-[#FAF9F7] text-[#18181B] flex flex-col">
      {/* Desktop Top Navigation Bar (Strict 3-Zone Contract: Brand — 5 Nav Links — 1 Primary Action) */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-[52px] md:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigate('home')}
            className="font-display text-xl font-extrabold tracking-tight text-[#D93848] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#D93848] rounded"
          >
            VelaBook
          </button>

          {/* Zone 2: Desktop Single-Line Typography Nav Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-stone-600"
          >
            {(
              [
                ['home', 'Home'],
                ['book', 'Book'],
                ['appointments', 'Appointments'],
                ['shop', cartCount > 0 ? `Shop (${cartCount})` : 'Shop'],
                ['deals', 'Deals'],
              ] as const
            ).map(([key, label]) => {
              const active = view === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => navigate(key)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#D93848] text-stone-900 font-semibold'
                      : 'border-transparent hover:text-stone-900'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => navigate(view === 'profile' ? 'notifications' : 'profile')}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-stone-900 text-white text-xs sm:text-sm font-medium hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0"
              >
                {unreadNotificationsCount > 0
                  ? `Account (${unreadNotificationsCount})`
                  : isAdmin
                    ? 'Studio Account'
                    : 'Account'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#D93848] text-white text-xs sm:text-sm font-semibold hover:bg-[#BE2B3B] transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Secondary Mobile Quick Strip for Shop & Deals when on Home (scrolls with page, NOT sticky) */}
      <div className="md:hidden bg-white border-b border-stone-200 px-4 py-2 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => navigate('shop')}
            className={`min-h-[36px] px-3 rounded-lg inline-flex items-center gap-1.5 font-medium whitespace-nowrap ${
              view === 'shop' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-700'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            Shop{cartCount > 0 ? ` (${cartCount})` : ''}
          </button>
          <button
            type="button"
            onClick={() => navigate('deals')}
            className={`min-h-[36px] px-3 rounded-lg inline-flex items-center gap-1.5 font-medium whitespace-nowrap ${
              view === 'deals' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-700'
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
            Daily Deals
          </button>
          <button
            type="button"
            onClick={openClasses}
            className={`min-h-[36px] px-3 rounded-lg inline-flex items-center gap-1.5 font-medium whitespace-nowrap ${
              view === 'book' && bookingMode === 'classes'
                ? 'bg-stone-900 text-white'
                : 'bg-stone-100 text-stone-700'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            Classes
          </button>
        </div>
        {isAdmin && view !== 'admin' && (
          <button
            type="button"
            onClick={() => navigate('admin')}
            className="min-h-[36px] px-3 rounded-lg bg-[#D93848] text-white font-semibold whitespace-nowrap shrink-0"
          >
            Studio Pro
          </button>
        )}
      </div>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-24 md:pb-12">
        {/* Desktop Quick Access Sub-Bar for Notifications & Studio Pro (in flow, not inside header) */}
        {user && view !== 'admin' && (
          <div className="hidden md:flex items-center justify-end gap-4 mb-5 text-xs font-medium text-stone-600">
            <button
              type="button"
              onClick={() => navigate('notifications')}
              className={`hover:text-stone-900 inline-flex items-center gap-1.5 ${
                view === 'notifications' ? 'text-[#D93848] font-semibold' : ''
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              Notifications
              {unreadNotificationsCount > 0 ? ` (${unreadNotificationsCount} unread)` : ''}
            </button>
            {isAdmin && (
              <>
                <span aria-hidden="true" className="text-stone-300">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => navigate('admin')}
                  className="text-[#D93848] hover:text-[#BE2B3B] font-semibold"
                >
                  Switch to Studio Pro Dashboard
                </button>
              </>
            )}
          </div>
        )}

        {view === 'home' && (
          <HomeView
            onBookService={openBookWithService}
            onOpenShop={() => navigate('shop')}
            onOpenDeals={() => navigate('deals')}
            onOpenClasses={openClasses}
            onOpenAdmin={() => navigate('admin')}
            onOpenPrivacy={() => navigate('privacy')}
            onOpenTerms={() => navigate('terms')}
          />
        )}

        {view === 'book' && (
          <BookingView
            initialMode={bookingMode}
            initialService={bookingService}
            initialPromoCode={bookingPromo}
            onBookedSuccess={() => navigate('appointments')}
          />
        )}

        {view === 'appointments' && (
          <AppointmentsView onBookNew={() => openBookWithService()} />
        )}

        {view === 'shop' && <ShopView />}

        {view === 'deals' && (
          <DealsView
            onApplyDeal={(service, promoCode) => openBookWithService(service, promoCode)}
          />
        )}

        {view === 'notifications' && <NotificationsView />}

        {view === 'profile' && (
          <ProfileView
            onOpenAdmin={() => navigate('admin')}
            onOpenPrivacy={() => navigate('privacy')}
            onOpenTerms={() => navigate('terms')}
          />
        )}

        {view === 'admin' && isAdmin && (
          <AdminDashboard onExitAdmin={() => navigate('home')} />
        )}

        {(view === 'privacy' || view === 'terms') && (
          <LegalViews
            mode={view}
            onBack={() => navigate('home')}
            onSwitchMode={(next) => navigate(next)}
          />
        )}
      </main>

      {/* Mobile Fixed 5-Tab Bottom Bar (Matching Vagaro Play Store Screenshots) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-stone-200 pb-safe"
      >
        <div className="grid grid-cols-5 items-center h-[60px]">
          {(
            [
              ['home', 'Home', Home],
              ['appointments', 'Appointments', CalendarCheck],
              ['book', 'Book', Calendar],
              ['notifications', 'Alerts', Bell],
              ['profile', 'Profile', UserIcon],
            ] as const
          ).map(([key, label, Icon]) => {
            const active = view === key || (key === 'profile' && view === 'admin');
            return (
              <button
                key={key}
                type="button"
                onClick={() => navigate(key)}
                className={`min-h-[48px] flex flex-col items-center justify-center relative transition-colors ${
                  active ? 'text-[#D93848]' : 'text-stone-500'
                }`}
              >
                <div className="relative">
                  <Icon className="w-5 h-5" strokeWidth={active ? 2.2 : 1.75} />
                  {key === 'notifications' && unreadNotificationsCount > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#D93848] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-medium tracking-tight mt-0.5">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast Stack */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] sm:w-auto"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`rounded-xl px-4 py-3 text-sm font-medium shadow-lg flex items-center justify-between gap-3 ${
                t.tone === 'error'
                  ? 'bg-red-700 text-white'
                  : t.tone === 'info'
                    ? 'bg-stone-900 text-white'
                    : 'bg-[#15803D] text-white'
              }`}
            >
              <span>{t.text}</span>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="text-white/80 hover:text-white shrink-0"
                aria-label="Dismiss notification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <StudioProvider>
        <AppShell />
      </StudioProvider>
    </ErrorBoundary>
  );
}
