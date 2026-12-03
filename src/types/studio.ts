import { Timestamp } from 'firebase/firestore';

export type ServiceCategory =
  | 'Hair'
  | 'Nails'
  | 'Spa & Facial'
  | 'Brows & Lashes'
  | 'Barber'
  | 'Massage'
  | 'Makeup';

export type ServiceLocationType = 'at_business' | 'mobile' | 'both';
export type ClassLocationType = 'at_business' | 'mobile' | 'virtual';
export type ClassCategory =
  | 'Yoga'
  | 'Pilates'
  | 'Cardio'
  | 'Styling Workshop'
  | 'Skincare Class'
  | 'Wellness';

export type ProductCategory = 'Hair Care' | 'Skin Care' | 'Styling' | 'Bath & Body' | 'Tools';
export type AppointmentStatus = 'pending' | 'accepted' | 'completed' | 'cancelled';
export type OrderStatus = 'placed' | 'ready' | 'completed' | 'cancelled';
export type PaymentMethod =
  | 'cash'
  | 'card'
  | 'venmo'
  | 'zelle'
  | 'cashapp'
  | 'check'
  | 'package'
  | 'giftcard'
  | 'unpaid';
export type PackageOrderStatus = 'pending' | 'active' | 'exhausted' | 'cancelled';
export type GiftCardStatus = 'pending' | 'active' | 'redeemed' | 'cancelled';
export type WaitlistWindow = 'any' | 'morning' | 'afternoon' | 'evening';
export type WaitlistStatus = 'waiting' | 'notified' | 'booked' | 'dismissed';
export type NotificationType =
  | 'booking_confirmed'
  | 'reminder'
  | 'rescheduled'
  | 'cancelled'
  | 'order_update'
  | 'deal';

export interface PaymentLinks {
  venmo?: string;
  cashApp?: string;
  zelle?: string;
  squareUrl?: string;
}

export interface ClientIntakeForm {
  hairHistory?: string;
  allergies?: string;
  preferences?: string;
  consentAccepted?: boolean;
  signedAtStr?: string;
}

export interface BusinessConfig {
  id: string;
  name: string;
  tagline: string;
  category: string;
  ownerName: string;
  providers?: string[];
  city: string;
  state: string;
  address: string;
  phone: string;
  email: string;
  bio: string;
  openTime: string;
  closeTime: string;
  slotIntervalMinutes: number;
  bufferMinutes?: number;
  workDays: number[]; // 0=Sun..6=Sat
  cancellationPolicy: string;
  loyaltyPointsPerDollar: number;
  heroImageUrl: string;
  paymentLinks?: PaymentLinks;
  updatedAt?: Timestamp;
}

export interface StudioService {
  id: string;
  name: string;
  category: ServiceCategory;
  description: string;
  durationMinutes: number;
  priceCents: number;
  providerName: string;
  serviceType: ServiceLocationType;
  imageUrl: string;
  active: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StudioClass {
  id: string;
  title: string;
  category: ClassCategory;
  instructorName: string;
  dateStr: string;
  startTime: string;
  durationMinutes: number;
  priceCents: number;
  locationType: ClassLocationType;
  capacity: number;
  bookedCount: number;
  active: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StudioProduct {
  id: string;
  name: string;
  brand: string;
  category: ProductCategory;
  description: string;
  priceCents: number;
  stockCount: number;
  imageUrl: string;
  active: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StudioDeal {
  id: string;
  title: string;
  description: string;
  discountPercent: number;
  promoCode: string;
  category: string;
  validUntilStr: string;
  imageUrl: string;
  active: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  notes: string;
  intakeForm?: ClientIntakeForm;
  loyaltyPoints: number;
  visitCount: number;
  totalSpentCents: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Appointment {
  id: string;
  clientId: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  bookingType: 'service' | 'class';
  serviceId: string;
  serviceIds?: string[];
  serviceName: string;
  providerName: string;
  dateStr: string;
  startTime: string;
  durationMinutes: number;
  priceCents: number;
  discountCents: number;
  pointsRedeemed?: number;
  pointsRefunded?: boolean;
  promoCode: string;
  finalPriceCents: number;
  paymentMethod?: PaymentMethod;
  tipCents?: number;
  packageRedeemedId?: string;
  packageRedeemedTitle?: string;
  giftCardCode?: string;
  giftCardAppliedCents?: number;
  slotLockId?: string;
  recurringGroupId?: string;
  status: AppointmentStatus;
  locationType: ClassLocationType;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface BookedSlot {
  id: string;
  appointmentId: string;
  clientId: string;
  providerName?: string;
  dateStr: string;
  startTime: string;
  durationMinutes: number;
  active: boolean;
  updatedAt?: Timestamp;
}

export interface WaitlistEntry {
  id: string;
  clientId: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  serviceId: string;
  serviceName: string;
  providerName: string;
  dateStr: string;
  preferredWindow: WaitlistWindow;
  notes: string;
  status: WaitlistStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface OrderItem {
  productId: string;
  name: string;
  qty: number;
  priceCents: number;
}

export interface ProductOrder {
  id: string;
  clientId: string;
  clientName: string;
  clientEmail: string;
  items: OrderItem[];
  totalCents: number;
  fulfillmentMethod: 'salon_pickup' | 'local_delivery';
  status: OrderStatus;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StudioNotification {
  id: string;
  recipientId: string;
  title: string;
  body: string;
  type: NotificationType;
  relatedId: string;
  read: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StudioReview {
  id: string;
  clientId: string;
  clientName: string;
  serviceName: string;
  rating: number;
  comment: string;
  visible: boolean;
  ownerReply?: string;
  ownerRepliedAt?: Timestamp;
  createdAt?: Timestamp;
}

export interface BlockedTime {
  id: string;
  providerName?: string;
  dateStr: string;
  startTime: string;
  durationMinutes: number;
  reason: string;
  active: boolean;
  createdAt?: Timestamp;
}

export interface ServicePackage {
  id: string;
  title: string;
  serviceName: string;
  description: string;
  totalSessions: number;
  priceCents: number;
  savingsNote: string;
  active: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ClientPackage {
  id: string;
  clientId: string;
  clientName: string;
  clientEmail: string;
  packageId: string;
  packageTitle: string;
  serviceName: string;
  totalSessions: number;
  remainingSessions: number;
  priceCents: number;
  status: PackageOrderStatus;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface GiftCard {
  id: string;
  code: string;
  purchaserUid: string;
  purchaserName: string;
  recipientName: string;
  recipientEmail: string;
  message: string;
  initialBalanceCents: number;
  balanceCents: number;
  status: GiftCardStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface FormulaLog {
  id: string;
  clientId: string;
  clientName: string;
  appointmentId?: string;
  serviceName: string;
  stylistName: string;
  dateStr: string;
  formulaText: string;
  processingNotes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CommissionConfig {
  defaultRate: number;
  rates: Record<string, number>;
  updatedAt?: Timestamp;
}

export const LOYALTY_CENTS_PER_POINT = 5; // 100 pts = $5.00 off
export const MIN_REDEEMABLE_POINTS = 20; // Minimum $1.00 redemption

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Cash',
  card: 'Card',
  venmo: 'Venmo',
  zelle: 'Zelle',
  cashapp: 'Cash App',
  check: 'Check',
  package: 'Prepaid Package',
  giftcard: 'Gift Card',
  unpaid: 'Unpaid / Studio Pay',
};

export interface AdminRecord {
  id: string;
  email: string;
  role: 'owner' | 'staff';
  addedAt?: Timestamp;
}

export interface CartItem {
  product: StudioProduct;
  qty: number;
}

export const SERVICE_CATEGORIES: ServiceCategory[] = [
  'Hair',
  'Brows & Lashes',
  'Spa & Facial',
  'Nails',
  'Barber',
  'Massage',
  'Makeup',
];

export const CLASS_CATEGORIES: ClassCategory[] = [
  'Yoga',
  'Pilates',
  'Cardio',
  'Styling Workshop',
  'Skincare Class',
  'Wellness',
];

export const PRODUCT_CATEGORIES: ProductCategory[] = [
  'Hair Care',
  'Skin Care',
  'Styling',
  'Bath & Body',
  'Tools',
];

export const STUDIO_ASSETS = {
  heroSalon: '/src/assets/images/salon_hero_editorial_1796169051194.jpg',
  hairStyling: '/src/assets/images/service_hair_styling_1796169051099.jpg',
  spaFacial: '/src/assets/images/service_spa_facial_1796169052834.jpg',
  productShampoo: '/src/assets/images/product_shampoo_set_1796169053200.jpg',
  productMask: '/src/assets/images/product_hair_mask_1796169054329.jpg',
} as const;

export const BOOTSTRAP_OWNER_EMAILS = ['sizemore.adam@gmail.com'];

/**
 * Defensive payload sanitizer synchronized with firebase-blueprint.json maxLength limits.
 */
export function clampStr(val: string | undefined | null, maxLength: number): string {
  return (val ?? '').trim().slice(0, maxLength);
}

export function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return cleaned || `id_${Date.now()}`;
}

export function generateDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return sanitizeId(`${prefix}_${Date.now().toString(36)}_${rand}`);
}

export function buildSlotLockId(providerName: string, dateStr: string, startTime: string): string {
  const prov = (providerName || 'stylist')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 32);
  const dt = dateStr.replace(/[^0-9-]/g, '');
  const tm = startTime.replace(/[^0-9]/g, '');
  return sanitizeId(`lock_${prov || 'stylist'}_${dt}_${tm}`);
}
