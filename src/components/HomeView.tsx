import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Clock,
  MapPin,
  Phone,
  ShoppingBag,
  Star,
  Tag,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import {
  SERVICE_CATEGORIES,
  ServiceCategory,
  STUDIO_ASSETS,
  StudioDeal,
  StudioService,
} from '../types/studio';
import { submitReview } from '../services/studioData';
import { formatCurrency, formatDuration, formatTime12h } from '../utils/scheduling';
import { MediaImage } from './MediaImage';
import { PWAInstallButton } from './PWAControls';

interface HomeViewProps {
  onBookService: (service?: StudioService, promoCode?: string) => void;
  onOpenShop: () => void;
  onOpenDeals: () => void;
  onOpenClasses: () => void;
  onOpenAdmin: () => void;
  onOpenPrivacy: () => void;
  onOpenTerms: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  onBookService,
  onOpenShop,
  onOpenDeals,
  onOpenClasses,
  onOpenAdmin,
  onOpenPrivacy,
  onOpenTerms,
}) => {
  const {
    user,
    isAdmin,
    studioInitialized,
    isSeeding,
    businessConfig,
    services,
    products,
    deals,
    classes,
    reviews,
    addToCart,
    signInWithGoogle,
    showToast,
    runStarterSeed,
  } = useStudio();

  const [selectedCategory, setSelectedCategory] = useState<ServiceCategory | 'All'>('All');
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewServiceName, setReviewServiceName] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const activeServices = useMemo(() => services.filter((s) => s.active), [services]);
  const activeProducts = useMemo(() => products.filter((p) => p.active), [products]);
  const activeDeals = useMemo(() => deals.filter((d) => d.active), [deals]);
  const activeClasses = useMemo(() => classes.filter((c) => c.active), [classes]);

  const filteredServices = useMemo(() => {
    if (selectedCategory === 'All') return activeServices;
    return activeServices.filter((s) => s.category === selectedCategory);
  }, [activeServices, selectedCategory]);

  const visibleReviews = useMemo(() => reviews.filter((r) => r.visible), [reviews]);

  const averageRating = useMemo(() => {
    if (visibleReviews.length === 0) return '5.0';
    const avg = visibleReviews.reduce((sum, r) => sum + r.rating, 0) / visibleReviews.length;
    return avg.toFixed(1);
  }, [visibleReviews]);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      await signInWithGoogle();
      return;
    }
    if (!reviewComment.trim()) return;
    setSubmittingReview(true);
    try {
      await submitReview({
        clientId: user.uid,
        clientName: user.displayName || 'Valued Client',
        serviceName: reviewServiceName || activeServices[0]?.name || 'Studio Visit',
        rating: reviewRating,
        comment: reviewComment.trim(),
      });
      setReviewComment('');
      setShowReviewForm(false);
      showToast('Thank you for sharing your review!', 'success');
    } catch {
      showToast('Unable to post review right now.', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleDealBook = (deal: StudioDeal) => {
    const matched =
      activeServices.find((s) => s.category === deal.category) || activeServices[0];
    onBookService(matched, deal.promoCode);
  };

  return (
    <div className="space-y-12 pb-8">
      {/* First-Time Owner Prompt if catalog is empty */}
      {isAdmin && !studioInitialized && (
        <section className="bg-white border border-stone-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-stone-900">
              Welcome to Your Free Studio Platform
            </h2>
            <p className="text-sm text-stone-600 mt-1">
              Load our editable starter salon services, retail products, deals, and classes in one click—or customize everything inside Studio Pro.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isSeeding}
              onClick={() => void runStarterSeed()}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#D93848] text-white text-sm font-medium hover:bg-[#BE2B3B] disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              {isSeeding ? 'Loading Studio...' : 'Load Starter Studio'}
            </button>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-stone-200 bg-white text-stone-800 text-sm font-medium hover:bg-stone-50 transition-colors whitespace-nowrap"
            >
              Open Studio Pro
            </button>
          </div>
        </section>
      )}

      {/* Editorial 2-Column Split Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
        <div className="lg:col-span-6 bg-white border border-stone-200 rounded-3xl p-6 sm:p-8 lg:p-10 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-stone-500">
              {businessConfig.category} · {businessConfig.city}, {businessConfig.state}
            </p>
            <h1 className="mt-3 text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-stone-900 leading-[1.12]">
              {businessConfig.name}
            </h1>
            <p className="mt-3 text-base text-stone-600 leading-relaxed max-w-xl">
              {businessConfig.bio}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-stone-600">
              <span className="inline-flex items-center gap-1.5 font-medium text-stone-900 tabular-nums">
                <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                {averageRating}
                <span className="text-stone-500 font-normal">
                  ({visibleReviews.length} {visibleReviews.length === 1 ? 'review' : 'reviews'})
                </span>
              </span>
              <span aria-hidden="true" className="text-stone-300">
                ·
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-stone-400" />
                {businessConfig.address}
              </span>
              {businessConfig.phone && (
                <>
                  <span aria-hidden="true" className="text-stone-300">
                    ·
                  </span>
                  <a
                    href={`tel:${businessConfig.phone}`}
                    className="inline-flex items-center gap-1.5 hover:text-stone-900 transition-colors"
                  >
                    <Phone className="w-4 h-4 text-stone-400" />
                    {businessConfig.phone}
                  </a>
                </>
              )}
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onBookService(activeServices[0])}
              className="min-h-[48px] px-6 py-3 rounded-xl bg-[#D93848] text-white text-sm font-semibold hover:bg-[#BE2B3B] active:scale-[0.98] transition-all inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Calendar className="w-4 h-4" />
              Book Appointment
            </button>
            <button
              type="button"
              onClick={onOpenClasses}
              className="min-h-[48px] px-5 py-3 rounded-xl border border-stone-200 bg-white text-stone-800 text-sm font-medium hover:bg-stone-50 transition-colors whitespace-nowrap"
            >
              Browse Classes ({activeClasses.length})
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="min-h-[48px] px-5 py-3 rounded-xl bg-stone-900 text-white text-sm font-medium hover:bg-stone-800 transition-colors whitespace-nowrap"
              >
                Studio Pro Dashboard
              </button>
            )}
          </div>
        </div>

        <div className="lg:col-span-6 relative rounded-3xl overflow-hidden border border-stone-200 min-h-[260px] lg:min-h-[380px]">
          <MediaImage
            src={businessConfig.heroImageUrl || STUDIO_ASSETS.heroSalon}
            alt={`${businessConfig.name} studio interior`}
            fallbackLabel={businessConfig.name}
            className="w-full h-full object-cover lg:h-full"
          />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent p-6 text-white">
            <p className="text-xs font-medium text-white/85">
              Open {formatTime12h(businessConfig.openTime)} – {formatTime12h(businessConfig.closeTime)}
            </p>
            <p className="text-base font-semibold mt-0.5">{businessConfig.tagline}</p>
          </div>
        </div>
      </section>

      {/* Full-Width 4-Column Studio Facts Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-stone-500">Studio Hours</p>
          <p className="mt-1.5 text-base font-semibold text-stone-900 tabular-nums">
            {formatTime12h(businessConfig.openTime)} – {formatTime12h(businessConfig.closeTime)}
          </p>
          <p className="mt-1 text-xs text-stone-500">Instant online confirmation</p>
        </div>
        <div className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-stone-500">Services Menu</p>
          <p className="mt-1.5 text-base font-semibold text-stone-900 tabular-nums">
            {activeServices.length} Bookable Services
          </p>
          <p className="mt-1 text-xs text-stone-500">In-studio &amp; mobile options</p>
        </div>
        <div className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-stone-500">Loyalty Rewards</p>
          <p className="mt-1.5 text-base font-semibold text-stone-900 tabular-nums">
            {businessConfig.loyaltyPointsPerDollar} pt / $1 spent
          </p>
          <p className="mt-1 text-xs text-stone-500">Redeem toward future visits</p>
        </div>
        <div className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-stone-500">Cancellation Policy</p>
          <p className="mt-1.5 text-sm font-semibold text-stone-900 line-clamp-2">
            Flexible Rescheduling
          </p>
          <p className="mt-1 text-xs text-stone-500 line-clamp-1">
            {businessConfig.cancellationPolicy}
          </p>
        </div>
      </section>

      {/* Install PWA Card when eligible */}
      <PWAInstallButton variant="card" />

      {/* Bookable Services Menu */}
      <section id="services-menu" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-stone-900">
              Services &amp; Treatments
            </h2>
            <p className="text-sm text-stone-600 mt-1">
              Select a treatment to view open times and reserve instantly.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onBookService(activeServices[0])}
            className="text-sm font-medium text-[#D93848] hover:text-[#BE2B3B] inline-flex items-center gap-1 self-start sm:self-auto whitespace-nowrap"
          >
            View full calendar
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => setSelectedCategory('All')}
            className={`min-h-[40px] px-4 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              selectedCategory === 'All'
                ? 'bg-stone-900 text-white'
                : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-50'
            }`}
          >
            All Services
          </button>
          {SERVICE_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === cat
                  ? 'bg-stone-900 text-white'
                  : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-50'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {filteredServices.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center">
            <p className="text-sm font-medium text-stone-800">
              No services listed in this category yet.
            </p>
            <p className="text-xs text-stone-500 mt-1">
              Try another category or sign in as the studio owner to add services.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredServices.map((service) => (
              <article
                key={service.id}
                className="bg-white border border-stone-200 rounded-2xl p-5 flex items-start justify-between gap-4 hover:border-stone-300 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-stone-500">
                    {service.category} · {formatDuration(service.durationMinutes)} ·{' '}
                    {service.serviceType === 'mobile'
                      ? 'Mobile service'
                      : service.serviceType === 'both'
                        ? 'In-studio or mobile'
                        : 'At studio'}
                  </p>
                  <h3 className="mt-1 text-base font-semibold text-stone-900">
                    {service.name}
                  </h3>
                  {service.description && (
                    <p className="mt-1.5 text-sm text-stone-600 line-clamp-2">
                      {service.description}
                    </p>
                  )}
                  <div className="mt-3 flex items-center gap-3 text-sm">
                    <span className="font-mono font-semibold text-[#15803D] tabular-nums">
                      {formatCurrency(service.priceCents)}
                    </span>
                    <span aria-hidden="true" className="text-stone-300">
                      ·
                    </span>
                    <span className="text-xs text-stone-500">with {service.providerName}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onBookService(service)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#D93848] text-white text-sm font-medium hover:bg-[#BE2B3B] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 self-center"
                >
                  Book
                </button>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Daily Deals Spotlight */}
      {activeDeals.length > 0 && (
        <section className="space-y-5">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-stone-900">
                Daily Deals &amp; Offers
              </h2>
              <p className="text-sm text-stone-600 mt-1">
                Apply a seasonal promotion directly to your next studio appointment.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenDeals}
              className="text-sm font-medium text-[#D93848] hover:text-[#BE2B3B] inline-flex items-center gap-1 whitespace-nowrap"
            >
              All deals
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {activeDeals.slice(0, 2).map((deal) => (
              <article
                key={deal.id}
                className="bg-white border border-stone-200 rounded-2xl overflow-hidden flex flex-col"
              >
                <div className="relative h-48 overflow-hidden">
                  <MediaImage
                    src={deal.imageUrl || STUDIO_ASSETS.spaFacial}
                    alt={deal.title}
                    fallbackLabel={deal.title}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/25 to-transparent p-4 flex items-end justify-between">
                    <span className="text-white font-mono text-sm font-semibold tabular-nums">
                      {deal.discountPercent}% OFF · Code {deal.promoCode}
                    </span>
                  </div>
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <h3 className="text-base font-semibold text-stone-900">{deal.title}</h3>
                    <p className="text-sm text-stone-600 mt-1">{deal.description}</p>
                    <p className="text-xs text-stone-500 mt-2">
                      {deal.category || 'All services'} · Valid through {deal.validUntilStr}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDealBook(deal)}
                    className="w-full min-h-[44px] rounded-xl bg-stone-900 text-white text-sm font-medium hover:bg-stone-800 transition-colors inline-flex items-center justify-center gap-2"
                  >
                    <Tag className="w-4 h-4" />
                    Book with {deal.promoCode}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Retail Product Shop Preview */}
      {activeProducts.length > 0 && (
        <section className="space-y-5">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-stone-900">
                Shop Studio Favorites
              </h2>
              <p className="text-sm text-stone-600 mt-1">
                Salon-grade hair and skin essentials ready for pickup at your visit.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenShop}
              className="text-sm font-medium text-[#D93848] hover:text-[#BE2B3B] inline-flex items-center gap-1 whitespace-nowrap"
            >
              Shop all
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {activeProducts.slice(0, 4).map((product) => (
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
                    <p className="text-xs text-stone-500">{product.brand || product.category}</p>
                    <h3 className="text-sm font-semibold text-stone-900 mt-0.5 line-clamp-2">
                      {product.name}
                    </h3>
                    <p className="mt-1.5 font-mono text-sm font-semibold text-stone-900 tabular-nums">
                      {formatCurrency(product.priceCents)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={product.stockCount <= 0}
                    onClick={() => addToCart(product)}
                    className="w-full min-h-[42px] rounded-xl border border-stone-200 bg-white text-stone-900 text-xs font-semibold hover:bg-stone-900 hover:text-white hover:border-stone-900 disabled:opacity-40 transition-colors inline-flex items-center justify-center gap-1.5"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    {product.stockCount > 0 ? 'Add to Bag' : 'Out of Stock'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Client Reviews Section */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-stone-900">Client Reviews</h2>
            <p className="text-sm text-stone-600 mt-1">
              {averageRating} average across {visibleReviews.length} verified studio{' '}
              {visibleReviews.length === 1 ? 'review' : 'reviews'}.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowReviewForm((prev) => !prev)}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-stone-200 bg-white text-stone-800 text-sm font-medium hover:bg-stone-50 transition-colors self-start sm:self-auto whitespace-nowrap"
          >
            {showReviewForm ? 'Cancel' : 'Write a Review'}
          </button>
        </div>

        {showReviewForm && (
          <form
            onSubmit={handleReviewSubmit}
            className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center gap-4">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1.5">Rating</label>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setReviewRating(star)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center"
                      aria-label={`Rate ${star} out of 5`}
                    >
                      <Star
                        className={`w-6 h-6 ${
                          star <= reviewRating
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-stone-300'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex-1 min-w-[200px]">
                <label className="block text-xs font-medium text-stone-600 mb-1.5">
                  Service Received
                </label>
                <select
                  value={reviewServiceName}
                  onChange={(e) => setReviewServiceName(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-stone-200 bg-white px-3 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#D93848]/20 focus:border-[#D93848]"
                >
                  {activeServices.map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                  {activeServices.length === 0 && <option value="Studio Visit">Studio Visit</option>}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1.5">
                Your Experience
              </label>
              <textarea
                rows={3}
                maxLength={500}
                required
                placeholder="Share how your visit went..."
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#D93848]/20 focus:border-[#D93848]"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submittingReview}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#D93848] text-white text-sm font-medium hover:bg-[#BE2B3B] disabled:opacity-60 transition-colors"
              >
                {user
                  ? submittingReview
                    ? 'Submitting...'
                    : 'Post Review'
                  : 'Sign in with Google to Post'}
              </button>
            </div>
          </form>
        )}

        {visibleReviews.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-2xl p-6 text-center text-sm text-stone-600">
            Be the first client to leave a review for {businessConfig.name}.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {visibleReviews.slice(0, 6).map((rev) => (
              <article
                key={rev.id}
                className="bg-white border border-stone-200 rounded-2xl p-5 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-0.5">
                    {Array.from({ length: 5 }).map((_, idx) => (
                      <Star
                        key={idx}
                        className={`w-3.5 h-3.5 ${
                          idx < rev.rating ? 'fill-amber-400 text-amber-400' : 'text-stone-200'
                        }`}
                      />
                    ))}
                  </div>
                  <p className="mt-2.5 text-sm text-stone-700 leading-relaxed">{rev.comment}</p>
                  {rev.ownerReply && (
                    <div className="mt-3 rounded-xl bg-[#FAF9F7] border border-stone-200 p-3">
                      <p className="text-[11px] font-semibold text-stone-900">
                        Response from {businessConfig.name}
                      </p>
                      <p className="mt-1 text-xs text-stone-600 leading-relaxed">
                        {rev.ownerReply}
                      </p>
                    </div>
                  )}
                </div>
                <p className="text-xs text-stone-500">
                  <span className="font-medium text-stone-900">{rev.clientName}</span> ·{' '}
                  {rev.serviceName}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Studio Hours & Policy Footer Block */}
      <section className="border-t border-stone-200 pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-stone-500">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-stone-400" />
          <span>
            {businessConfig.name} · {businessConfig.address}, {businessConfig.city},{' '}
            {businessConfig.state}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <button type="button" onClick={onOpenPrivacy} className="hover:text-stone-900 underline">
            Privacy Policy
          </button>
          <span aria-hidden="true">·</span>
          <button type="button" onClick={onOpenTerms} className="hover:text-stone-900 underline">
            Terms
          </button>
          <span aria-hidden="true">·</span>
          <span>Powered by VelaBook — $0/month direct studio booking</span>
        </div>
      </section>
    </div>
  );
};
