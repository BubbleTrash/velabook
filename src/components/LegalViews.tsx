import React from 'react';
import { ArrowLeft, FileText, Shield } from 'lucide-react';
import { useStudio } from '../context/StudioContext';

interface LegalViewProps {
  mode: 'privacy' | 'terms';
  onBack: () => void;
  onSwitchMode: (next: 'privacy' | 'terms') => void;
}

export const LegalViews: React.FC<LegalViewProps> = ({ mode, onBack, onSwitchMode }) => {
  const { businessConfig } = useStudio();
  const effectiveDate = 'December 2026';
  const contactEmail = businessConfig.email || 'support@velabook.app';

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[40px] px-3 py-1.5 rounded-xl border border-stone-200 bg-white text-sm font-medium text-stone-700 hover:bg-stone-50 inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to {businessConfig.name}
        </button>

        <div className="inline-flex p-1 bg-stone-100 rounded-xl">
          <button
            type="button"
            onClick={() => onSwitchMode('privacy')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
              mode === 'privacy'
                ? 'bg-white text-stone-900 shadow-sm'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            Privacy Policy
          </button>
          <button
            type="button"
            onClick={() => onSwitchMode('terms')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
              mode === 'terms'
                ? 'bg-white text-stone-900 shadow-sm'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Terms of Service
          </button>
        </div>
      </div>

      {mode === 'privacy' ? (
        <article className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 space-y-5 text-sm text-stone-700 leading-relaxed">
          <header className="border-b border-stone-100 pb-4">
            <h1 className="text-2xl font-bold text-stone-900">Privacy Policy</h1>
            <p className="text-xs text-stone-500 mt-1">
              VelaBook · Operated for {businessConfig.name} · Effective {effectiveDate}
            </p>
          </header>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-stone-900">1. Information We Collect</h2>
            <p>
              When you sign in with Google and use VelaBook to book appointments, reserve classes,
              or place retail pickup orders with {businessConfig.name}, we collect only the
              information necessary to provide those services:
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>Account details:</strong> Name, email address, and unique account ID
                provided by Google Sign-In (Firebase Authentication).
              </li>
              <li>
                <strong>Contact &amp; booking details:</strong> Optional mobile phone number for
                appointment reminders, chosen services, appointment times, stylists, and notes you
                enter for your stylist.
              </li>
              <li>
                <strong>Activity records:</strong> Appointment history, class reservations, retail
                orders, reviews you choose to publish, and loyalty point balance.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-stone-900">2. How We Use Your Data</h2>
            <p>
              Your data is used exclusively to schedule and manage appointments, send booking
              confirmations and reminders, track your studio loyalty rewards, and fulfill retail
              product orders. We do <strong>not</strong> sell your personal data, run third-party
              advertising networks, or track you across other apps or websites.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-stone-900">3. Data Storage &amp; Security</h2>
            <p>
              All data is encrypted in transit via HTTPS and stored securely in Google Cloud
              Firestore with strict role-based security rules. Public availability slots never
              expose your name, email, or phone number to other visitors.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-stone-900">
              4. Account &amp; Data Deletion Requests
            </h2>
            <p>
              You may request deletion of your account profile, appointment history, and contact
              information at any time by emailing{' '}
              <a href={`mailto:${contactEmail}`} className="text-[#D93848] font-medium underline">
                {contactEmail}
              </a>{' '}
              with the subject &ldquo;Delete My VelaBook Account&rdquo; from the email address
              associated with your Google Sign-In. Requests are processed within 14 days.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-stone-900">5. Contact</h2>
            <p>
              {businessConfig.name} · {businessConfig.address}, {businessConfig.city},{' '}
              {businessConfig.state} · {businessConfig.phone} ·{' '}
              <a href={`mailto:${contactEmail}`} className="text-[#D93848] underline">
                {contactEmail}
              </a>
            </p>
          </section>
        </article>
      ) : (
        <article className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 space-y-5 text-sm text-stone-700 leading-relaxed">
          <header className="border-b border-stone-100 pb-4">
            <h1 className="text-2xl font-bold text-stone-900">Terms of Service</h1>
            <p className="text-xs text-stone-500 mt-1">
              VelaBook · Operated for {businessConfig.name} · Effective {effectiveDate}
            </p>
          </header>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-stone-900">1. Appointments &amp; Cancellations</h2>
            <p>
              Appointments booked through VelaBook are direct reservations with {businessConfig.name}.
              Studio policy: {businessConfig.cancellationPolicy}
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-stone-900">2. Pricing, Payments &amp; Loyalty Points</h2>
            <p>
              Displayed service and product prices are estimates payable directly at the studio with
              no online platform booking fees. Loyalty points are earned on completed visits and
              redeemed as a discount on future bookings; points have no cash value outside the
              studio.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-stone-900">3. Reviews &amp; Community Conduct</h2>
            <p>
              Client reviews should reflect genuine studio experiences and remain respectful. The
              studio owner reserves the right to remove abusive or spam content.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-stone-900">4. Contact</h2>
            <p>
              Questions about bookings or these terms can be directed to {businessConfig.name} at{' '}
              <a href={`mailto:${contactEmail}`} className="text-[#D93848] underline">
                {contactEmail}
              </a>
              .
            </p>
          </section>
        </article>
      )}
    </div>
  );
};
