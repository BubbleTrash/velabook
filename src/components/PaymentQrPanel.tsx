import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, ExternalLink, QrCode } from 'lucide-react';
import { BusinessConfig } from '../types/studio';
import { buildCashAppPayUrl, buildVenmoPayUrl, formatCurrency } from '../utils/scheduling';

interface PaymentQrPanelProps {
  businessConfig: BusinessConfig;
  amountCents: number;
  note: string;
  compact?: boolean;
  defaultOpen?: boolean;
  onToast?: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

type QrProviderKey = 'venmo' | 'cashapp' | 'square';

interface QrMethodOption {
  key: QrProviderKey;
  label: string;
  url: string;
  buttonClass: string;
}

function getSafeExternalUrl(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export const PaymentQrPanel: React.FC<PaymentQrPanelProps> = ({
  businessConfig,
  amountCents,
  note,
  compact = false,
  defaultOpen = true,
  onToast,
}) => {
  const links = businessConfig.paymentLinks || {};
  const venmoHandle = (links.venmo || '').trim();
  const cashAppHandle = (links.cashApp || '').trim();
  const zelleHandle = (links.zelle || '').trim();
  const squareUrl = getSafeExternalUrl(links.squareUrl);

  const qrOptions = useMemo<QrMethodOption[]>(() => {
    const opts: QrMethodOption[] = [];
    if (venmoHandle) {
      opts.push({
        key: 'venmo',
        label: 'Venmo',
        url: buildVenmoPayUrl(venmoHandle, amountCents, note),
        buttonClass: 'bg-[#008CFF] text-white',
      });
    }
    if (cashAppHandle) {
      opts.push({
        key: 'cashapp',
        label: 'Cash App',
        url: buildCashAppPayUrl(cashAppHandle, amountCents),
        buttonClass: 'bg-[#00D632] text-stone-950',
      });
    }
    if (squareUrl) {
      opts.push({
        key: 'square',
        label: 'Card Link',
        url: squareUrl,
        buttonClass: 'bg-stone-900 text-white',
      });
    }
    return opts;
  }, [venmoHandle, cashAppHandle, squareUrl, amountCents, note]);

  const [selectedKey, setSelectedKey] = useState<QrProviderKey | null>(qrOptions[0]?.key ?? null);
  const [showQr, setShowQr] = useState(defaultOpen);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const activeOption = useMemo(() => {
    if (qrOptions.length === 0) return null;
    return qrOptions.find((o) => o.key === selectedKey) || qrOptions[0];
  }, [qrOptions, selectedKey]);

  useEffect(() => {
    if (qrOptions.length > 0 && !qrOptions.some((o) => o.key === selectedKey)) {
      setSelectedKey(qrOptions[0].key);
    }
  }, [qrOptions, selectedKey]);

  useEffect(() => {
    let cancelled = false;
    if (!showQr || !activeOption || amountCents <= 0) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(activeOption.url, {
      width: compact ? 168 : 204,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#1C1917',
        light: '#FFFFFF',
      },
    })
      .then((dataUrl) => {
        if (!cancelled) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [activeOption, amountCents, compact, showQr]);

  if ((qrOptions.length === 0 && !zelleHandle) || amountCents <= 0) {
    return null;
  }

  const copyZelleHandle = async () => {
    try {
      await navigator.clipboard.writeText(zelleHandle);
      onToast?.(`Copied Zelle handle: ${zelleHandle}`, 'success');
    } catch {
      onToast?.(`Zelle handle: ${zelleHandle}`, 'info');
    }
  };

  return (
    <div className="rounded-xl border border-stone-200 bg-[#FAF9F7] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-stone-800 inline-flex items-center gap-1.5">
            <QrCode className="w-3.5 h-3.5 text-[#D93848]" />
            Zero-Fee Direct Pay · {formatCurrency(amountCents)}
          </p>
          <p className="text-[11px] text-stone-500 mt-0.5">
            Scan with phone camera or tap to pay {businessConfig.name} directly.
          </p>
        </div>
        {qrOptions.length > 0 && (
          <button
            type="button"
            onClick={() => setShowQr((prev) => !prev)}
            className="min-h-[34px] px-2.5 rounded-lg border border-stone-200 bg-white text-[11px] font-semibold text-stone-700 hover:bg-stone-50 shrink-0"
          >
            {showQr ? 'Hide QR' : 'Show QR'}
          </button>
        )}
      </div>

      {/* Method switcher + Scannable Offline QR */}
      {qrOptions.length > 0 && showQr && activeOption && (
        <div className="space-y-3">
          {qrOptions.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {qrOptions.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setSelectedKey(opt.key)}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                    activeOption.key === opt.key
                      ? 'bg-stone-900 text-white'
                      : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  {opt.label} QR
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-center gap-4 rounded-xl border border-stone-200 bg-white p-3.5">
            <div className="shrink-0 rounded-xl border border-stone-200 bg-white p-2">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`${activeOption.label} payment QR code for ${formatCurrency(amountCents)}`}
                  width={compact ? 140 : 168}
                  height={compact ? 140 : 168}
                  className="block rounded-lg"
                />
              ) : (
                <div
                  className="flex items-center justify-center text-xs text-stone-400"
                  style={{
                    width: compact ? 140 : 168,
                    height: compact ? 140 : 168,
                  }}
                >
                  Generating QR...
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1 text-center sm:text-left space-y-2">
              <div>
                <p className="text-xs font-bold text-stone-900">
                  Scan to Pay via {activeOption.label}
                </p>
                <p className="font-mono text-lg font-bold text-[#15803D] tabular-nums">
                  {formatCurrency(amountCents)}
                </p>
                <p className="text-[11px] text-stone-500 line-clamp-2 mt-0.5">{note}</p>
              </div>
              <a
                href={activeOption.url}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex min-h-[40px] w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold hover:opacity-95 ${activeOption.buttonClass}`}
              >
                <span>Open {activeOption.label}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Quick Tap Buttons for all configured methods when QR is hidden or Zelle is present */}
      {(!showQr || zelleHandle) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {!showQr &&
            qrOptions.map((opt) => (
              <a
                key={opt.key}
                href={opt.url}
                target="_blank"
                rel="noopener noreferrer"
                className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold hover:opacity-95 ${opt.buttonClass}`}
              >
                <span>Pay via {opt.label}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            ))}
          {zelleHandle && (
            <button
              type="button"
              onClick={() => void copyZelleHandle()}
              className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-900 hover:bg-stone-50 sm:col-span-2"
            >
              <Copy className="h-3.5 w-3.5 text-[#6D1ED4] shrink-0" />
              <span className="truncate">Copy Zelle: {zelleHandle}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
