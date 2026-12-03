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
export type NotificationType =
  | 'booking_confirmed'
  | 'reminder'
  | 'rescheduled'
  | 'cancelled'
  | 'order_update'
  | 'deal';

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
  promoCode: string;
  finalPriceCents: number;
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

export const LOYALTY_CENTS_PER_POINT = 5; // 100 pts = $5.00 off
export const MIN_REDEEMABLE_POINTS = 20; // Minimum $1.00 redemption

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

export const BOOTSTRAP_OWNER_EMAILS = [
  'sizemore.adam@gmail.com',
];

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
