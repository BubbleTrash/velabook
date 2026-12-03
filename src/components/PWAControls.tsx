import React, { useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'card' }> = ({
  variant = 'compact',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    if (variant === 'card') {
      return (
        <div className="bg-white border border-stone-200 rounded-2xl p-5 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-stone-900">Install VelaBook on Your Phone</h3>
            <p className="text-xs text-stone-600 mt-0.5">
              Launch like a native app from your home screen with offline access.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void install()}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#D93848] text-white text-sm font-medium hover:bg-[#BE2B3B] transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            Install App
          </button>
        </div>
      );
    }

    return (
      <button
        type="button"
        onClick={() => void install()}
        className="min-h-[40px] px-3.5 py-2 rounded-xl border border-stone-200 bg-white text-stone-800 text-xs font-medium hover:bg-stone-50 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5 text-[#D93848]" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-stone-200 bg-white text-stone-800 text-sm font-medium hover:bg-stone-50 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4 text-[#D93848]" />
          Add to iPhone Home Screen
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 border border-stone-200">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-stone-900">Install on iPhone or iPad</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center text-stone-500 hover:text-stone-900"
                  aria-label="Close install instructions"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-sm text-stone-600 list-decimal list-inside">
                <li>
                  Tap the <strong className="text-stone-900">Share</strong> button at the bottom of Safari.
                </li>
                <li>
                  Scroll down and tap <strong className="text-stone-900">Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong className="text-stone-900">Add</strong> to open VelaBook full-screen anytime.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-xl bg-stone-900 text-white text-sm font-medium hover:bg-stone-800 transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-5 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline mode — showing cached studio data</span>
    </div>
  );
};
