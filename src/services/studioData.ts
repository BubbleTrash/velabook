import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  Appointment,
  AppointmentStatus,
  BlockedTime,
  BusinessConfig,
  CartItem,
  ClassLocationType,
  LOYALTY_CENTS_PER_POINT,
  OrderStatus,
  ProductOrder,
  STUDIO_ASSETS,
  StudioClass,
  StudioDeal,
  StudioProduct,
  StudioService,
  clampStr,
  generateDocId,
} from '../types/studio';
import { addDays, formatShortDate, formatTime12h, toDateStr } from '../utils/scheduling';

export const DEFAULT_BUSINESS_CONFIG: BusinessConfig = {
  id: 'main',
  name: 'Maeve & Co. Studio',
  tagline: 'Hair, Skin, Brows & Everyday Wellness',
  category: 'Hair Salon & Day Spa',
  ownerName: 'Jordan Vela',
  providers: ['Jordan Vela'],
  city: 'Austin',
  state: 'TX',
  address: '412 West Oak Lane, Suite 204',
  phone: '(555) 234-8910',
  email: 'hello@maeveandcostudio.com',
  bio: 'An intimate, sunlit boutique studio specializing in dimensional hair color, brow shaping, botanical facials, and restorative scalp care — book online anytime with zero platform fees.',
  openTime: '09:00',
  closeTime: '19:00',
  slotIntervalMinutes: 30,
  bufferMinutes: 15,
  workDays: [1, 2, 3, 4, 5, 6],
  cancellationPolicy: 'Free cancellation or rescheduling up to 12 hours before your appointment.',
  loyaltyPointsPerDollar: 1,
  heroImageUrl: STUDIO_ASSETS.heroSalon,
};

export async function ensureUserProfile(params: {
  uid: string;
  displayName: string;
  email: string;
}): Promise<void> {
  const path = `users/${params.uid}`;
  try {
    const ref = doc(db, 'users', params.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: params.uid,
        displayName: clampStr(params.displayName || 'Valued Client', 100),
        email: clampStr(params.email, 120),
        phone: '',
        notes: '',
        loyaltyPoints: 0,
        visitCount: 0,
        totalSpentCents: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateClientProfile(params: {
  uid: string;
  displayName: string;
  phone: string;
}): Promise<void> {
  const path = `users/${params.uid}`;
  try {
    await updateDoc(doc(db, 'users', params.uid), {
      displayName: clampStr(params.displayName, 100) || 'Client',
      phone: clampStr(params.phone, 30),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateClientCrm(params: {
  uid: string;
  displayName: string;
  phone: string;
  notes: string;
  loyaltyPoints: number;
  visitCount: number;
  totalSpentCents: number;
}): Promise<void> {
  const path = `users/${params.uid}`;
  try {
    await updateDoc(doc(db, 'users', params.uid), {
      displayName: clampStr(params.displayName, 100) || 'Client',
      phone: clampStr(params.phone, 30),
      notes: clampStr(params.notes, 600),
      loyaltyPoints: Math.max(0, Math.round(params.loyaltyPoints)),
      visitCount: Math.max(0, Math.round(params.visitCount)),
      totalSpentCents: Math.max(0, Math.round(params.totalSpentCents)),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveBusinessConfig(
  config: Omit<BusinessConfig, 'id' | 'updatedAt'>
): Promise<void> {
  const path = 'businessConfig/main';
  const owner = clampStr(config.ownerName, 80) || 'Owner';
  const cleanProviders = (config.providers || [owner])
    .map((p) => clampStr(p, 80))
    .filter(Boolean)
    .slice(0, 15);
  if (cleanProviders.length === 0) cleanProviders.push(owner);

  try {
    await setDoc(doc(db, 'businessConfig', 'main'), {
      name: clampStr(config.name, 100) || 'My Studio',
      tagline: clampStr(config.tagline, 180),
      category: clampStr(config.category, 60),
      ownerName: owner,
      providers: cleanProviders,
      city: clampStr(config.city, 80) || 'Austin',
      state: clampStr(config.state, 40) || 'TX',
      address: clampStr(config.address, 160),
      phone: clampStr(config.phone, 30),
      email: clampStr(config.email, 120),
      bio: clampStr(config.bio, 600),
      openTime: config.openTime,
      closeTime: config.closeTime,
      slotIntervalMinutes: Math.max(15, Math.min(120, Math.round(config.slotIntervalMinutes))),
      bufferMinutes: Math.max(0, Math.min(120, Math.round(config.bufferMinutes ?? 0))),
      workDays: config.workDays.length > 0 ? config.workDays.slice(0, 7) : [1, 2, 3, 4, 5],
      cancellationPolicy: clampStr(config.cancellationPolicy, 300),
      loyaltyPointsPerDollar: Math.max(0, Math.min(100, Number(config.loyaltyPointsPerDollar) || 0)),
      heroImageUrl: clampStr(config.heroImageUrl || STUDIO_ASSETS.heroSalon, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function bookServiceAppointment(params: {
  clientId: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  services: StudioService[];
  providerName?: string;
  dateStr: string;
  startTime: string;
  locationType: ClassLocationType;
  promoCode?: string;
  discountPercent?: number;
  pointsToRedeem?: number;
  currentLoyaltyPoints?: number;
  notes?: string;
  studioName: string;
}): Promise<string> {
  const chosen = params.services.slice(0, 10);
  if (chosen.length === 0) throw new Error('At least one service is required.');

  const primary = chosen[0];
  const providerName = clampStr(params.providerName || primary.providerName, 80) || 'Stylist';
  const combinedName = clampStr(chosen.map((s) => s.name).join(' + '), 240);
  const totalDuration = Math.max(
    5,
    Math.min(600, chosen.reduce((sum, s) => sum + Math.round(s.durationMinutes), 0))
  );
  const priceCents = Math.max(
    0,
    Math.min(1000000, chosen.reduce((sum, s) => sum + Math.round(s.priceCents), 0))
  );

  const pct = Math.max(0, Math.min(95, params.discountPercent || 0));
  const promoDiscountCents = Math.round((priceCents * pct) / 100);
  const afterPromoCents = Math.max(0, priceCents - promoDiscountCents);

  const availablePoints = Math.max(0, Math.floor(params.currentLoyaltyPoints || 0));
  const requestedPoints = Math.max(0, Math.min(availablePoints, Math.floor(params.pointsToRedeem || 0)));
  const maxPointsForPrice = Math.floor(afterPromoCents / LOYALTY_CENTS_PER_POINT);
  const pointsRedeemed = Math.min(requestedPoints, maxPointsForPrice);
  const loyaltyDiscountCents = pointsRedeemed * LOYALTY_CENTS_PER_POINT;

  const discountCents = Math.min(priceCents, promoDiscountCents + loyaltyDiscountCents);
  const finalPriceCents = priceCents - discountCents;

  const aptId = generateDocId('apt');
  const clientNotifId = generateDocId('ntf');
  const adminNotifId = generateDocId('ntf');

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'appointments', aptId), {
      clientId: params.clientId,
      clientName: clampStr(params.clientName, 100) || 'Client',
      clientEmail: clampStr(params.clientEmail, 120),
      clientPhone: clampStr(params.clientPhone, 30),
      bookingType: 'service',
      serviceId: primary.id,
      serviceIds: chosen.map((s) => s.id),
      serviceName: combinedName,
      providerName,
      dateStr: params.dateStr,
      startTime: params.startTime,
      durationMinutes: totalDuration,
      priceCents,
      discountCents,
      pointsRedeemed,
      promoCode: clampStr(params.promoCode, 24),
      finalPriceCents,
      status: 'accepted',
      locationType: params.locationType,
      notes: clampStr(params.notes, 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'bookedSlots', aptId), {
      appointmentId: aptId,
      clientId: params.clientId,
      providerName,
      dateStr: params.dateStr,
      startTime: params.startTime,
      durationMinutes: totalDuration,
      active: true,
      updatedAt: serverTimestamp(),
    });

    if (pointsRedeemed > 0) {
      batch.update(doc(db, 'users', params.clientId), {
        loyaltyPoints: availablePoints - pointsRedeemed,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'notifications', clientNotifId), {
      recipientId: params.clientId,
      title: 'Appointment Confirmed',
      body: `Your ${combinedName} is booked for ${formatShortDate(params.dateStr)} at ${formatTime12h(params.startTime)} with ${providerName} at ${params.studioName}.${pointsRedeemed > 0 ? ` (${pointsRedeemed} loyalty pts redeemed)` : ''} See you soon!`,
      type: 'booking_confirmed',
      relatedId: aptId,
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'notifications', adminNotifId), {
      recipientId: 'admin',
      title: 'New Client Booking',
      body: `${params.clientName} booked ${combinedName} with ${providerName} on ${formatShortDate(params.dateStr)} at ${formatTime12h(params.startTime)}.`,
      type: 'booking_confirmed',
      relatedId: aptId,
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return aptId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `appointments/${aptId}`);
  }
}

export async function bookClassReservation(params: {
  clientId: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  studioClass: StudioClass;
  studioName: string;
}): Promise<string> {
  const aptId = generateDocId('cls');
  const clientNotifId = generateDocId('ntf');
  const adminNotifId = generateDocId('ntf');
  const priceCents = Math.max(0, Math.round(params.studioClass.priceCents));

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'appointments', aptId), {
      clientId: params.clientId,
      clientName: clampStr(params.clientName, 100) || 'Client',
      clientEmail: clampStr(params.clientEmail, 120),
      clientPhone: clampStr(params.clientPhone, 30),
      bookingType: 'class',
      serviceId: params.studioClass.id,
      serviceIds: [params.studioClass.id],
      serviceName: clampStr(params.studioClass.title, 240),
      providerName: clampStr(params.studioClass.instructorName, 80),
      dateStr: params.studioClass.dateStr,
      startTime: params.studioClass.startTime,
      durationMinutes: Math.max(10, Math.round(params.studioClass.durationMinutes)),
      priceCents,
      discountCents: 0,
      pointsRedeemed: 0,
      promoCode: '',
      finalPriceCents: priceCents,
      status: 'accepted',
      locationType: params.studioClass.locationType,
      notes: `${params.studioClass.category} class reservation`,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'bookedSlots', aptId), {
      appointmentId: aptId,
      clientId: params.clientId,
      providerName: clampStr(params.studioClass.instructorName, 80),
      dateStr: params.studioClass.dateStr,
      startTime: params.studioClass.startTime,
      durationMinutes: Math.max(10, Math.round(params.studioClass.durationMinutes)),
      active: false,
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'classes', params.studioClass.id), {
      bookedCount: params.studioClass.bookedCount + 1,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'notifications', clientNotifId), {
      recipientId: params.clientId,
      title: 'Class Spot Reserved',
      body: `You're in for ${params.studioClass.title} with ${params.studioClass.instructorName} on ${formatShortDate(params.studioClass.dateStr)} at ${formatTime12h(params.studioClass.startTime)} (${params.studioName}).`,
      type: 'booking_confirmed',
      relatedId: aptId,
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'notifications', adminNotifId), {
      recipientId: 'admin',
      title: 'Class Registration',
      body: `${params.clientName} reserved a spot in ${params.studioClass.title} (${formatShortDate(params.studioClass.dateStr)}).`,
      type: 'booking_confirmed',
      relatedId: aptId,
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return aptId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `appointments/${aptId}`);
  }
}

export async function createWalkInAppointment(params: {
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  services: StudioService[];
  providerName?: string;
  dateStr: string;
  startTime: string;
  notes: string;
}): Promise<string> {
  const chosen = params.services.slice(0, 10);
  if (chosen.length === 0) throw new Error('At least one service is required.');
  const primary = chosen[0];
  const providerName = clampStr(params.providerName || primary.providerName, 80) || 'Stylist';
  const combinedName = clampStr(chosen.map((s) => s.name).join(' + '), 240);
  const totalDuration = Math.max(
    5,
    Math.min(600, chosen.reduce((sum, s) => sum + Math.round(s.durationMinutes), 0))
  );
  const priceCents = Math.max(
    0,
    chosen.reduce((sum, s) => sum + Math.round(s.priceCents), 0)
  );
  const aptId = generateDocId('wlk');

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'appointments', aptId), {
      clientId: 'walk_in',
      clientName: clampStr(params.clientName, 100) || 'Walk-in Guest',
      clientEmail: clampStr(params.clientEmail, 120),
      clientPhone: clampStr(params.clientPhone, 30),
      bookingType: 'service',
      serviceId: primary.id,
      serviceIds: chosen.map((s) => s.id),
      serviceName: combinedName,
      providerName,
      dateStr: params.dateStr,
      startTime: params.startTime,
      durationMinutes: totalDuration,
      priceCents,
      discountCents: 0,
      pointsRedeemed: 0,
      promoCode: '',
      finalPriceCents: priceCents,
      status: 'accepted',
      locationType: 'at_business',
      notes: clampStr(params.notes, 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'bookedSlots', aptId), {
      appointmentId: aptId,
      clientId: 'walk_in',
      providerName,
      dateStr: params.dateStr,
      startTime: params.startTime,
      durationMinutes: totalDuration,
      active: true,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return aptId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `appointments/${aptId}`);
  }
}

export async function rescheduleAppointment(params: {
  appointment: Appointment;
  newDateStr: string;
  newStartTime: string;
  notes: string;
}): Promise<void> {
  const { appointment, newDateStr, newStartTime, notes } = params;
  const notifId = generateDocId('ntf');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'appointments', appointment.id), {
      dateStr: newDateStr,
      startTime: newStartTime,
      notes: clampStr(notes, 400),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'bookedSlots', appointment.id), {
      dateStr: newDateStr,
      startTime: newStartTime,
      active: appointment.bookingType === 'service',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'notifications', notifId), {
      recipientId: appointment.clientId === 'walk_in' ? 'admin' : appointment.clientId,
      title: 'Appointment Rescheduled',
      body: `${appointment.serviceName} moved to ${formatShortDate(newDateStr)} at ${formatTime12h(newStartTime)}.`,
      type: 'rescheduled',
      relatedId: appointment.id,
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `appointments/${appointment.id}`);
  }
}

export async function cancelAppointment(
  appointment: Appointment,
  matchingClass?: StudioClass
): Promise<void> {
  const notifId = generateDocId('ntf');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'appointments', appointment.id), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'bookedSlots', appointment.id), {
      active: false,
      updatedAt: serverTimestamp(),
    });
    if (appointment.bookingType === 'class' && matchingClass && matchingClass.bookedCount > 0) {
      batch.update(doc(db, 'classes', matchingClass.id), {
        bookedCount: matchingClass.bookedCount - 1,
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'notifications', notifId), {
      recipientId: appointment.clientId === 'walk_in' ? 'admin' : appointment.clientId,
      title: 'Appointment Cancelled',
      body: `${appointment.serviceName} on ${formatShortDate(appointment.dateStr)} at ${formatTime12h(appointment.startTime)} has been cancelled.`,
      type: 'cancelled',
      relatedId: appointment.id,
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `appointments/${appointment.id}`);
  }
}

export async function updateAppointmentStatus(params: {
  appointment: Appointment;
  newStatus: AppointmentStatus;
  loyaltyPointsPerDollar: number;
}): Promise<void> {
  const { appointment, newStatus, loyaltyPointsPerDollar } = params;
  const notifId = generateDocId('ntf');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'appointments', appointment.id), {
      status: newStatus,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'bookedSlots', appointment.id), {
      active: newStatus === 'pending' || newStatus === 'accepted',
      updatedAt: serverTimestamp(),
    });

    if (appointment.clientId !== 'walk_in') {
      batch.set(doc(db, 'notifications', notifId), {
        recipientId: appointment.clientId,
        title:
          newStatus === 'completed'
            ? 'Thanks for Visiting!'
            : newStatus === 'accepted'
              ? 'Appointment Accepted'
              : newStatus === 'cancelled'
                ? 'Appointment Cancelled'
                : 'Appointment Updated',
        body:
          newStatus === 'completed'
            ? `Your ${appointment.serviceName} appointment is complete. Loyalty points have been added to your profile!`
            : `Your ${appointment.serviceName} on ${formatShortDate(appointment.dateStr)} is now ${newStatus}.`,
        type: newStatus === 'cancelled' ? 'cancelled' : 'booking_confirmed',
        relatedId: appointment.id,
        read: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    // Award loyalty points and update CRM stats when transitioning to completed
    if (
      newStatus === 'completed' &&
      appointment.status !== 'completed' &&
      appointment.clientId !== 'walk_in'
    ) {
      const userRef = doc(db, 'users', appointment.clientId);
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        const u = userSnap.data();
        const earnedPts = Math.round((appointment.finalPriceCents / 100) * loyaltyPointsPerDollar);
        await updateDoc(userRef, {
          loyaltyPoints: (Number(u.loyaltyPoints) || 0) + earnedPts,
          visitCount: (Number(u.visitCount) || 0) + 1,
          totalSpentCents: (Number(u.totalSpentCents) || 0) + appointment.finalPriceCents,
          updatedAt: serverTimestamp(),
        });
      }
    }

    // If owner cancels an appointment where client redeemed loyalty points, refund them automatically
    if (
      newStatus === 'cancelled' &&
      appointment.status !== 'cancelled' &&
      (appointment.pointsRedeemed || 0) > 0 &&
      appointment.clientId !== 'walk_in'
    ) {
      const userRef = doc(db, 'users', appointment.clientId);
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        const u = userSnap.data();
        await updateDoc(userRef, {
          loyaltyPoints: (Number(u.loyaltyPoints) || 0) + (appointment.pointsRedeemed || 0),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `appointments/${appointment.id}`);
  }
}

export async function placeProductOrder(params: {
  clientId: string;
  clientName: string;
  clientEmail: string;
  cart: CartItem[];
  fulfillmentMethod: 'salon_pickup' | 'local_delivery';
  notes: string;
}): Promise<string> {
  const orderId = generateDocId('ord');
  const clientNotifId = generateDocId('ntf');
  const adminNotifId = generateDocId('ntf');
  const items = params.cart.slice(0, 20).map((c) => ({
    productId: c.product.id,
    name: clampStr(c.product.name, 100),
    qty: Math.max(1, Math.round(c.qty)),
    priceCents: Math.max(0, Math.round(c.product.priceCents)),
  }));
  const totalCents = items.reduce((sum, item) => sum + item.priceCents * item.qty, 0);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'orders', orderId), {
      clientId: params.clientId,
      clientName: clampStr(params.clientName, 100) || 'Client',
      clientEmail: clampStr(params.clientEmail, 120),
      items,
      totalCents,
      fulfillmentMethod: params.fulfillmentMethod,
      status: 'placed',
      notes: clampStr(params.notes, 300),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'notifications', clientNotifId), {
      recipientId: params.clientId,
      title: 'Order Placed',
      body: `We received your product order (${items.length} item${items.length === 1 ? '' : 's'}). We'll notify you as soon as it's ready for ${params.fulfillmentMethod === 'salon_pickup' ? 'studio pickup' : 'local delivery'}.`,
      type: 'order_update',
      relatedId: orderId,
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'notifications', adminNotifId), {
      recipientId: 'admin',
      title: 'New Product Order',
      body: `${params.clientName} placed a product order for $${(totalCents / 100).toFixed(2)}.`,
      type: 'order_update',
      relatedId: orderId,
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return orderId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`);
  }
}

export async function updateOrderStatus(
  order: ProductOrder,
  status: OrderStatus
): Promise<void> {
  const notifId = generateDocId('ntf');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'orders', order.id), {
      status,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'notifications', notifId), {
      recipientId: order.clientId,
      title: status === 'ready' ? 'Order Ready for Pickup' : `Order ${status}`,
      body:
        status === 'ready'
          ? 'Your studio product order is packed and ready at the front desk!'
          : `Your product order status was updated to ${status}.`,
      type: 'order_update',
      relatedId: order.id,
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    // Automatically deduct retail inventory when an order is completed for the first time
    if (status === 'completed' && order.status !== 'completed') {
      for (const item of order.items) {
        const prodRef = doc(db, 'products', item.productId);
        const prodSnap = await getDoc(prodRef);
        if (prodSnap.exists()) {
          const current = Number(prodSnap.data().stockCount) || 0;
          await updateDoc(prodRef, {
            stockCount: Math.max(0, current - item.qty),
            updatedAt: serverTimestamp(),
          });
        }
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function adjustProductStock(productId: string, nextStock: number): Promise<void> {
  const clamped = Math.max(0, Math.min(10000, Math.round(nextStock)));
  try {
    await updateDoc(doc(db, 'products', productId), {
      stockCount: clamped,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `products/${productId}`);
  }
}

export async function sendClientReminderNotification(
  appointment: Appointment,
  studioName: string
): Promise<void> {
  const notifId = generateDocId('rem');
  try {
    await setDoc(doc(db, 'notifications', notifId), {
      recipientId: appointment.clientId === 'walk_in' ? 'admin' : appointment.clientId,
      title: 'Appointment Reminder',
      body: `Your appointment is ${formatShortDate(appointment.dateStr)} at ${formatTime12h(appointment.startTime)} with ${appointment.providerName} at ${studioName}. See you soon!`,
      type: 'reminder',
      relatedId: appointment.id,
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `notifications/${notifId}`);
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), {
      read: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function markAllNotificationsRead(notificationIds: string[]): Promise<void> {
  if (notificationIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const id of notificationIds.slice(0, 50)) {
      batch.update(doc(db, 'notifications', id), {
        read: true,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'notifications');
  }
}

export async function submitReview(params: {
  clientId: string;
  clientName: string;
  serviceName: string;
  rating: number;
  comment: string;
}): Promise<void> {
  const reviewId = generateDocId('rev');
  try {
    await setDoc(doc(db, 'reviews', reviewId), {
      clientId: params.clientId,
      clientName: clampStr(params.clientName, 100) || 'Client',
      serviceName: clampStr(params.serviceName, 120) || 'Studio Visit',
      rating: Math.max(1, Math.min(5, Math.round(params.rating))),
      comment: clampStr(params.comment, 500),
      visible: true,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reviews/${reviewId}`);
  }
}

// =========================================================================
// Business Owner CRUD (Services, Products, Deals, Classes, Blocked Times)
// =========================================================================

export async function saveService(
  service: Omit<StudioService, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId || generateDocId('svc');
  const path = `services/${id}`;
  try {
    const base = {
      name: clampStr(service.name, 100) || 'Service',
      category: service.category,
      description: clampStr(service.description, 400),
      durationMinutes: Math.max(5, Math.min(480, Math.round(service.durationMinutes))),
      priceCents: Math.max(0, Math.min(500000, Math.round(service.priceCents))),
      providerName: clampStr(service.providerName, 80) || 'Owner',
      serviceType: service.serviceType,
      imageUrl: clampStr(service.imageUrl, 300),
      active: Boolean(service.active),
      updatedAt: serverTimestamp(),
    };
    if (existingId) {
      await updateDoc(doc(db, 'services', id), base);
    } else {
      await setDoc(doc(db, 'services', id), { ...base, createdAt: serverTimestamp() });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteService(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'services', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `services/${id}`);
  }
}

export async function saveProduct(
  product: Omit<StudioProduct, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId || generateDocId('prd');
  const path = `products/${id}`;
  try {
    const base = {
      name: clampStr(product.name, 100) || 'Product',
      brand: clampStr(product.brand, 80),
      category: product.category,
      description: clampStr(product.description, 400),
      priceCents: Math.max(0, Math.min(200000, Math.round(product.priceCents))),
      stockCount: Math.max(0, Math.min(10000, Math.round(product.stockCount))),
      imageUrl: clampStr(product.imageUrl, 300),
      active: Boolean(product.active),
      updatedAt: serverTimestamp(),
    };
    if (existingId) {
      await updateDoc(doc(db, 'products', id), base);
    } else {
      await setDoc(doc(db, 'products', id), { ...base, createdAt: serverTimestamp() });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteProduct(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'products', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `products/${id}`);
  }
}

export async function saveDeal(
  deal: Omit<StudioDeal, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId || generateDocId('dl');
  const path = `deals/${id}`;
  try {
    const cleanCode =
      deal.promoCode
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '')
        .slice(0, 24) || 'SAVE20';
    const base = {
      title: clampStr(deal.title, 100) || 'Special Offer',
      description: clampStr(deal.description, 300),
      discountPercent: Math.max(1, Math.min(95, Math.round(deal.discountPercent))),
      promoCode: cleanCode,
      category: clampStr(deal.category, 40),
      validUntilStr: deal.validUntilStr,
      imageUrl: clampStr(deal.imageUrl, 300),
      active: Boolean(deal.active),
      updatedAt: serverTimestamp(),
    };
    if (existingId) {
      await updateDoc(doc(db, 'deals', id), base);
    } else {
      await setDoc(doc(db, 'deals', id), { ...base, createdAt: serverTimestamp() });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteDeal(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'deals', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `deals/${id}`);
  }
}

export async function saveStudioClass(
  studioClass: Omit<StudioClass, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId || generateDocId('cls');
  const path = `classes/${id}`;
  try {
    const base = {
      title: clampStr(studioClass.title, 100) || 'Group Class',
      category: studioClass.category,
      instructorName: clampStr(studioClass.instructorName, 80) || 'Instructor',
      dateStr: studioClass.dateStr,
      startTime: studioClass.startTime,
      durationMinutes: Math.max(10, Math.min(360, Math.round(studioClass.durationMinutes))),
      priceCents: Math.max(0, Math.min(200000, Math.round(studioClass.priceCents))),
      locationType: studioClass.locationType,
      capacity: Math.max(1, Math.min(200, Math.round(studioClass.capacity))),
      bookedCount: Math.max(0, Math.round(studioClass.bookedCount)),
      active: Boolean(studioClass.active),
      updatedAt: serverTimestamp(),
    };
    if (existingId) {
      await updateDoc(doc(db, 'classes', id), base);
    } else {
      await setDoc(doc(db, 'classes', id), { ...base, createdAt: serverTimestamp() });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteStudioClass(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'classes', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `classes/${id}`);
  }
}

export async function saveBlockedTime(
  block: Omit<BlockedTime, 'id' | 'createdAt'>
): Promise<string> {
  const id = generateDocId('blk');
  try {
    await setDoc(doc(db, 'blockedTimes', id), {
      providerName: clampStr(block.providerName || 'All', 80),
      dateStr: block.dateStr,
      startTime: block.startTime,
      durationMinutes: Math.max(15, Math.min(720, Math.round(block.durationMinutes))),
      reason: clampStr(block.reason || 'Personal Block', 120),
      active: true,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `blockedTimes/${id}`);
  }
}

export async function deleteBlockedTime(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'blockedTimes', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `blockedTimes/${id}`);
  }
}

export async function addAdminStaff(uid: string, email: string, role: 'owner' | 'staff'): Promise<void> {
  const cleanUid = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!cleanUid) throw new Error('Please provide a valid user ID.');
  try {
    await setDoc(doc(db, 'admins', cleanUid), {
      email: clampStr(email, 120),
      role,
      addedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `admins/${cleanUid}`);
  }
}

export async function removeAdminStaff(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'admins', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `admins/${uid}`);
  }
}

export async function seedStarterStudioData(ownerDisplayName: string): Promise<void> {
  const todayStr = toDateStr(new Date());
  const nextWeekStr = addDays(todayStr, 30);
  const provider = clampStr(ownerDisplayName || 'Jordan Vela', 80);

  try {
    const batch = writeBatch(db);

    batch.set(doc(db, 'businessConfig', 'main'), {
      name: DEFAULT_BUSINESS_CONFIG.name,
      tagline: DEFAULT_BUSINESS_CONFIG.tagline,
      category: DEFAULT_BUSINESS_CONFIG.category,
      ownerName: provider,
      providers: [provider],
      city: DEFAULT_BUSINESS_CONFIG.city,
      state: DEFAULT_BUSINESS_CONFIG.state,
      address: DEFAULT_BUSINESS_CONFIG.address,
      phone: DEFAULT_BUSINESS_CONFIG.phone,
      email: DEFAULT_BUSINESS_CONFIG.email,
      bio: DEFAULT_BUSINESS_CONFIG.bio,
      openTime: DEFAULT_BUSINESS_CONFIG.openTime,
      closeTime: DEFAULT_BUSINESS_CONFIG.closeTime,
      slotIntervalMinutes: DEFAULT_BUSINESS_CONFIG.slotIntervalMinutes,
      bufferMinutes: 15,
      workDays: DEFAULT_BUSINESS_CONFIG.workDays,
      cancellationPolicy: DEFAULT_BUSINESS_CONFIG.cancellationPolicy,
      loyaltyPointsPerDollar: DEFAULT_BUSINESS_CONFIG.loyaltyPointsPerDollar,
      heroImageUrl: STUDIO_ASSETS.heroSalon,
      updatedAt: serverTimestamp(),
    });

    const starterServices: Omit<StudioService, 'createdAt' | 'updatedAt'>[] = [
      {
        id: 'svc_highlight_blowout',
        name: 'Full Highlight & Blowout',
        category: 'Hair',
        description: 'Custom dimensional foils, gloss toner, botanical wash, and signature bouncy blowout.',
        durationMinutes: 150,
        priceCents: 21500,
        providerName: provider,
        serviceType: 'at_business',
        imageUrl: STUDIO_ASSETS.hairStyling,
        active: true,
      },
      {
        id: 'svc_signature_cut',
        name: 'Mid-Length / Long Haircut & Style',
        category: 'Hair',
        description: 'Precision tailored cut with relaxing scalp massage and polished round-brush finish.',
        durationMinutes: 60,
        priceCents: 8500,
        providerName: provider,
        serviceType: 'both',
        imageUrl: STUDIO_ASSETS.hairStyling,
        active: true,
      },
      {
        id: 'svc_brow_threading',
        name: 'Eyebrow Shaping & Tint',
        category: 'Brows & Lashes',
        description: 'Custom architectural brow mapping, gentle threading or wax, and natural tint.',
        durationMinutes: 30,
        priceCents: 3500,
        providerName: provider,
        serviceType: 'at_business',
        imageUrl: STUDIO_ASSETS.spaFacial,
        active: true,
      },
      {
        id: 'svc_botanical_facial',
        name: 'Hydrating Botanical Glow Facial',
        category: 'Spa & Facial',
        description: 'Deep double cleanse, gentle enzyme exfoliation, lymphatic massage, and calming mask.',
        durationMinutes: 60,
        priceCents: 11500,
        providerName: provider,
        serviceType: 'at_business',
        imageUrl: STUDIO_ASSETS.spaFacial,
        active: true,
      },
      {
        id: 'svc_gel_manicure',
        name: 'Structured Builder Gel Manicure',
        category: 'Nails',
        description: 'Cuticle care, strengthening builder gel overlay, and high-gloss neutral or seasonal shade.',
        durationMinutes: 45,
        priceCents: 6000,
        providerName: provider,
        serviceType: 'at_business',
        imageUrl: '',
        active: true,
      },
      {
        id: 'svc_event_glam',
        name: 'Bridal & Event Makeup (In-Studio or Mobile)',
        category: 'Makeup',
        description: 'Long-wear radiant skin prep and custom soft-glam artistry with individual lashes.',
        durationMinutes: 60,
        priceCents: 12500,
        providerName: provider,
        serviceType: 'both',
        imageUrl: '',
        active: true,
      },
    ];

    for (const s of starterServices) {
      const { id, ...rest } = s;
      batch.set(doc(db, 'services', id), {
        ...rest,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const starterProducts: Omit<StudioProduct, 'createdAt' | 'updatedAt'>[] = [
      {
        id: 'prd_clarifying_shampoo',
        name: 'Botanical Clarifying Shampoo',
        brand: 'Verdant Salon Care',
        category: 'Hair Care',
        description: 'Rosemary, sage, and mint scalp-purifying cleanser for weightless shine. 250ml.',
        priceCents: 2800,
        stockCount: 18,
        imageUrl: STUDIO_ASSETS.productShampoo,
        active: true,
      },
      {
        id: 'prd_nourishing_mask',
        name: 'Revitalize Hair Mask',
        brand: 'Lumin Atelier',
        category: 'Hair Care',
        description: 'Whipped shea and silk-protein restorative treatment mask for dry or color-treated hair.',
        priceCents: 3200,
        stockCount: 14,
        imageUrl: STUDIO_ASSETS.productMask,
        active: true,
      },
      {
        id: 'prd_sea_salt_spray',
        name: 'Wave Sea Salt Hair Spray',
        brand: 'Lumin Atelier',
        category: 'Styling',
        description: 'Effortless coastal texture and natural flexible volume without crunch. 150ml.',
        priceCents: 1800,
        stockCount: 22,
        imageUrl: STUDIO_ASSETS.productMask,
        active: true,
      },
      {
        id: 'prd_hand_cream',
        name: 'Restorative Botanical Hand Cream',
        brand: 'Verdant Salon Care',
        category: 'Bath & Body',
        description: 'Fast-absorbing sweet almond oil and chamomile moisture cream for daily softness.',
        priceCents: 2400,
        stockCount: 16,
        imageUrl: STUDIO_ASSETS.productShampoo,
        active: true,
      },
    ];

    for (const p of starterProducts) {
      const { id, ...rest } = p;
      batch.set(doc(db, 'products', id), {
        ...rest,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const starterDeals: Omit<StudioDeal, 'createdAt' | 'updatedAt'>[] = [
      {
        id: 'dl_new_client',
        title: 'First-Visit Welcome — 20% Off Any Service',
        description: 'Book your first haircut, color, or botanical facial and enjoy 20% off at checkout.',
        discountPercent: 20,
        promoCode: 'WELCOME20',
        category: 'Hair',
        validUntilStr: nextWeekStr,
        imageUrl: STUDIO_ASSETS.hairStyling,
        active: true,
      },
      {
        id: 'dl_brow_glow',
        title: 'Midweek Brow & Facial Refresh — 15% Off',
        description: 'Treat yourself Tuesday through Thursday to our signature brow shaping or glow facial.',
        discountPercent: 15,
        promoCode: 'GLOW15',
        category: 'Spa & Facial',
        validUntilStr: nextWeekStr,
        imageUrl: STUDIO_ASSETS.spaFacial,
        active: true,
      },
    ];

    for (const d of starterDeals) {
      const { id, ...rest } = d;
      batch.set(doc(db, 'deals', id), {
        ...rest,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const starterClasses: Omit<StudioClass, 'createdAt' | 'updatedAt'>[] = [
      {
        id: 'cls_blowout_workshop',
        title: 'At-Home Round-Brush Blowout Workshop',
        category: 'Styling Workshop',
        instructorName: provider,
        dateStr: addDays(todayStr, 2),
        startTime: '17:30',
        durationMinutes: 60,
        priceCents: 3500,
        locationType: 'at_business',
        capacity: 8,
        bookedCount: 2,
        active: true,
      },
      {
        id: 'cls_morning_pilates',
        title: 'Studio Glow Mat Pilates',
        category: 'Pilates',
        instructorName: 'Lisa Calderon',
        dateStr: addDays(todayStr, 1),
        startTime: '09:30',
        durationMinutes: 45,
        priceCents: 2200,
        locationType: 'at_business',
        capacity: 12,
        bookedCount: 5,
        active: true,
      },
      {
        id: 'cls_skincare_virtual',
        title: 'Evening Gua Sha & Barrier Routine (Live)',
        category: 'Skincare Class',
        instructorName: provider,
        dateStr: addDays(todayStr, 3),
        startTime: '18:30',
        durationMinutes: 40,
        priceCents: 1800,
        locationType: 'virtual',
        capacity: 20,
        bookedCount: 6,
        active: true,
      },
    ];

    for (const c of starterClasses) {
      const { id, ...rest } = c;
      batch.set(doc(db, 'classes', id), {
        ...rest,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'seedStarterStudioData');
  }
}
