import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Gift,
  Layers,
  Minus,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import {
  PRODUCT_CATEGORIES,
  ProductCategory,
  ServicePackage,
  STUDIO_ASSETS,
  StudioDeal,
  StudioService,
} from '../types/studio';
import {
  placeProductOrder,
  requestClientPackage,
  requestGiftCard,
} from '../services/studioData';
import { formatCurrency, toDateStr } from '../utils/scheduling';
import { MediaImage } from './MediaImage';
import { PaymentQrPanel } from './PaymentQrPanel';

type ShopSection = 'products' | 'packages' | 'giftcards';

export const ShopView: React.FC = () => {
  const {
    user,
    userProfile,
    businessConfig,
    products,
    servicePackages,
    cart,
    cartCount,
    cartTotalCents,
    addToCart,
    updateCartQty,
    clearCart,
    signInWithGoogle,
    showToast,
  } = useStudio();

  const [section, setSection] = useState<ShopSection>('products');
  const [category, setCategory] = useState<'All' | ProductCategory>('All');
  const [bagOpen, setBagOpen] = useState(false);
  const [fulfillment, setFulfillment] = useState<'salon_pickup' | 'local_delivery'>('salon_pickup');
  const [orderNotes, setOrderNotes] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);

  // Prepaid package request state
  const [reservingPkgId, setReservingPkgId] = useState<string | null>(null);
  const [recentPaymentPrompt, setRecentPaymentPrompt] = useState<{
    title: string;
    subtitle: string;
    code?: string;
    amountCents: number;
    note: string;
  } | null>(null);

  // Digital gift card order state
  const [gcAmountDollars, setGcAmountDollars] = useState<string>('50');
  const [gcRecipientName, setGcRecipientName] = useState('');
  const [gcRecipientEmail, setGcRecipientEmail] = useState('');
  const [gcMessage, setGcMessage] = useState('');
  const [orderingGiftCard, setOrderingGiftCard] = useState(false);

  const activeProducts = useMemo(() => products.filter((p) => p.active), [products]);
  const activePackages = useMemo(
    () => servicePackages.filter((p) => p.active),
    [servicePackages]
  );
  const filteredProducts = useMemo(() => {
    if (category === 'All') return activeProducts;
    return activeProducts.filter((p) => p.category === category);
  }, [activeProducts, category]);

  const handlePlaceOrder = async () => {
    if (cart.length === 0) return;
    if (!user) {
      await signInWithGoogle();
      return;
    }
    setPlacingOrder(true);
    try {
      await placeProductOrder({
        clientId: user.uid,
        clientName: userProfile?.displayName || user.displayName || 'Valued Client',
        clientEmail: user.email || '',
        cart,
        fulfillmentMethod: fulfillment,
        notes: orderNotes,
      });
      clearCart();
      setOrderNotes('');
      setBagOpen(false);
      showToast('Order placed! Pay at pickup or delivery.', 'success');
    } catch {
      showToast('Could not submit order right now.', 'error');
    } finally {
      setPlacingOrder(false);
    }
  };

  const handleReservePackage = async (pkg: ServicePackage) => {
    if (!user) {
      await signInWithGoogle();
      return;
    }
    setReservingPkgId(pkg.id);
    try {
      await requestClientPackage({
        clientId: user.uid,
        clientName: userProfile?.displayName || user.displayName || 'Valued Client',
        clientEmail: user.email || '',
        pkg,
      });
      setRecentPaymentPrompt({
        title: `${pkg.title} Reserved`,
        subtitle: `${pkg.totalSessions} prepaid sessions requested. Pay below or at your next visit so ${businessConfig.name} can activate your balance.`,
        amountCents: pkg.priceCents,
        note: `${businessConfig.name} — ${pkg.title}`,
      });
      showToast('Package reserved! View your balance in Profile.', 'success');
    } catch {
      showToast('Could not reserve package right now.', 'error');
    } finally {
      setReservingPkgId(null);
    }
  };

  const handleOrderGiftCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      await signInWithGoogle();
      return;
    }
    const amountCents = Math.round(parseFloat(gcAmountDollars || '0') * 100);
    if (amountCents < 500 || amountCents > 100000) {
      showToast('Gift certificate amount must be between $5 and $1,000.', 'error');
      return;
    }
    setOrderingGiftCard(true);
    try {
      const { code } = await requestGiftCard({
        purchaserUid: user.uid,
        purchaserName: userProfile?.displayName || user.displayName || 'Valued Client',
        recipientName: gcRecipientName,
        recipientEmail: gcRecipientEmail,
        amountCents,
        message: gcMessage,
      });
      setRecentPaymentPrompt({
        title: 'Digital Gift Certificate Created',
        subtitle: `Code ${code} for ${gcRecipientName.trim() || 'your recipient'} is awaiting payment confirmation from ${businessConfig.name}.`,
        code,
        amountCents,
        note: `${businessConfig.name} — Gift Certificate ${code}`,
      });
      setGcRecipientName('');
      setGcRecipientEmail('');
      setGcMessage('');
      showToast(`Gift certificate ${code} requested!`, 'success');
    } catch {
      showToast('Could not create gift certificate right now.', 'error');
    } finally {
      setOrderingGiftCard(false);
    }
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      showToast(`Copied gift code ${code}`, 'success');
    } catch {
      showToast(`Gift code: ${code}`, 'info');
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">
            Shop, Packages &amp; Gift Cards
          </h1>
          <p className="text-sm text-stone-600 mt-0.5">
            Salon-grade retail essentials, prepaid multi-visit packages, and digital gift certificates.
          </p>
        </div>
        {section === 'products' && (
          <button
            type="button"
            onClick={() => setBagOpen(true)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-stone-900 text-white text-sm font-medium hover:bg-stone-800 transition-colors inline-flex items-center gap-2 self-start sm:self-auto whitespace-nowrap"
          >
            <ShoppingBag className="w-4 h-4" />
            Bag ({cartCount}) · <span className="font-mono tabular-nums">{formatCurrency(cartTotalCents)}</span>
          </button>
        )}
      </div>

      {/* Storefront Sub-Navigation */}
      <div className="border-b border-stone-200 flex items-center gap-6 overflow-x-auto no-scrollbar">
        {(
          [
            ['products', `Retail Products (${activeProducts.length})`],
            ['packages', `Service Packages (${activePackages.length})`],
            ['giftcards', 'Gift Certificates'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSection(key)}
            className={`pb-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 min-h-[44px] ${
              section === key
                ? 'border-[#D93848] text-stone-900'
                : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Post-reservation instant payment QR card */}
      {recentPaymentPrompt && (
        <section className="bg-white border border-stone-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#15803D]">
                Request Saved to Your Profile
              </p>
              <h2 className="text-base font-bold text-stone-900 mt-0.5">
                {recentPaymentPrompt.title}
              </h2>
              <p className="text-xs text-stone-600 mt-1">{recentPaymentPrompt.subtitle}</p>
              {recentPaymentPrompt.code && (
                <div className="mt-2.5 inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-[#FAF9F7] px-3 py-1.5">
                  <span className="font-mono text-sm font-bold text-stone-900">
                    {recentPaymentPrompt.code}
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyCode(recentPaymentPrompt.code!)}
                    className="text-xs font-semibold text-[#D93848] hover:underline inline-flex items-center gap-1"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copy
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setRecentPaymentPrompt(null)}
              aria-label="Dismiss payment prompt"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-stone-200 text-stone-500 hover:text-stone-900"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <PaymentQrPanel
            businessConfig={businessConfig}
            amountCents={recentPaymentPrompt.amountCents}
            note={recentPaymentPrompt.note}
            compact
            defaultOpen
            onToast={showToast}
          />
        </section>
      )}

      {/* SECTION 1: RETAIL PRODUCTS */}
      {section === 'products' && (
        <>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setCategory('All')}
              className={`min-h-[40px] px-4 rounded-xl text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                category === 'All'
                  ? 'bg-stone-900 text-white'
                  : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-50'
              }`}
            >
              All Products
            </button>
            {PRODUCT_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`min-h-[40px] px-4 rounded-xl text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                  category === cat
                    ? 'bg-stone-900 text-white'
                    : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-50'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {filteredProducts.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center">
              <p className="text-sm font-medium text-stone-800">No products in this category yet.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
              {filteredProducts.map((product) => (
                <article
                  key={product.id}
                  className="bg-white border border-stone-200 rounded-2xl overflow-hidden flex flex-col"
                >
                  <div className="aspect-square bg-[#F4F2EF] overflow-hidden">
                    <MediaImage
                      src={product.imageUrl}
                      alt={product.name}
                      fallbackLabel={product.name}
                      variant="product"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <p className="text-xs text-stone-500">
                        {product.brand || product.category}
                      </p>
                      <h2 className="mt-0.5 text-sm sm:text-base font-semibold text-stone-900 line-clamp-2">
                        {product.name}
                      </h2>
                      {product.description && (
                        <p className="mt-1 text-xs text-stone-600 line-clamp-2">
                          {product.description}
                        </p>
                      )}
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="font-mono text-sm font-bold text-stone-900 tabular-nums">
                          {formatCurrency(product.priceCents)}
                        </span>
                        <span className="text-[11px] text-stone-500 tabular-nums">
                          {product.stockCount > 0 ? `${product.stockCount} in stock` : 'Sold out'}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={product.stockCount <= 0}
                      onClick={() => addToCart(product)}
                      className="w-full min-h-[44px] rounded-xl bg-[#D93848] text-white text-xs sm:text-sm font-medium hover:bg-[#BE2B3B] disabled:opacity-40 transition-colors"
                    >
                      {product.stockCount > 0 ? 'Add to Bag' : 'Out of Stock'}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {/* SECTION 2: PREPAID MULTI-VISIT SERVICE PACKAGES */}
      {section === 'packages' && (
        <div className="space-y-4">
          {activePackages.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center">
              <Layers className="w-8 h-8 text-stone-400 mx-auto" />
              <p className="mt-3 text-sm font-semibold text-stone-900">
                No prepaid packages published yet
              </p>
              <p className="text-xs text-stone-500 mt-1">
                Ask {businessConfig.name} about multi-visit bundles on your next visit.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {activePackages.map((pkg) => {
                const perSessionCents = Math.round(pkg.priceCents / Math.max(1, pkg.totalSessions));
                return (
                  <article
                    key={pkg.id}
                    className="bg-white border border-stone-200 rounded-2xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold uppercase tracking-wider text-stone-500 tabular-nums">
                          {pkg.totalSessions} Prepaid Sessions
                        </span>
                        {pkg.savingsNote && (
                          <span className="text-xs font-bold text-[#15803D]">
                            {pkg.savingsNote}
                          </span>
                        )}
                      </div>
                      <h2 className="text-lg font-bold text-stone-900">{pkg.title}</h2>
                      <p className="text-xs font-medium text-stone-700">
                        Includes: {pkg.serviceName}
                      </p>
                      {pkg.description && (
                        <p className="text-xs text-stone-600 leading-relaxed">{pkg.description}</p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-stone-100 space-y-3">
                      <div className="flex items-baseline justify-between">
                        <span className="font-mono text-xl font-bold text-stone-900 tabular-nums">
                          {formatCurrency(pkg.priceCents)}
                        </span>
                        <span className="font-mono text-xs text-stone-500 tabular-nums">
                          {formatCurrency(perSessionCents)} / visit
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={reservingPkgId === pkg.id}
                        onClick={() => void handleReservePackage(pkg)}
                        className="w-full min-h-[46px] rounded-xl bg-[#D93848] text-white text-sm font-semibold hover:bg-[#BE2B3B] disabled:opacity-50 transition-colors"
                      >
                        {reservingPkgId === pkg.id
                          ? 'Reserving...'
                          : user
                            ? 'Reserve Package'
                            : 'Sign In to Reserve'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION 3: DIGITAL GIFT CERTIFICATES */}
      {section === 'giftcards' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={(e) => void handleOrderGiftCard(e)}
            className="lg:col-span-7 bg-white border border-stone-200 rounded-2xl p-6 space-y-5"
          >
            <div>
              <h2 className="text-lg font-bold text-stone-900 inline-flex items-center gap-2">
                <Gift className="w-5 h-5 text-[#D93848]" />
                Order a Digital Gift Certificate
              </h2>
              <p className="text-xs text-stone-500 mt-1">
                Receive a unique gift code immediately. Pay directly via Venmo, Cash App, Zelle, or at the studio — zero processing fees.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-2">
                Choose Gift Amount ($)
              </label>
              <div className="grid grid-cols-5 gap-2 mb-2.5">
                {['25', '50', '100', '150', '200'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setGcAmountDollars(preset)}
                    className={`min-h-[42px] rounded-xl text-xs font-mono font-bold tabular-nums transition-colors ${
                      gcAmountDollars === preset
                        ? 'bg-stone-900 text-white'
                        : 'border border-stone-200 bg-[#FAF9F7] text-stone-800 hover:border-stone-400'
                    }`}
                  >
                    ${preset}
                  </button>
                ))}
              </div>
              <input
                type="number"
                min={5}
                max={1000}
                step="1"
                required
                value={gcAmountDollars}
                onChange={(e) => setGcAmountDollars(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-200 text-sm font-mono tabular-nums"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Recipient Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  placeholder="e.g. Sarah Jenkins"
                  value={gcRecipientName}
                  onChange={(e) => setGcRecipientName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-200 text-sm text-stone-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Recipient Email (optional)
                </label>
                <input
                  type="email"
                  maxLength={120}
                  placeholder="Links to their VelaBook profile"
                  value={gcRecipientEmail}
                  onChange={(e) => setGcRecipientEmail(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-200 text-sm text-stone-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">
                Personal Note (optional)
              </label>
              <textarea
                rows={2}
                maxLength={300}
                placeholder="Happy Birthday! Treat yourself to a relaxing afternoon..."
                value={gcMessage}
                onChange={(e) => setGcMessage(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900"
              />
            </div>

            <button
              type="submit"
              disabled={orderingGiftCard}
              className="w-full min-h-[48px] rounded-xl bg-[#D93848] text-white text-sm font-semibold hover:bg-[#BE2B3B] disabled:opacity-50 transition-colors"
            >
              {orderingGiftCard
                ? 'Creating Gift Certificate...'
                : user
                  ? `Request $${Math.max(5, Number(gcAmountDollars || 0)).toFixed(0)} Gift Certificate`
                  : 'Sign In & Order Gift Certificate'}
            </button>
          </form>

          {/* Live Digital Certificate Preview */}
          <div className="lg:col-span-5 bg-stone-900 text-white rounded-2xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] uppercase tracking-widest text-stone-400">
                  Digital Gift Certificate
                </p>
                <p className="text-lg font-bold mt-0.5">{businessConfig.name}</p>
              </div>
              <span className="font-mono text-2xl font-bold text-[#F87171] tabular-nums">
                {formatCurrency(Math.max(0, Math.round(parseFloat(gcAmountDollars || '0') * 100)))}
              </span>
            </div>
            <div className="border-t border-white/15 pt-4 space-y-1.5 text-xs">
              <p className="text-stone-400">
                For:{' '}
                <span className="text-white font-semibold">
                  {gcRecipientName.trim() || 'Your Special Recipient'}
                </span>
              </p>
              {gcMessage.trim() && (
                <p className="text-stone-300 italic">&ldquo;{gcMessage.trim()}&rdquo;</p>
              )}
              <p className="text-stone-400 pt-2">
                Redeemable on any service, blowout, or treatment at {businessConfig.name}. Never expires.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Shopping Bag Drawer */}
      {bagOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white h-full flex flex-col justify-between p-6 overflow-y-auto">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-stone-200">
                <h2 className="text-lg font-bold text-stone-900">Your Bag ({cartCount})</h2>
                <button
                  type="button"
                  onClick={() => setBagOpen(false)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center text-stone-500 hover:text-stone-900"
                  aria-label="Close bag"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {cart.length === 0 ? (
                <div className="py-12 text-center text-sm text-stone-500">
                  Your shopping bag is empty.
                </div>
              ) : (
                <div className="divide-y divide-stone-100 mt-2">
                  {cart.map((item) => (
                    <div key={item.product.id} className="py-4 flex items-center gap-3.5">
                      <div className="w-16 h-16 rounded-xl overflow-hidden bg-[#F4F2EF] shrink-0">
                        <MediaImage
                          src={item.product.imageUrl}
                          alt={item.product.name}
                          variant="product"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-stone-900 truncate">
                          {item.product.name}
                        </p>
                        <p className="font-mono text-xs text-stone-600 tabular-nums mt-0.5">
                          {formatCurrency(item.product.priceCents)}
                        </p>
                        <div className="mt-2 inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.product.id, -1)}
                            className="w-8 h-8 rounded-lg border border-stone-200 flex items-center justify-center text-stone-700 hover:bg-stone-50"
                            aria-label="Decrease quantity"
                          >
                            {item.qty === 1 ? (
                              <Trash2 className="w-3.5 h-3.5 text-red-600" />
                            ) : (
                              <Minus className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <span className="font-mono text-sm font-medium w-6 text-center tabular-nums">
                            {item.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.product.id, 1)}
                            className="w-8 h-8 rounded-lg border border-stone-200 flex items-center justify-center text-stone-700 hover:bg-stone-50"
                            aria-label="Increase quantity"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {cart.length > 0 && (
              <div className="pt-4 border-t border-stone-200 space-y-4">
                <div>
                  <p className="text-xs font-medium text-stone-600 mb-2">Fulfillment</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setFulfillment('salon_pickup')}
                      className={`min-h-[44px] rounded-xl border text-xs font-medium transition-colors ${
                        fulfillment === 'salon_pickup'
                          ? 'border-stone-900 bg-stone-900 text-white'
                          : 'border-stone-200 bg-white text-stone-700'
                      }`}
                    >
                      Studio Pickup
                    </button>
                    <button
                      type="button"
                      onClick={() => setFulfillment('local_delivery')}
                      className={`min-h-[44px] rounded-xl border text-xs font-medium transition-colors ${
                        fulfillment === 'local_delivery'
                          ? 'border-stone-900 bg-stone-900 text-white'
                          : 'border-stone-200 bg-white text-stone-700'
                      }`}
                    >
                      Local Delivery
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Pickup / Delivery Note
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    placeholder="Hold for my Friday appointment..."
                    value={orderNotes}
                    onChange={(e) => setOrderNotes(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm text-stone-900"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-stone-900">Order Total</span>
                  <span className="font-mono text-lg font-bold text-[#15803D] tabular-nums">
                    {formatCurrency(cartTotalCents)}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={placingOrder}
                  onClick={() => void handlePlaceOrder()}
                  className="w-full min-h-[48px] rounded-xl bg-[#D93848] text-white text-sm font-semibold hover:bg-[#BE2B3B] disabled:opacity-50 transition-colors"
                >
                  {placingOrder
                    ? 'Placing Order...'
                    : user
                      ? 'Reserve Order (Pay at Studio)'
                      : 'Sign In & Place Order'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface DealsViewProps {
  onApplyDeal: (service: StudioService | undefined, promoCode: string) => void;
}

export const DealsView: React.FC<DealsViewProps> = ({ onApplyDeal }) => {
  const { businessConfig, deals, services, showToast } = useStudio();
  const [sortBy, setSortBy] = useState<'discount' | 'expiring'>('discount');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const todayStr = toDateStr(new Date());
  const activeServices = useMemo(() => services.filter((s) => s.active), [services]);

  const sortedDeals = useMemo(() => {
    const valid = deals.filter((d) => d.active && d.validUntilStr >= todayStr);
    return [...valid].sort((a, b) =>
      sortBy === 'discount'
        ? b.discountPercent - a.discountPercent
        : a.validUntilStr.localeCompare(b.validUntilStr)
    );
  }, [deals, sortBy, todayStr]);

  const handleCopyCode = async (deal: StudioDeal) => {
    try {
      await navigator.clipboard.writeText(deal.promoCode);
      setCopiedId(deal.id);
      showToast(`Copied code ${deal.promoCode}`, 'info');
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      showToast(`Promo code: ${deal.promoCode}`, 'info');
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">
            Great Deals in {businessConfig.city}, {businessConfig.state}
          </h1>
          <p className="text-sm text-stone-600 mt-1">
            Exclusive seasonal discounts and offers from {businessConfig.name}. Tap any offer to book with the promo pre-applied.
          </p>
        </div>

        <select
          aria-label="Sort deals"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'discount' | 'expiring')}
          className="min-h-[44px] px-3.5 rounded-xl border border-stone-200 bg-white text-sm text-stone-800 self-start sm:self-auto"
        >
          <option value="discount">Sort: Biggest Savings</option>
          <option value="expiring">Sort: Ending Soon</option>
        </select>
      </div>

      {sortedDeals.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center">
          <p className="text-base font-semibold text-stone-900">No active deals right now</p>
          <p className="text-sm text-stone-600 mt-1">
            Check back soon for new studio promotions and seasonal specials.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {sortedDeals.map((deal) => {
            const matchingService =
              activeServices.find((s) => s.category === deal.category) || activeServices[0];
            return (
              <article
                key={deal.id}
                className="bg-white border border-stone-200 rounded-2xl overflow-hidden flex flex-col"
              >
                <div className="relative h-56 overflow-hidden">
                  <MediaImage
                    src={deal.imageUrl || STUDIO_ASSETS.hairStyling}
                    alt={deal.title}
                    fallbackLabel={deal.title}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-5 flex items-end justify-between">
                    <span className="font-mono text-base font-bold text-white tabular-nums">
                      {deal.discountPercent}% OFF
                    </span>
                    <span className="text-xs font-medium text-white/90">
                      Valid through {deal.validUntilStr}
                    </span>
                  </div>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <p className="text-xs text-stone-500">
                      {deal.category || 'Studio Offer'} · Code{' '}
                      <span className="font-mono font-semibold text-stone-900">
                        {deal.promoCode}
                      </span>
                    </p>
                    <h2 className="mt-1 text-lg font-bold text-stone-900">{deal.title}</h2>
                    <p className="mt-1.5 text-sm text-stone-600">{deal.description}</p>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onApplyDeal(matchingService, deal.promoCode)}
                      className="flex-1 min-h-[46px] rounded-xl bg-[#D93848] text-white text-sm font-semibold hover:bg-[#BE2B3B] transition-colors inline-flex items-center justify-center gap-2"
                    >
                      <Tag className="w-4 h-4" />
                      Book with Deal
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyCode(deal)}
                      className="min-h-[46px] px-4 rounded-xl border border-stone-200 bg-white text-stone-800 text-sm font-medium hover:bg-stone-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      {copiedId === deal.id ? (
                        <>
                          <Check className="w-4 h-4 text-[#15803D]" />
                          Copied
                        </>
                      ) : (
                        'Copy Code'
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
