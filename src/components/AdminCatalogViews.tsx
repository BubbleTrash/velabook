import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Gift,
  Layers,
  Minus,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import {
  CLASS_CATEGORIES,
  ClassCategory,
  ClassLocationType,
  PRODUCT_CATEGORIES,
  ProductCategory,
  SERVICE_CATEGORIES,
  ServiceCategory,
  ServiceLocationType,
  ServicePackage,
  STUDIO_ASSETS,
  StudioClass,
  StudioDeal,
  StudioProduct,
  StudioService,
} from '../types/studio';
import {
  addAdminStaff,
  adjustProductStock,
  deleteClientPackage,
  deleteDeal,
  deleteGiftCard,
  deleteProduct,
  deleteService,
  deleteServicePackage,
  deleteStudioClass,
  issueClientPackage,
  issueGiftCard,
  removeAdminStaff,
  saveBusinessConfig,
  saveDeal,
  saveProduct,
  saveService,
  saveServicePackage,
  saveStudioClass,
  updateClientPackageAdmin,
  updateGiftCardAdmin,
  updateOrderStatus,
} from '../services/studioData';
import {
  addDays,
  formatCurrency,
  formatDuration,
  formatTime12h,
  getStudioProviders,
  toDateStr,
} from '../utils/scheduling';

export const AdminCatalogViews: React.FC<{ mode: 'services' | 'catalog' }> = ({ mode }) => {
  const {
    user,
    businessConfig,
    services,
    classes,
    products,
    deals,
    orders,
    clients,
    servicePackages,
    clientPackages,
    giftCards,
    showToast,
  } = useStudio();
  const todayStr = toDateStr(new Date());

  const studioProviders = useMemo(
    () => getStudioProviders(businessConfig, services),
    [businessConfig, services]
  );

  // Service form + inline edit state
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [svcName, setSvcName] = useState('');
  const [svcCat, setSvcCat] = useState<ServiceCategory>('Hair');
  const [svcDesc, setSvcDesc] = useState('');
  const [svcDur, setSvcDur] = useState(60);
  const [svcPrice, setSvcPrice] = useState('75.00');
  const [svcProvider, setSvcProvider] = useState(businessConfig.ownerName || 'Owner');
  const [svcType, setSvcType] = useState<ServiceLocationType>('at_business');
  const [svcActive, setSvcActive] = useState(true);

  // Class form + inline edit state
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [clsTitle, setClsTitle] = useState('');
  const [clsCat, setClsCat] = useState<ClassCategory>('Styling Workshop');
  const [clsInstructor, setClsInstructor] = useState(businessConfig.ownerName || 'Owner');
  const [clsDate, setClsDate] = useState(addDays(todayStr, 2));
  const [clsTime, setClsTime] = useState('17:00');
  const [clsDur, setClsDur] = useState(60);
  const [clsPrice, setClsPrice] = useState('25.00');
  const [clsFormat, setClsFormat] = useState<ClassLocationType>('at_business');
  const [clsCap, setClsCap] = useState(10);
  const [clsBookedCount, setClsBookedCount] = useState(0);

  // Product form + inline edit state
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [prdName, setPrdName] = useState('');
  const [prdBrand, setPrdBrand] = useState('');
  const [prdCat, setPrdCat] = useState<ProductCategory>('Hair Care');
  const [prdPrice, setPrdPrice] = useState('28.00');
  const [prdStock, setPrdStock] = useState(15);
  const [prdDesc, setPrdDesc] = useState('');
  const [stockBusyId, setStockBusyId] = useState<string | null>(null);

  // Deal form + inline edit state
  const [editingDealId, setEditingDealId] = useState<string | null>(null);
  const [dlTitle, setDlTitle] = useState('');
  const [dlDesc, setDlDesc] = useState('');
  const [dlPct, setDlPct] = useState(15);
  const [dlCode, setDlCode] = useState('SPRING15');
  const [dlCat, setDlCat] = useState('Hair');
  const [dlValidUntil, setDlValidUntil] = useState(addDays(todayStr, 30));

  // Service Package form + inline edit state
  const [editingPkgId, setEditingPkgId] = useState<string | null>(null);
  const [pkgTitle, setPkgTitle] = useState('');
  const [pkgServiceName, setPkgServiceName] = useState('');
  const [pkgSessions, setPkgSessions] = useState(5);
  const [pkgPrice, setPkgPrice] = useState('350.00');
  const [pkgSavings, setPkgSavings] = useState('Save $50');
  const [pkgDesc, setPkgDesc] = useState('');

  // Quick Issue Package to Client state
  const [issuePkgId, setIssuePkgId] = useState('');
  const [issueClientUid, setIssueClientUid] = useState('');
  const [issueWalkInName, setIssueWalkInName] = useState('');

  // Quick Front-Desk Gift Card issue state
  const [adminGcAmount, setAdminGcAmount] = useState('100');
  const [adminGcRecipient, setAdminGcRecipient] = useState('');
  const [adminGcEmail, setAdminGcEmail] = useState('');
  const [adminGcMessage, setAdminGcMessage] = useState('');

  const resetPkgForm = () => {
    setEditingPkgId(null);
    setPkgTitle('');
    setPkgServiceName('');
    setPkgSessions(5);
    setPkgPrice('350.00');
    setPkgSavings('Save $50');
    setPkgDesc('');
  };

  const startEditPkg = (pk: ServicePackage) => {
    setEditingPkgId(pk.id);
    setPkgTitle(pk.title);
    setPkgServiceName(pk.serviceName);
    setPkgSessions(pk.totalSessions);
    setPkgPrice((pk.priceCents / 100).toFixed(2));
    setPkgSavings(pk.savingsNote);
    setPkgDesc(pk.description);
  };

  const resetServiceForm = () => {
    setEditingServiceId(null);
    setSvcName('');
    setSvcCat('Hair');
    setSvcDesc('');
    setSvcDur(60);
    setSvcPrice('75.00');
    setSvcProvider(businessConfig.ownerName || 'Owner');
    setSvcType('at_business');
    setSvcActive(true);
  };

  const startEditService = (svc: StudioService) => {
    setEditingServiceId(svc.id);
    setSvcName(svc.name);
    setSvcCat(svc.category);
    setSvcDesc(svc.description);
    setSvcDur(svc.durationMinutes);
    setSvcPrice((svc.priceCents / 100).toFixed(2));
    setSvcProvider(svc.providerName);
    setSvcType(svc.serviceType);
    setSvcActive(svc.active);
  };

  const resetClassForm = () => {
    setEditingClassId(null);
    setClsTitle('');
    setClsCat('Styling Workshop');
    setClsInstructor(businessConfig.ownerName || 'Owner');
    setClsDate(addDays(todayStr, 2));
    setClsTime('17:00');
    setClsDur(60);
    setClsPrice('25.00');
    setClsFormat('at_business');
    setClsCap(10);
    setClsBookedCount(0);
  };

  const startEditClass = (cls: StudioClass) => {
    setEditingClassId(cls.id);
    setClsTitle(cls.title);
    setClsCat(cls.category);
    setClsInstructor(cls.instructorName);
    setClsDate(cls.dateStr);
    setClsTime(cls.startTime);
    setClsDur(cls.durationMinutes);
    setClsPrice((cls.priceCents / 100).toFixed(2));
    setClsFormat(cls.locationType);
    setClsCap(cls.capacity);
    setClsBookedCount(cls.bookedCount);
  };

  const resetProductForm = () => {
    setEditingProductId(null);
    setPrdName('');
    setPrdBrand('');
    setPrdCat('Hair Care');
    setPrdPrice('28.00');
    setPrdStock(15);
    setPrdDesc('');
  };

  const startEditProduct = (p: StudioProduct) => {
    setEditingProductId(p.id);
    setPrdName(p.name);
    setPrdBrand(p.brand);
    setPrdCat(p.category);
    setPrdPrice((p.priceCents / 100).toFixed(2));
    setPrdStock(p.stockCount);
    setPrdDesc(p.description);
  };

  const resetDealForm = () => {
    setEditingDealId(null);
    setDlTitle('');
    setDlDesc('');
    setDlPct(15);
    setDlCode('SPRING15');
    setDlCat('Hair');
    setDlValidUntil(addDays(todayStr, 30));
  };

  const startEditDeal = (d: StudioDeal) => {
    setEditingDealId(d.id);
    setDlTitle(d.title);
    setDlDesc(d.description);
    setDlPct(d.discountPercent);
    setDlCode(d.promoCode);
    setDlCat(d.category);
    setDlValidUntil(d.validUntilStr);
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveService(
        {
          name: svcName,
          category: svcCat,
          description: svcDesc,
          durationMinutes: svcDur,
          priceCents: Math.round(parseFloat(svcPrice || '0') * 100),
          providerName: svcProvider,
          serviceType: svcType,
          imageUrl: svcCat === 'Spa & Facial' ? STUDIO_ASSETS.spaFacial : STUDIO_ASSETS.hairStyling,
          active: editingServiceId ? svcActive : true,
        },
        editingServiceId || undefined
      );
      showToast(
        editingServiceId ? 'Service updated.' : 'Service added to your booking menu.',
        'success'
      );
      resetServiceForm();
    } catch {
      showToast('Could not save service.', 'error');
    }
  };

  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveStudioClass(
        {
          title: clsTitle,
          category: clsCat,
          instructorName: clsInstructor,
          dateStr: clsDate,
          startTime: clsTime,
          durationMinutes: clsDur,
          priceCents: Math.round(parseFloat(clsPrice || '0') * 100),
          locationType: clsFormat,
          capacity: clsCap,
          bookedCount: editingClassId ? clsBookedCount : 0,
          active: true,
        },
        editingClassId || undefined
      );
      showToast(editingClassId ? 'Class updated.' : 'Group class published.', 'success');
      resetClassForm();
    } catch {
      showToast('Could not save class.', 'error');
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveProduct(
        {
          name: prdName,
          brand: prdBrand,
          category: prdCat,
          description: prdDesc,
          priceCents: Math.round(parseFloat(prdPrice || '0') * 100),
          stockCount: prdStock,
          imageUrl: prdCat === 'Styling' ? STUDIO_ASSETS.productMask : STUDIO_ASSETS.productShampoo,
          active: true,
        },
        editingProductId || undefined
      );
      showToast(editingProductId ? 'Product updated.' : 'Product added to online shop.', 'success');
      resetProductForm();
    } catch {
      showToast('Could not save product.', 'error');
    }
  };

  const handleQuickStock = async (p: StudioProduct, delta: number) => {
    const next = Math.max(0, p.stockCount + delta);
    if (next === p.stockCount) return;
    setStockBusyId(p.id);
    try {
      await adjustProductStock(p.id, next);
    } catch {
      showToast('Could not update stock.', 'error');
    } finally {
      setStockBusyId(null);
    }
  };

  const handleSaveDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveDeal(
        {
          title: dlTitle,
          description: dlDesc,
          discountPercent: dlPct,
          promoCode: dlCode,
          category: dlCat,
          validUntilStr: dlValidUntil,
          imageUrl: STUDIO_ASSETS.hairStyling,
          active: true,
        },
        editingDealId || undefined
      );
      showToast(editingDealId ? 'Deal updated.' : 'Daily deal published!', 'success');
      resetDealForm();
    } catch {
      showToast('Could not save deal.', 'error');
    }
  };

  const handleSavePkg = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveServicePackage(
        {
          title: pkgTitle,
          serviceName: pkgServiceName || services[0]?.name || 'Studio Service',
          description: pkgDesc,
          totalSessions: pkgSessions,
          priceCents: Math.round(parseFloat(pkgPrice || '0') * 100),
          savingsNote: pkgSavings,
          active: true,
        },
        editingPkgId || undefined
      );
      showToast(editingPkgId ? 'Package updated.' : 'Prepaid package published!', 'success');
      resetPkgForm();
    } catch {
      showToast('Could not save prepaid package.', 'error');
    }
  };

  const handleIssuePackageToClient = async (e: React.FormEvent) => {
    e.preventDefault();
    const pkg = servicePackages.find((p) => p.id === (issuePkgId || servicePackages[0]?.id));
    if (!pkg) {
      showToast('Create a service package first.', 'info');
      return;
    }
    const matchedClient = clients.find((c) => c.uid === issueClientUid);
    const clientName = matchedClient ? matchedClient.displayName : issueWalkInName.trim();
    if (!clientName) {
      showToast('Select a client or enter a walk-in name.', 'error');
      return;
    }
    try {
      await issueClientPackage({
        clientId: matchedClient ? matchedClient.uid : 'walk_in',
        clientName,
        clientEmail: matchedClient?.email || '',
        pkg,
        notes: 'Issued at front desk',
      });
      setIssueWalkInName('');
      showToast(`Activated ${pkg.title} (${pkg.totalSessions} visits) for ${clientName}!`, 'success');
    } catch {
      showToast('Could not issue package.', 'error');
    }
  };

  const handleIssueAdminGiftCard = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountCents = Math.round(parseFloat(adminGcAmount || '0') * 100);
    if (amountCents < 500 || amountCents > 100000) {
      showToast('Gift card amount must be between $5 and $1,000.', 'error');
      return;
    }
    try {
      const { code } = await issueGiftCard({
        purchaserUid: user?.uid || 'studio_admin',
        purchaserName: businessConfig.ownerName || 'Studio Front Desk',
        recipientName: adminGcRecipient,
        recipientEmail: adminGcEmail,
        amountCents,
        message: adminGcMessage,
      });
      setAdminGcRecipient('');
      setAdminGcEmail('');
      setAdminGcMessage('');
      showToast(`Active gift card ${code} issued!`, 'success');
    } catch {
      showToast('Could not issue gift card.', 'error');
    }
  };

  if (mode === 'services') {
    return (
      <div className="space-y-8">
        {/* Services Manager */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveService}
            className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-stone-900">
                {editingServiceId ? 'Edit Service' : 'Add Bookable Service'}
              </h2>
              {editingServiceId && (
                <button
                  type="button"
                  onClick={resetServiceForm}
                  className="text-xs text-stone-500 hover:text-stone-900 inline-flex items-center gap-1"
                >
                  <X className="w-3.5 h-3.5" />
                  Cancel Edit
                </button>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Service Name</label>
              <input
                type="text"
                required
                maxLength={100}
                placeholder="e.g. Balayage & Gloss"
                value={svcName}
                onChange={(e) => setSvcName(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Category</label>
                <select
                  value={svcCat}
                  onChange={(e) => setSvcCat(e.target.value as ServiceCategory)}
                  className="w-full min-h-[42px] px-2.5 rounded-xl border border-stone-200 bg-white text-sm"
                >
                  {SERVICE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Location</label>
                <select
                  value={svcType}
                  onChange={(e) => setSvcType(e.target.value as ServiceLocationType)}
                  className="w-full min-h-[42px] px-2.5 rounded-xl border border-stone-200 bg-white text-sm"
                >
                  <option value="at_business">At Studio</option>
                  <option value="mobile">Mobile Only</option>
                  <option value="both">Studio or Mobile</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Price ($)</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  required
                  value={svcPrice}
                  onChange={(e) => setSvcPrice(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Minutes</label>
                <input
                  type="number"
                  min={5}
                  max={480}
                  step={5}
                  required
                  value={svcDur}
                  onChange={(e) => setSvcDur(Number(e.target.value))}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Stylist</label>
                <input
                  type="text"
                  list="studio-providers-datalist"
                  required
                  value={svcProvider}
                  onChange={(e) => setSvcProvider(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm"
                />
                <datalist id="studio-providers-datalist">
                  {studioProviders.map((prov) => (
                    <option key={prov} value={prov} />
                  ))}
                </datalist>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Description</label>
              <textarea
                rows={2}
                maxLength={400}
                value={svcDesc}
                onChange={(e) => setSvcDesc(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full min-h-[44px] rounded-xl bg-[#D93848] text-white text-sm font-semibold hover:bg-[#BE2B3B] inline-flex items-center justify-center gap-1.5"
            >
              {editingServiceId ? <CheckCircle2 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {editingServiceId ? 'Update Service' : 'Save Service'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-stone-200 rounded-2xl divide-y divide-stone-100">
            <div className="p-4 flex items-center justify-between">
              <h2 className="text-sm font-bold text-stone-900">
                Service Menu ({services.length})
              </h2>
            </div>
            {services.map((svc) => (
              <div
                key={svc.id}
                className={`p-4 flex items-center justify-between gap-3 ${
                  editingServiceId === svc.id ? 'bg-[#FFF5F5]' : ''
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-stone-900">
                    {svc.name}{' '}
                    {!svc.active && <span className="text-xs text-stone-400">(Paused)</span>}
                  </p>
                  <p className="text-xs text-stone-500">
                    {svc.category} · {formatDuration(svc.durationMinutes)} ·{' '}
                    <span className="font-mono text-[#15803D] font-semibold">
                      {formatCurrency(svc.priceCents)}
                    </span>{' '}
                    · {svc.providerName}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEditService(svc)}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-stone-200 text-stone-700 hover:bg-stone-50"
                    aria-label={`Edit ${svc.name}`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void saveService({ ...svc, active: !svc.active }, svc.id).then(() =>
                        showToast(svc.active ? 'Service paused' : 'Service activated', 'info')
                      )
                    }
                    className="min-h-[36px] px-2.5 rounded-lg border border-stone-200 text-xs font-medium text-stone-700 hover:bg-stone-50"
                  >
                    {svc.active ? 'Pause' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void deleteService(svc.id).then(() => showToast('Service removed', 'info'))
                    }
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-red-600 hover:bg-red-50"
                    aria-label={`Delete ${svc.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Group Classes & Workshops Manager */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveClass}
            className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-stone-900">
                {editingClassId ? 'Edit Group Class' : 'Schedule Group Class / Workshop'}
              </h2>
              {editingClassId && (
                <button
                  type="button"
                  onClick={resetClassForm}
                  className="text-xs text-stone-500 hover:text-stone-900 inline-flex items-center gap-1"
                >
                  <X className="w-3.5 h-3.5" />
                  Cancel
                </button>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Class Title</label>
              <input
                type="text"
                required
                value={clsTitle}
                onChange={(e) => setClsTitle(e.target.value)}
                placeholder="e.g. Sunday Scalp Yoga & Tea"
                className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Category</label>
                <select
                  value={clsCat}
                  onChange={(e) => setClsCat(e.target.value as ClassCategory)}
                  className="w-full min-h-[42px] px-2.5 rounded-xl border border-stone-200 bg-white text-sm"
                >
                  {CLASS_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Format</label>
                <select
                  value={clsFormat}
                  onChange={(e) => setClsFormat(e.target.value as ClassLocationType)}
                  className="w-full min-h-[42px] px-2.5 rounded-xl border border-stone-200 bg-white text-sm"
                >
                  <option value="at_business">At Studio</option>
                  <option value="virtual">Virtual Live</option>
                  <option value="mobile">Mobile Event</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={clsDate}
                  onChange={(e) => setClsDate(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Start Time</label>
                <input
                  type="time"
                  required
                  value={clsTime}
                  onChange={(e) => setClsTime(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Price ($)</label>
                <input
                  type="number"
                  step="0.01"
                  value={clsPrice}
                  onChange={(e) => setClsPrice(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Mins</label>
                <input
                  type="number"
                  min={15}
                  value={clsDur}
                  onChange={(e) => setClsDur(Number(e.target.value))}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Spots</label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={clsCap}
                  onChange={(e) => setClsCap(Number(e.target.value))}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Instructor</label>
              <input
                type="text"
                required
                value={clsInstructor}
                onChange={(e) => setClsInstructor(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full min-h-[44px] rounded-xl bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800"
            >
              {editingClassId ? 'Update Class' : 'Publish Class'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-stone-200 rounded-2xl divide-y divide-stone-100">
            <div className="p-4">
              <h2 className="text-sm font-bold text-stone-900">
                Scheduled Classes ({classes.length})
              </h2>
            </div>
            {classes.map((cls) => (
              <div
                key={cls.id}
                className={`p-4 flex items-center justify-between gap-3 ${
                  editingClassId === cls.id ? 'bg-[#FFF5F5]' : ''
                }`}
              >
                <div>
                  <p className="text-sm font-semibold text-stone-900">{cls.title}</p>
                  <p className="text-xs text-stone-500 tabular-nums">
                    {cls.dateStr} at {formatTime12h(cls.startTime)} · {cls.bookedCount}/
                    {cls.capacity} booked · {formatCurrency(cls.priceCents)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEditClass(cls)}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-stone-200 text-stone-700 hover:bg-stone-50"
                    aria-label={`Edit ${cls.title}`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void deleteStudioClass(cls.id).then(() => showToast('Class removed', 'info'))
                    }
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-red-600 hover:bg-red-50"
                    aria-label={`Delete ${cls.title}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Retail Orders Fulfillment (Auto Inventory Deduction on Complete) */}
      <section className="bg-white border border-stone-200 rounded-2xl divide-y divide-stone-100">
        <div className="p-5 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-stone-900">
              Client Product Orders ({orders.length})
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Completing an order automatically deducts sold quantities from your shop inventory.
            </p>
          </div>
        </div>
        {orders.length === 0 ? (
          <p className="p-5 text-sm text-stone-500">No product orders placed yet.</p>
        ) : (
          orders.map((ord) => (
            <div
              key={ord.id}
              className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div>
                <p className="text-sm font-bold text-stone-900">
                  {ord.clientName} ·{' '}
                  <span className="font-mono text-[#15803D] tabular-nums">
                    {formatCurrency(ord.totalCents)}
                  </span>
                </p>
                <p className="text-xs text-stone-600 mt-0.5">
                  {ord.items.map((i) => `${i.qty}× ${i.name}`).join(', ')} ·{' '}
                  {ord.fulfillmentMethod === 'salon_pickup' ? 'Pickup' : 'Local Delivery'} · Status:{' '}
                  <span className="font-semibold capitalize text-stone-900">{ord.status}</span>
                </p>
              </div>
              <div className="flex items-center gap-2">
                {ord.status === 'placed' && (
                  <button
                    type="button"
                    onClick={() =>
                      void updateOrderStatus(ord, 'ready').then(() =>
                        showToast('Marked ready & notified client!', 'success')
                      )
                    }
                    className="min-h-[38px] px-3 rounded-lg bg-stone-900 text-white text-xs font-medium"
                  >
                    Mark Ready
                  </button>
                )}
                {(ord.status === 'placed' || ord.status === 'ready') && (
                  <button
                    type="button"
                    onClick={() =>
                      void updateOrderStatus(ord, 'completed').then(() =>
                        showToast('Order completed & inventory deducted!', 'success')
                      )
                    }
                    className="min-h-[38px] px-3 rounded-lg bg-[#15803D] text-white text-xs font-medium"
                  >
                    Complete &amp; Deduct Stock
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </section>

      {/* Products Manager (Inline Edit + Quick Stock Controls) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSaveProduct}
          className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-stone-900">
              {editingProductId ? 'Edit Retail Product' : 'Add Retail Product'}
            </h2>
            {editingProductId && (
              <button
                type="button"
                onClick={resetProductForm}
                className="text-xs text-stone-500 hover:text-stone-900 inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                Cancel
              </button>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">Product Name</label>
            <input
              type="text"
              required
              value={prdName}
              onChange={(e) => setPrdName(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Brand</label>
              <input
                type="text"
                value={prdBrand}
                onChange={(e) => setPrdBrand(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Category</label>
              <select
                value={prdCat}
                onChange={(e) => setPrdCat(e.target.value as ProductCategory)}
                className="w-full min-h-[42px] px-2.5 rounded-xl border border-stone-200 bg-white text-sm"
              >
                {PRODUCT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Price ($)</label>
              <input
                type="number"
                step="0.01"
                required
                value={prdPrice}
                onChange={(e) => setPrdPrice(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Stock Qty</label>
              <input
                type="number"
                min={0}
                value={prdStock}
                onChange={(e) => setPrdStock(Number(e.target.value))}
                className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">Description</label>
            <textarea
              rows={2}
              value={prdDesc}
              onChange={(e) => setPrdDesc(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full min-h-[44px] rounded-xl bg-[#D93848] text-white text-sm font-semibold hover:bg-[#BE2B3B]"
          >
            {editingProductId ? 'Update Product' : 'Add Product'}
          </button>
        </form>

        <div className="lg:col-span-7 bg-white border border-stone-200 rounded-2xl divide-y divide-stone-100">
          <div className="p-4">
            <h2 className="text-sm font-bold text-stone-900">
              Shop Inventory ({products.length})
            </h2>
          </div>
          {products.map((p) => (
            <div
              key={p.id}
              className={`p-4 flex flex-wrap items-center justify-between gap-3 ${
                editingProductId === p.id ? 'bg-[#FFF5F5]' : ''
              }`}
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-stone-900">{p.name}</p>
                <p className="text-xs text-stone-500 tabular-nums">
                  {formatCurrency(p.priceCents)} · {p.category}
                  {p.stockCount <= 3 && (
                    <span className="text-[#D93848] font-medium ml-1.5">
                      ({p.stockCount === 0 ? 'Out of stock' : 'Low stock'})
                    </span>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <div className="inline-flex items-center border border-stone-200 rounded-xl bg-[#FAF9F7]">
                  <button
                    type="button"
                    disabled={stockBusyId === p.id || p.stockCount <= 0}
                    onClick={() => void handleQuickStock(p, -1)}
                    className="min-h-[34px] min-w-[34px] flex items-center justify-center text-stone-700 hover:bg-stone-100 rounded-l-xl disabled:opacity-40"
                    aria-label={`Decrease stock for ${p.name}`}
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-2.5 font-mono text-xs font-semibold text-stone-900 tabular-nums">
                    {p.stockCount}
                  </span>
                  <button
                    type="button"
                    disabled={stockBusyId === p.id}
                    onClick={() => void handleQuickStock(p, 1)}
                    className="min-h-[34px] min-w-[34px] flex items-center justify-center text-stone-700 hover:bg-stone-100 rounded-r-xl disabled:opacity-40"
                    aria-label={`Increase stock for ${p.name}`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => startEditProduct(p)}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-stone-200 text-stone-700 hover:bg-stone-50"
                  aria-label={`Edit ${p.name}`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void deleteProduct(p.id).then(() => showToast('Product deleted', 'info'))
                  }
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-red-600 hover:bg-red-50"
                  aria-label={`Delete ${p.name}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Daily Deals Manager (Inline Edit) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSaveDeal}
          className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-stone-900">
              {editingDealId ? 'Edit Daily Deal' : 'Create Daily Deal / Promo Code'}
            </h2>
            {editingDealId && (
              <button
                type="button"
                onClick={resetDealForm}
                className="text-xs text-stone-500 hover:text-stone-900 inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                Cancel
              </button>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">Deal Headline</label>
            <input
              type="text"
              required
              placeholder="e.g. Spring Brow Microblading Special"
              value={dlTitle}
              onChange={(e) => setDlTitle(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Discount (%)</label>
              <input
                type="number"
                min={1}
                max={95}
                required
                value={dlPct}
                onChange={(e) => setDlPct(Number(e.target.value))}
                className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Promo Code</label>
              <input
                type="text"
                required
                maxLength={24}
                value={dlCode}
                onChange={(e) => setDlCode(e.target.value.toUpperCase())}
                className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm font-mono uppercase"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Category</label>
              <select
                value={dlCat}
                onChange={(e) => setDlCat(e.target.value)}
                className="w-full min-h-[42px] px-2.5 rounded-xl border border-stone-200 bg-white text-sm"
              >
                {SERVICE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Valid Until</label>
              <input
                type="date"
                required
                value={dlValidUntil}
                onChange={(e) => setDlValidUntil(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">Details</label>
            <textarea
              rows={2}
              value={dlDesc}
              onChange={(e) => setDlDesc(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full min-h-[44px] rounded-xl bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800"
          >
            {editingDealId ? 'Update Deal' : 'Publish Deal'}
          </button>
        </form>

        <div className="lg:col-span-7 bg-white border border-stone-200 rounded-2xl divide-y divide-stone-100">
          <div className="p-4">
            <h2 className="text-sm font-bold text-stone-900">Active Deals ({deals.length})</h2>
          </div>
          {deals.map((d) => (
            <div
              key={d.id}
              className={`p-4 flex items-center justify-between gap-3 ${
                editingDealId === d.id ? 'bg-[#FFF5F5]' : ''
              }`}
            >
              <div>
                <p className="text-sm font-semibold text-stone-900">{d.title}</p>
                <p className="text-xs text-stone-500 font-mono">
                  {d.discountPercent}% OFF · {d.promoCode} · Expires {d.validUntilStr}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => startEditDeal(d)}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-stone-200 text-stone-700 hover:bg-stone-50"
                  aria-label={`Edit ${d.title}`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void deleteDeal(d.id).then(() => showToast('Deal removed', 'info'))}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-red-600 hover:bg-red-50"
                  aria-label={`Delete ${d.title}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Prepaid Service Packages Catalog */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={(e) => void handleSavePkg(e)}
          className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-stone-900 inline-flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#D93848]" />
              {editingPkgId ? 'Edit Service Package' : 'Create Prepaid Service Package'}
            </h2>
            {editingPkgId && (
              <button
                type="button"
                onClick={resetPkgForm}
                className="text-xs text-stone-500 hover:text-stone-900 inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                Cancel
              </button>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">Package Name</label>
            <input
              type="text"
              required
              maxLength={100}
              placeholder="e.g. Signature Blowout 5-Pack"
              value={pkgTitle}
              onChange={(e) => setPkgTitle(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">
              Included Service
            </label>
            <input
              type="text"
              list="studio-services-datalist"
              required
              maxLength={120}
              placeholder="e.g. Mid-Length Haircut & Blowout"
              value={pkgServiceName}
              onChange={(e) => setPkgServiceName(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm"
            />
            <datalist id="studio-services-datalist">
              {services.map((s) => (
                <option key={s.id} value={s.name} />
              ))}
            </datalist>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Sessions</label>
              <input
                type="number"
                min={2}
                max={50}
                required
                value={pkgSessions}
                onChange={(e) => setPkgSessions(Number(e.target.value))}
                className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Price ($)</label>
              <input
                type="number"
                step="0.01"
                min={0}
                required
                value={pkgPrice}
                onChange={(e) => setPkgPrice(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Savings Label</label>
              <input
                type="text"
                maxLength={80}
                placeholder="Save $50"
                value={pkgSavings}
                onChange={(e) => setPkgSavings(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">Description</label>
            <textarea
              rows={2}
              maxLength={300}
              value={pkgDesc}
              onChange={(e) => setPkgDesc(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full min-h-[44px] rounded-xl bg-[#D93848] text-white text-sm font-semibold hover:bg-[#BE2B3B]"
          >
            {editingPkgId ? 'Update Package' : 'Publish Package'}
          </button>
        </form>

        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white border border-stone-200 rounded-2xl divide-y divide-stone-100">
            <div className="p-4">
              <h2 className="text-sm font-bold text-stone-900">
                Prepaid Package Offers ({servicePackages.length})
              </h2>
            </div>
            {servicePackages.length === 0 ? (
              <p className="p-4 text-xs text-stone-500">No prepaid packages published yet.</p>
            ) : (
              servicePackages.map((pk) => (
                <div
                  key={pk.id}
                  className={`p-4 flex items-center justify-between gap-3 ${
                    editingPkgId === pk.id ? 'bg-[#FFF5F5]' : ''
                  }`}
                >
                  <div>
                    <p className="text-sm font-semibold text-stone-900">
                      {pk.title}{' '}
                      {pk.savingsNote && (
                        <span className="text-xs font-bold text-[#15803D]">· {pk.savingsNote}</span>
                      )}
                    </p>
                    <p className="text-xs text-stone-500 font-mono tabular-nums">
                      {pk.totalSessions} sessions · {formatCurrency(pk.priceCents)} ·{' '}
                      {pk.serviceName}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditPkg(pk)}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-stone-200 text-stone-700 hover:bg-stone-50"
                      aria-label={`Edit ${pk.title}`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void deleteServicePackage(pk.id).then(() =>
                          showToast('Package removed.', 'info')
                        )
                      }
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-red-600 hover:bg-red-50"
                      aria-label={`Delete ${pk.title}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Issue Package Directly to Client at Front Desk */}
          {servicePackages.length > 0 && (
            <form
              onSubmit={(e) => void handleIssuePackageToClient(e)}
              className="bg-white border border-stone-200 rounded-2xl p-4 space-y-3"
            >
              <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700">
                Sell &amp; Activate Package at Front Desk
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                  value={issuePkgId || servicePackages[0]?.id || ''}
                  onChange={(e) => setIssuePkgId(e.target.value)}
                  className="min-h-[40px] px-2.5 rounded-xl border border-stone-200 bg-white text-xs"
                >
                  {servicePackages.map((pk) => (
                    <option key={pk.id} value={pk.id}>
                      {pk.title} ({pk.totalSessions}×)
                    </option>
                  ))}
                </select>
                <select
                  value={issueClientUid}
                  onChange={(e) => setIssueClientUid(e.target.value)}
                  className="min-h-[40px] px-2.5 rounded-xl border border-stone-200 bg-white text-xs"
                >
                  <option value="">Walk-in / Type Name</option>
                  {clients.map((c) => (
                    <option key={c.uid} value={c.uid}>
                      {c.displayName}
                    </option>
                  ))}
                </select>
                {!issueClientUid ? (
                  <input
                    type="text"
                    placeholder="Client Name"
                    value={issueWalkInName}
                    onChange={(e) => setIssueWalkInName(e.target.value)}
                    className="min-h-[40px] px-3 rounded-xl border border-stone-200 text-xs"
                  />
                ) : (
                  <button
                    type="submit"
                    className="min-h-[40px] px-3 rounded-xl bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800"
                  >
                    Activate Package
                  </button>
                )}
              </div>
              {!issueClientUid && (
                <button
                  type="submit"
                  className="min-h-[40px] px-4 rounded-xl bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800"
                >
                  Activate for Walk-In Client
                </button>
              )}
            </form>
          )}
        </div>
      </section>

      {/* Client Package Balances Ledger */}
      <section className="bg-white border border-stone-200 rounded-2xl divide-y divide-stone-100">
        <div className="p-5 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-stone-900">
              Client Package Balances ({clientPackages.length})
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Confirm payment to activate pending requests, or deduct sessions automatically during Appointment Checkout.
            </p>
          </div>
        </div>
        {clientPackages.length === 0 ? (
          <p className="p-5 text-sm text-stone-500">No client prepaid packages issued yet.</p>
        ) : (
          clientPackages.map((cp) => (
            <div
              key={cp.id}
              className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div>
                <p className="text-sm font-bold text-stone-900">
                  {cp.clientName} — {cp.packageTitle}
                </p>
                <p className="text-xs text-stone-500 mt-0.5 tabular-nums">
                  <span className="font-mono font-bold text-[#15803D]">
                    {cp.remainingSessions} / {cp.totalSessions} sessions left
                  </span>{' '}
                  · {formatCurrency(cp.priceCents)} · Status:{' '}
                  <span className="font-semibold capitalize text-stone-900">{cp.status}</span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {cp.status === 'pending' && (
                  <button
                    type="button"
                    onClick={() =>
                      void updateClientPackageAdmin(cp, { status: 'active' }).then(() =>
                        showToast(`Activated ${cp.packageTitle} for ${cp.clientName}!`, 'success')
                      )
                    }
                    className="min-h-[38px] px-3 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534]"
                  >
                    Confirm Payment &amp; Activate
                  </button>
                )}
                {cp.status === 'active' && (
                  <div className="inline-flex items-center border border-stone-200 rounded-xl bg-[#FAF9F7]">
                    <button
                      type="button"
                      disabled={cp.remainingSessions <= 0}
                      onClick={() =>
                        void updateClientPackageAdmin(cp, {
                          remainingSessions: cp.remainingSessions - 1,
                        })
                      }
                      className="min-h-[34px] min-w-[34px] flex items-center justify-center text-stone-700 hover:bg-stone-100 rounded-l-xl disabled:opacity-40"
                      aria-label="Deduct 1 session"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-2.5 font-mono text-xs font-semibold tabular-nums">
                      {cp.remainingSessions}
                    </span>
                    <button
                      type="button"
                      disabled={cp.remainingSessions >= cp.totalSessions}
                      onClick={() =>
                        void updateClientPackageAdmin(cp, {
                          remainingSessions: cp.remainingSessions + 1,
                        })
                      }
                      className="min-h-[34px] min-w-[34px] flex items-center justify-center text-stone-700 hover:bg-stone-100 rounded-r-xl disabled:opacity-40"
                      aria-label="Add 1 session"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() =>
                    void deleteClientPackage(cp.id).then(() =>
                      showToast('Package record deleted.', 'info')
                    )
                  }
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-red-600 hover:bg-red-50"
                  aria-label="Delete client package"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </section>

      {/* Digital Gift Certificates Manager */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={(e) => void handleIssueAdminGiftCard(e)}
          className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-5 space-y-3.5"
        >
          <h2 className="text-base font-bold text-stone-900 inline-flex items-center gap-2">
            <Gift className="w-4 h-4 text-[#D93848]" />
            Issue Front-Desk Gift Certificate
          </h2>
          <p className="text-xs text-stone-500">
            Instantly creates an active gift code ready to redeem at Checkout.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Value ($)</label>
              <input
                type="number"
                min={5}
                max={1000}
                step="1"
                required
                value={adminGcAmount}
                onChange={(e) => setAdminGcAmount(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">
                Recipient Name
              </label>
              <input
                type="text"
                required
                maxLength={100}
                placeholder="e.g. Emily Rose"
                value={adminGcRecipient}
                onChange={(e) => setAdminGcRecipient(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">
              Recipient Email (optional)
            </label>
            <input
              type="email"
              maxLength={120}
              placeholder="Auto-links to their Profile"
              value={adminGcEmail}
              onChange={(e) => setAdminGcEmail(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">Note</label>
            <input
              type="text"
              maxLength={300}
              placeholder="Happy Mother's Day!"
              value={adminGcMessage}
              onChange={(e) => setAdminGcMessage(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full min-h-[44px] rounded-xl bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800"
          >
            Issue Active Gift Code
          </button>
        </form>

        <div className="lg:col-span-7 bg-white border border-stone-200 rounded-2xl divide-y divide-stone-100">
          <div className="p-4">
            <h2 className="text-sm font-bold text-stone-900">
              Gift Certificates Ledger ({giftCards.length})
            </h2>
          </div>
          {giftCards.length === 0 ? (
            <p className="p-4 text-xs text-stone-500">No gift certificates created yet.</p>
          ) : (
            giftCards.map((gc) => (
              <div
                key={gc.id}
                className="p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-stone-900">{gc.code}</span>
                    <button
                      type="button"
                      onClick={() =>
                        void navigator.clipboard
                          .writeText(gc.code)
                          .then(() => showToast(`Copied ${gc.code}`, 'success'))
                          .catch(() => showToast(gc.code, 'info'))
                      }
                      className="text-xs text-[#D93848] font-semibold hover:underline inline-flex items-center gap-1"
                    >
                      <Copy className="w-3 h-3" />
                      Copy
                    </button>
                  </div>
                  <p className="text-xs text-stone-500 mt-0.5 tabular-nums">
                    For {gc.recipientName} (from {gc.purchaserName}) ·{' '}
                    <span className="font-mono font-bold text-[#15803D]">
                      {formatCurrency(gc.balanceCents)}
                    </span>{' '}
                    / {formatCurrency(gc.initialBalanceCents)} ·{' '}
                    <span className="font-semibold capitalize text-stone-900">{gc.status}</span>
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {gc.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() =>
                        void updateGiftCardAdmin(gc, { status: 'active' }).then(() =>
                          showToast(`Gift certificate ${gc.code} activated!`, 'success')
                        )
                      }
                      className="min-h-[36px] px-3 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534]"
                    >
                      Confirm &amp; Activate
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      void deleteGiftCard(gc.id).then(() =>
                        showToast('Gift certificate deleted.', 'info')
                      )
                    }
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-red-600 hover:bg-red-50"
                    aria-label={`Delete gift certificate ${gc.code}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};

export const AdminSettingsTab: React.FC = () => {
  const { businessConfig, admins, isSeeding, runStarterSeed, showToast } = useStudio();
  const [form, setForm] = useState(businessConfig);
  const [newProviderName, setNewProviderName] = useState('');
  const [saving, setSaving] = useState(false);

  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<'owner' | 'staff'>('owner');

  useEffect(() => {
    setForm({
      ...businessConfig,
      providers:
        businessConfig.providers && businessConfig.providers.length > 0
          ? businessConfig.providers
          : [businessConfig.ownerName || 'Owner'],
      bufferMinutes: businessConfig.bufferMinutes ?? 15,
      paymentLinks: {
        venmo: businessConfig.paymentLinks?.venmo || '',
        cashApp: businessConfig.paymentLinks?.cashApp || '',
        zelle: businessConfig.paymentLinks?.zelle || '',
        squareUrl: businessConfig.paymentLinks?.squareUrl || '',
      },
    });
  }, [businessConfig]);

  const toggleDay = (day: number) => {
    setForm((prev) => {
      const has = prev.workDays.includes(day);
      const next = has ? prev.workDays.filter((d) => d !== day) : [...prev.workDays, day].sort();
      return { ...prev, workDays: next.length > 0 ? next : [day] };
    });
  };

  const addProvider = () => {
    const clean = newProviderName.trim().slice(0, 80);
    if (!clean) return;
    setForm((prev) => {
      const current = prev.providers || [prev.ownerName];
      if (current.includes(clean)) return prev;
      return { ...prev, providers: [...current, clean].slice(0, 15) };
    });
    setNewProviderName('');
  };

  const removeProvider = (name: string) => {
    setForm((prev) => {
      const current = prev.providers || [prev.ownerName];
      if (current.length <= 1) {
        showToast('Keep at least one stylist on the roster.', 'info');
        return prev;
      }
      return { ...prev, providers: current.filter((p) => p !== name) };
    });
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveBusinessConfig({
        name: form.name,
        tagline: form.tagline,
        category: form.category,
        ownerName: form.ownerName,
        providers: form.providers,
        city: form.city,
        state: form.state,
        address: form.address,
        phone: form.phone,
        email: form.email,
        bio: form.bio,
        openTime: form.openTime,
        closeTime: form.closeTime,
        slotIntervalMinutes: form.slotIntervalMinutes,
        bufferMinutes: form.bufferMinutes ?? 0,
        workDays: form.workDays,
        cancellationPolicy: form.cancellationPolicy,
        loyaltyPointsPerDollar: form.loyaltyPointsPerDollar,
        heroImageUrl: form.heroImageUrl,
        paymentLinks: form.paymentLinks,
      });
      showToast('Studio settings saved live!', 'success');
    } catch {
      showToast('Could not save studio settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addAdminStaff(newAdminUid, newAdminEmail, newAdminRole);
      setNewAdminUid('');
      setNewAdminEmail('');
      showToast('Owner/Staff access granted!', 'success');
    } catch {
      showToast('Could not add admin. Verify the User Account ID.', 'error');
    }
  };

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`${label} copied!`, 'success');
    } catch {
      showToast(text, 'info');
    }
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const privacyUrl = `${origin}/?page=privacy`;
  const assetLinksUrl = `${origin}/.well-known/assetlinks.json`;
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const providersList =
    form.providers && form.providers.length > 0 ? form.providers : [form.ownerName || 'Owner'];

  return (
    <div className="space-y-8">
      {/* Shareable Booking Link */}
      <section className="bg-white border border-stone-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-bold text-stone-900">Your Public Client Booking Link</h2>
          <p className="text-xs text-stone-600 mt-0.5 break-all font-mono">{origin}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void copyText(origin, 'Client booking link')}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 inline-flex items-center gap-1.5"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy Booking Link
          </button>
          <button
            type="button"
            disabled={isSeeding}
            onClick={() => void runStarterSeed()}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-stone-200 text-stone-700 text-xs font-medium hover:bg-stone-50 inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {isSeeding ? 'Loading...' : 'Load Starter Menu'}
          </button>
        </div>
      </section>

      {/* Studio Profile, Hours, Buffer & Stylist Roster Form */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-white border border-stone-200 rounded-2xl p-6 space-y-5"
      >
        <h2 className="text-base font-bold text-stone-900">
          Business Profile, Hours &amp; Stylist Roster
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">Studio Name</label>
            <input
              type="text"
              required
              maxLength={100}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">
              Primary Owner / Stylist Name
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={form.ownerName}
              onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">Tagline</label>
            <input
              type="text"
              maxLength={180}
              value={form.tagline}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">
              Business Category
            </label>
            <input
              type="text"
              maxLength={60}
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">Street Address</label>
            <input
              type="text"
              maxLength={160}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-200 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">City</label>
              <input
                type="text"
                required
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full min-h-[44px] px-3 rounded-xl border border-stone-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">State</label>
              <input
                type="text"
                required
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
                className="w-full min-h-[44px] px-3 rounded-xl border border-stone-200 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">Business Phone</label>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">Business Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-200 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-stone-600 mb-1">About the Studio</label>
          <textarea
            rows={3}
            maxLength={600}
            value={form.bio}
            onChange={(e) => setForm({ ...form, bio: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm"
          />
        </div>

        {/* Hours, Slot Interval, Cleanup Buffer, Loyalty Rate */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 border-t border-stone-100">
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">Opens</label>
            <input
              type="time"
              value={form.openTime}
              onChange={(e) => setForm({ ...form, openTime: e.target.value })}
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">Closes</label>
            <input
              type="time"
              value={form.closeTime}
              onChange={(e) => setForm({ ...form, closeTime: e.target.value })}
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">Slot Interval</label>
            <select
              value={form.slotIntervalMinutes}
              onChange={(e) => setForm({ ...form, slotIntervalMinutes: Number(e.target.value) })}
              className="w-full min-h-[44px] px-2.5 rounded-xl border border-stone-200 bg-white text-sm"
            >
              <option value={15}>Every 15m</option>
              <option value={30}>Every 30m</option>
              <option value={45}>Every 45m</option>
              <option value={60}>Every 60m</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">Cleanup Buffer</label>
            <select
              value={form.bufferMinutes ?? 0}
              onChange={(e) => setForm({ ...form, bufferMinutes: Number(e.target.value) })}
              className="w-full min-h-[44px] px-2.5 rounded-xl border border-stone-200 bg-white text-sm"
            >
              <option value={0}>No buffer</option>
              <option value={5}>5 min</option>
              <option value={10}>10 min</option>
              <option value={15}>15 min</option>
              <option value={20}>20 min</option>
              <option value={30}>30 min</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">
              Loyalty Pts / $1
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={form.loyaltyPointsPerDollar}
              onChange={(e) => setForm({ ...form, loyaltyPointsPerDollar: Number(e.target.value) })}
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-200 text-sm font-mono"
            />
          </div>
        </div>

        {/* Multi-Stylist / Providers Roster */}
        <div className="pt-2 border-t border-stone-100 space-y-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#D93848]" />
            <label className="text-xs font-semibold text-stone-800">
              Stylists &amp; Providers (each gets their own availability calendar)
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            {providersList.map((prov) => (
              <span
                key={prov}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-100 text-xs font-medium text-stone-800"
              >
                {prov}
                {providersList.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeProvider(prov)}
                    className="text-stone-400 hover:text-red-600"
                    aria-label={`Remove ${prov}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </span>
            ))}
          </div>
          <div className="flex items-center gap-2 max-w-md">
            <input
              type="text"
              maxLength={80}
              placeholder="Add another stylist (e.g. Elena Rossi)"
              value={newProviderName}
              onChange={(e) => setNewProviderName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addProvider();
                }
              }}
              className="flex-1 min-h-[42px] px-3.5 rounded-xl border border-stone-200 text-sm"
            />
            <button
              type="button"
              onClick={addProvider}
              className="min-h-[42px] px-4 rounded-xl border border-stone-200 bg-white text-stone-800 text-xs font-semibold hover:bg-stone-50"
            >
              Add Stylist
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-stone-600 mb-2">Open Days</label>
          <div className="flex flex-wrap gap-2">
            {dayNames.map((name, idx) => {
              const active = form.workDays.includes(idx);
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => toggleDay(idx)}
                  className={`min-h-[42px] px-4 rounded-xl text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#D93848] text-white'
                      : 'border border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
                  }`}
                >
                  {name}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-stone-600 mb-1">
            Cancellation Policy
          </label>
          <input
            type="text"
            maxLength={300}
            value={form.cancellationPolicy}
            onChange={(e) => setForm({ ...form, cancellationPolicy: e.target.value })}
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-200 text-sm"
          />
        </div>

        {/* Zero-Fee Direct Payment Handles (shown on client Digital Receipts) */}
        <div className="pt-3 border-t border-stone-100 space-y-3">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-800">
              Zero-Fee Direct Payment Handles (Optional)
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              Appear on client digital receipts so they can pay you directly with $0 booking commission.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">
                Venmo Handle
              </label>
              <input
                type="text"
                maxLength={80}
                placeholder="@MaeveStudio"
                value={form.paymentLinks?.venmo || ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    paymentLinks: { ...(form.paymentLinks || {}), venmo: e.target.value },
                  })
                }
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-stone-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">
                Cash App $Cashtag
              </label>
              <input
                type="text"
                maxLength={80}
                placeholder="$MaeveStudio"
                value={form.paymentLinks?.cashApp || ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    paymentLinks: { ...(form.paymentLinks || {}), cashApp: e.target.value },
                  })
                }
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-stone-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">
                Zelle Email or Phone
              </label>
              <input
                type="text"
                maxLength={120}
                placeholder="hello@maeveandcostudio.com"
                value={form.paymentLinks?.zelle || ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    paymentLinks: { ...(form.paymentLinks || {}), zelle: e.target.value },
                  })
                }
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-stone-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">
                Square / Card Checkout URL
              </label>
              <input
                type="url"
                maxLength={240}
                placeholder="https://square.link/u/..."
                value={form.paymentLinks?.squareUrl || ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    paymentLinks: { ...(form.paymentLinks || {}), squareUrl: e.target.value },
                  })
                }
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-stone-200 text-sm"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="min-h-[46px] px-6 rounded-xl bg-[#D93848] text-white text-sm font-semibold hover:bg-[#BE2B3B] disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Studio Profile'}
          </button>
        </div>
      </form>

      {/* Owner & Staff Access Manager */}
      <section className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-[#D93848] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-bold text-stone-900">Co-Owner &amp; Staff Access</h2>
            <p className="text-xs text-stone-600 mt-0.5">
              Have your mom sign in with Google, tap &ldquo;Copy Account ID&rdquo; on her Profile
              tab, and paste it below to give her full Studio Pro owner access on her phone.
            </p>
          </div>
        </div>

        <form onSubmit={handleAddAdmin} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            type="text"
            required
            placeholder="User Account ID (UID)"
            value={newAdminUid}
            onChange={(e) => setNewAdminUid(e.target.value)}
            className="min-h-[44px] px-3 rounded-xl border border-stone-200 text-sm font-mono"
          />
          <input
            type="email"
            required
            placeholder="Email address"
            value={newAdminEmail}
            onChange={(e) => setNewAdminEmail(e.target.value)}
            className="min-h-[44px] px-3 rounded-xl border border-stone-200 text-sm"
          />
          <select
            value={newAdminRole}
            onChange={(e) => setNewAdminRole(e.target.value as 'owner' | 'staff')}
            className="min-h-[44px] px-3 rounded-xl border border-stone-200 bg-white text-sm"
          >
            <option value="owner">Co-Owner</option>
            <option value="staff">Staff Stylist</option>
          </select>
          <button
            type="submit"
            className="min-h-[44px] rounded-xl bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800"
          >
            Grant Access
          </button>
        </form>

        {admins.length > 0 && (
          <div className="divide-y divide-stone-100 pt-2">
            {admins.map((adm) => (
              <div key={adm.id} className="py-2.5 flex items-center justify-between text-sm">
                <div>
                  <span className="font-medium text-stone-900">{adm.email}</span>
                  <span className="text-xs text-stone-500 ml-2 capitalize">({adm.role})</span>
                </div>
                <button
                  type="button"
                  onClick={() => void removeAdminStaff(adm.id)}
                  className="text-xs text-red-600 hover:underline"
                >
                  Revoke
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Google Play Store Publishing Readiness */}
      <section className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <Smartphone className="w-5 h-5 text-[#15803D] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-bold text-stone-900">
              Google Play Publishing Readiness (Android TWA)
            </h2>
            <p className="text-xs text-stone-600 mt-0.5">
              VelaBook is pre-configured with a Trusted Web Activity manifest, maskable Android
              icons, Digital Asset Links, and a public Privacy Policy for your personal Google Play
              Console account.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl bg-[#FAF9F7] border border-stone-200 p-3.5 space-y-1.5">
            <p className="font-semibold text-stone-900">Privacy Policy URL (Required by Play)</p>
            <p className="font-mono text-stone-600 break-all">{privacyUrl}</p>
            <button
              type="button"
              onClick={() => void copyText(privacyUrl, 'Privacy Policy URL')}
              className="text-[#D93848] font-semibold inline-flex items-center gap-1 hover:underline"
            >
              <Copy className="w-3 h-3" />
              Copy Privacy URL
            </button>
          </div>
          <div className="rounded-xl bg-[#FAF9F7] border border-stone-200 p-3.5 space-y-1.5">
            <p className="font-semibold text-stone-900">Digital Asset Links Endpoint</p>
            <p className="font-mono text-stone-600 break-all">{assetLinksUrl}</p>
            <button
              type="button"
              onClick={() => void copyText(assetLinksUrl, 'Asset Links URL')}
              className="text-[#D93848] font-semibold inline-flex items-center gap-1 hover:underline"
            >
              <Copy className="w-3 h-3" />
              Copy Asset Links URL
            </button>
          </div>
        </div>

        <div className="text-xs text-stone-600 space-y-1 bg-stone-50 rounded-xl p-4">
          <p className="font-semibold text-stone-900">Android Package ID: com.velabook.studio</p>
          <p>
            See <span className="font-mono text-stone-900">GOOGLE_PLAY_PUBLISH.md</span> in your
            project root for exact commands to generate the signed <span className="font-mono">.aab</span>{' '}
            via Bubblewrap or PWABuilder and paste your Play App Signing SHA-256 fingerprint into{' '}
            <span className="font-mono">public/.well-known/assetlinks.json</span>.
          </p>
        </div>
      </section>
    </div>
  );
};
