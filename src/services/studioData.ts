import {
  deleteDoc,
  doc,
  getDoc,
  runTransaction,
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
  ClientIntakeForm,
  ClientPackage,
  CommissionConfig,
  FormulaLog,
  GiftCard,
  GiftCardStatus,
  LOYALTY_CENTS_PER_POINT,
  OrderStatus,
  PackageOrderStatus,
  PaymentMethod,
  ProductOrder,
  STUDIO_ASSETS,
  ServicePackage,
  StudioClass,
  StudioDeal,
  StudioProduct,
  StudioService,
  WaitlistEntry,
  WaitlistStatus,
  WaitlistWindow,
  buildSlotLockId,
  clampStr,
  generateDocId,
} from '../types/studio';
import {
  addDays,
  formatShortDate,
  formatTime12h,
  generateGiftCardCode,
  toDateStr,
} from '../utils/scheduling';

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
  paymentLinks: {
    venmo: '',
    cashApp: '',
    zelle: '',
    squareUrl: '',
  },
};

function sanitizeIntakeForm(form: ClientIntakeForm): ClientIntakeForm {
  return {
    hairHistory: clampStr(form.hairHistory, 500),
    allergies: clampStr(form.allergies, 400),
    preferences: clampStr(form.preferences, 400),
    consentAccepted: Boolean(form.consentAccepted),
    signedAtStr: form.consentAccepted
      ? clampStr(form.signedAtStr || toDateStr(new Date()), 20)
      : '',
  };
}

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
  intakeForm?: ClientIntakeForm;
}): Promise<void> {
  const path = `users/${params.uid}`;
  try {
    const payload: Record<string, unknown> = {
      displayName: clampStr(params.displayName, 100) || 'Client',
      phone: clampStr(params.phone, 30),
      updatedAt: serverTimestamp(),
    };
    if (params.intakeForm) {
      payload.intakeForm = sanitizeIntakeForm(params.intakeForm);
    }
    await updateDoc(doc(db, 'users', params.uid), payload);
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

  const paymentLinks = {
    venmo: clampStr(config.paymentLinks?.venmo, 80),
    cashApp: clampStr(config.paymentLinks?.cashApp, 80),
    zelle: clampStr(config.paymentLinks?.zelle, 120),
    squareUrl: clampStr(config.paymentLinks?.squareUrl, 240),
  };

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
      paymentLinks,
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

  const aptId = generateDocId('apt');
  const clientNotifId = generateDocId('ntf');
  const adminNotifId = generateDocId('ntf');
  const slotLockId = buildSlotLockId(providerName, params.dateStr, params.startTime);

  try {
    await runTransaction(db, async (tx) => {
      const lockRef = doc(db, 'slotLocks', slotLockId);
      const lockSnap = await tx.get(lockRef);
      if (lockSnap.exists() && lockSnap.data().active === true) {
        throw new Error('SLOT_TAKEN');
      }

      let livePoints = Math.max(0, Math.floor(params.currentLoyaltyPoints || 0));
      const userRef = doc(db, 'users', params.clientId);
      if ((params.pointsToRedeem || 0) > 0) {
        const userSnap = await tx.get(userRef);
        if (userSnap.exists()) {
          livePoints = Math.max(0, Math.floor(Number(userSnap.data().loyaltyPoints) || 0));
        } else {
          livePoints = 0;
        }
      }

      const requestedPoints = Math.max(0, Math.min(livePoints, Math.floor(params.pointsToRedeem || 0)));
      const maxPointsForPrice = Math.floor(afterPromoCents / LOYALTY_CENTS_PER_POINT);
      const pointsRedeemed = Math.min(requestedPoints, maxPointsForPrice);
      const loyaltyDiscountCents = pointsRedeemed * LOYALTY_CENTS_PER_POINT;

      const discountCents = Math.min(priceCents, promoDiscountCents + loyaltyDiscountCents);
      const finalPriceCents = priceCents - discountCents;

      tx.set(lockRef, {
        appointmentId: aptId,
        clientId: params.clientId,
        providerName,
        dateStr: params.dateStr,
        startTime: params.startTime,
        active: true,
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'appointments', aptId), {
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
        pointsRefunded: false,
        promoCode: clampStr(params.promoCode, 24),
        finalPriceCents,
        paymentMethod: 'unpaid',
        tipCents: 0,
        slotLockId,
        status: 'accepted',
        locationType: params.locationType,
        notes: clampStr(params.notes, 400),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'bookedSlots', aptId), {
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
        tx.update(userRef, {
          loyaltyPoints: livePoints - pointsRedeemed,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(doc(db, 'notifications', clientNotifId), {
        recipientId: params.clientId,
        title: 'Appointment Confirmed',
        body: `Your ${combinedName} is booked for ${formatShortDate(params.dateStr)} at ${formatTime12h(params.startTime)} with ${providerName} at ${params.studioName}.${pointsRedeemed > 0 ? ` (${pointsRedeemed} loyalty pts redeemed)` : ''} See you soon!`,
        type: 'booking_confirmed',
        relatedId: aptId,
        read: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'notifications', adminNotifId), {
        recipientId: 'admin',
        title: 'New Client Booking',
        body: `${params.clientName} booked ${combinedName} with ${providerName} on ${formatShortDate(params.dateStr)} at ${formatTime12h(params.startTime)}.`,
        type: 'booking_confirmed',
        relatedId: aptId,
        read: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    return aptId;
  } catch (err) {
    if (err instanceof Error && err.message === 'SLOT_TAKEN') {
      throw err;
    }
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
      pointsRefunded: false,
      promoCode: '',
      finalPriceCents: priceCents,
      paymentMethod: 'unpaid',
      tipCents: 0,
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
  clientId?: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  services: StudioService[];
  providerName?: string;
  dateStr: string;
  startTime: string;
  notes: string;
  repeatEveryWeeks?: number;
  repeatCount?: number;
}): Promise<{ ids: string[]; count: number }> {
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
  const clientId = params.clientId && params.clientId.trim() ? params.clientId.trim() : 'walk_in';

  const everyWeeks = Math.max(0, Math.min(12, Math.round(params.repeatEveryWeeks || 0)));
  const count = everyWeeks > 0 ? Math.max(1, Math.min(6, Math.round(params.repeatCount || 1))) : 1;
  const recurringGroupId = count > 1 ? generateDocId('rec') : '';

  const occurrences = Array.from({ length: count }, (_, idx) => {
    const occDate = idx === 0 ? params.dateStr : addDays(params.dateStr, idx * everyWeeks * 7);
    const aptId = generateDocId('wlk');
    const slotLockId = buildSlotLockId(providerName, occDate, params.startTime);
    return { aptId, occDate, slotLockId };
  });

  try {
    await runTransaction(db, async (tx) => {
      // Read all target locks first before any writes
      for (const occ of occurrences) {
        const lockSnap = await tx.get(doc(db, 'slotLocks', occ.slotLockId));
        if (lockSnap.exists() && lockSnap.data().active === true) {
          throw new Error(`SLOT_TAKEN:${occ.occDate}`);
        }
      }

      for (const occ of occurrences) {
        tx.set(doc(db, 'slotLocks', occ.slotLockId), {
          appointmentId: occ.aptId,
          clientId,
          providerName,
          dateStr: occ.occDate,
          startTime: params.startTime,
          active: true,
          updatedAt: serverTimestamp(),
        });

        const aptPayload: Record<string, unknown> = {
          clientId,
          clientName: clampStr(params.clientName, 100) || 'Walk-in Guest',
          clientEmail: clampStr(params.clientEmail, 120),
          clientPhone: clampStr(params.clientPhone, 30),
          bookingType: 'service',
          serviceId: primary.id,
          serviceIds: chosen.map((s) => s.id),
          serviceName: combinedName,
          providerName,
          dateStr: occ.occDate,
          startTime: params.startTime,
          durationMinutes: totalDuration,
          priceCents,
          discountCents: 0,
          pointsRedeemed: 0,
          pointsRefunded: false,
          promoCode: '',
          finalPriceCents: priceCents,
          paymentMethod: 'unpaid',
          tipCents: 0,
          slotLockId: occ.slotLockId,
          status: 'accepted',
          locationType: 'at_business',
          notes: clampStr(params.notes, 400),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (recurringGroupId) {
          aptPayload.recurringGroupId = recurringGroupId;
        }

        tx.set(doc(db, 'appointments', occ.aptId), aptPayload);

        tx.set(doc(db, 'bookedSlots', occ.aptId), {
          appointmentId: occ.aptId,
          clientId,
          providerName,
          dateStr: occ.occDate,
          startTime: params.startTime,
          durationMinutes: totalDuration,
          active: true,
          updatedAt: serverTimestamp(),
        });
      }
    });

    return { ids: occurrences.map((o) => o.aptId), count };
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('SLOT_TAKEN')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, `appointments/${occurrences[0].aptId}`);
  }
}

export async function rescheduleAppointment(params: {
  appointment: Appointment;
  newDateStr: string;
  newStartTime: string;
  notes: string;
}): Promise<void> {
  const { appointment, newDateStr, newStartTime, notes } = params;
  const clientNotifId = generateDocId('ntf');
  const adminNotifId = generateDocId('ntf');
  const oldLockId =
    appointment.slotLockId ||
    buildSlotLockId(appointment.providerName, appointment.dateStr, appointment.startTime);
  const newLockId = buildSlotLockId(appointment.providerName, newDateStr, newStartTime);

  try {
    await runTransaction(db, async (tx) => {
      const oldLockRef = doc(db, 'slotLocks', oldLockId);
      const newLockRef = doc(db, 'slotLocks', newLockId);

      let oldLockSnap = null;
      let newLockSnap = null;

      if (appointment.bookingType === 'service') {
        newLockSnap = await tx.get(newLockRef);
        if (oldLockId !== newLockId) {
          oldLockSnap = await tx.get(oldLockRef);
          if (newLockSnap.exists() && newLockSnap.data().active === true) {
            throw new Error('SLOT_TAKEN');
          }
        }
      }

      if (appointment.bookingType === 'service') {
        if (
          oldLockId !== newLockId &&
          oldLockSnap &&
          oldLockSnap.exists() &&
          oldLockSnap.data().active === true &&
          oldLockSnap.data().appointmentId === appointment.id
        ) {
          tx.update(oldLockRef, {
            active: false,
            updatedAt: serverTimestamp(),
          });
        }

        if (
          oldLockId !== newLockId ||
          !newLockSnap?.exists() ||
          newLockSnap.data().active !== true
        ) {
          tx.set(newLockRef, {
            appointmentId: appointment.id,
            clientId: appointment.clientId,
            providerName: appointment.providerName,
            dateStr: newDateStr,
            startTime: newStartTime,
            active: true,
            updatedAt: serverTimestamp(),
          });
        }
      }

      tx.update(doc(db, 'appointments', appointment.id), {
        dateStr: newDateStr,
        startTime: newStartTime,
        notes: clampStr(notes, 400),
        slotLockId: appointment.bookingType === 'service' ? newLockId : appointment.slotLockId || '',
        updatedAt: serverTimestamp(),
      });

      tx.update(doc(db, 'bookedSlots', appointment.id), {
        dateStr: newDateStr,
        startTime: newStartTime,
        active: appointment.bookingType === 'service',
        updatedAt: serverTimestamp(),
      });

      if (appointment.clientId !== 'walk_in') {
        tx.set(doc(db, 'notifications', clientNotifId), {
          recipientId: appointment.clientId,
          title: 'Appointment Rescheduled',
          body: `${appointment.serviceName} moved to ${formatShortDate(newDateStr)} at ${formatTime12h(newStartTime)}.`,
          type: 'rescheduled',
          relatedId: appointment.id,
          read: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(doc(db, 'notifications', adminNotifId), {
        recipientId: 'admin',
        title: 'Appointment Rescheduled',
        body: `${appointment.clientName} moved ${appointment.serviceName} from ${formatShortDate(appointment.dateStr)} ${formatTime12h(appointment.startTime)} to ${formatShortDate(newDateStr)} at ${formatTime12h(newStartTime)}.`,
        type: 'rescheduled',
        relatedId: appointment.id,
        read: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'SLOT_TAKEN') {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `appointments/${appointment.id}`);
  }
}

export async function cancelAppointment(
  appointment: Appointment,
  matchingClass?: StudioClass
): Promise<void> {
  const clientNotifId = generateDocId('ntf');
  const adminNotifId = generateDocId('ntf');
  const lockId =
    appointment.slotLockId ||
    buildSlotLockId(appointment.providerName, appointment.dateStr, appointment.startTime);

  try {
    await runTransaction(db, async (tx) => {
      const lockRef = doc(db, 'slotLocks', lockId);
      const lockSnap = appointment.bookingType === 'service' ? await tx.get(lockRef) : null;

      if (
        lockSnap &&
        lockSnap.exists() &&
        lockSnap.data().active === true &&
        lockSnap.data().appointmentId === appointment.id
      ) {
        tx.update(lockRef, {
          active: false,
          updatedAt: serverTimestamp(),
        });
      }

      tx.update(doc(db, 'appointments', appointment.id), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });

      tx.update(doc(db, 'bookedSlots', appointment.id), {
        active: false,
        updatedAt: serverTimestamp(),
      });

      if (appointment.bookingType === 'class' && matchingClass && matchingClass.bookedCount > 0) {
        tx.update(doc(db, 'classes', matchingClass.id), {
          bookedCount: matchingClass.bookedCount - 1,
          updatedAt: serverTimestamp(),
        });
      }

      if (appointment.clientId !== 'walk_in') {
        tx.set(doc(db, 'notifications', clientNotifId), {
          recipientId: appointment.clientId,
          title: 'Appointment Cancelled',
          body: `${appointment.serviceName} on ${formatShortDate(appointment.dateStr)} at ${formatTime12h(appointment.startTime)} has been cancelled.`,
          type: 'cancelled',
          relatedId: appointment.id,
          read: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const ptsNote =
        (appointment.pointsRedeemed || 0) > 0 && !appointment.pointsRefunded
          ? ` (${appointment.pointsRedeemed} redeemed pts eligible for 1-tap refund in Schedule.)`
          : '';
      tx.set(doc(db, 'notifications', adminNotifId), {
        recipientId: 'admin',
        title: 'Client Cancelled Booking',
        body: `${appointment.clientName} cancelled ${appointment.serviceName} on ${formatShortDate(appointment.dateStr)} at ${formatTime12h(appointment.startTime)}.${ptsNote}`,
        type: 'cancelled',
        relatedId: appointment.id,
        read: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `appointments/${appointment.id}`);
  }
}

export async function updateAppointmentStatus(params: {
  appointment: Appointment;
  newStatus: AppointmentStatus;
  loyaltyPointsPerDollar: number;
  paymentMethod?: PaymentMethod;
  tipCents?: number;
  clientPackageId?: string;
  giftCardId?: string;
  giftCardApplyCents?: number;
}): Promise<{
  packageRedeemedTitle?: string;
  giftCardCode?: string;
  giftCardAppliedCents?: number;
}> {
  const {
    appointment,
    newStatus,
    loyaltyPointsPerDollar,
    paymentMethod,
    tipCents,
    clientPackageId,
    giftCardId,
    giftCardApplyCents,
  } = params;
  const notifId = generateDocId('ntf');
  const lockId =
    appointment.slotLockId ||
    buildSlotLockId(appointment.providerName, appointment.dateStr, appointment.startTime);

  const shouldAwardCompletion =
    newStatus === 'completed' &&
    appointment.status !== 'completed' &&
    appointment.clientId !== 'walk_in';

  const shouldAutoRefundPoints =
    newStatus === 'cancelled' &&
    appointment.status !== 'cancelled' &&
    (appointment.pointsRedeemed || 0) > 0 &&
    !appointment.pointsRefunded &&
    appointment.clientId !== 'walk_in';

  const shouldRedeemPackage =
    newStatus === 'completed' &&
    appointment.status !== 'completed' &&
    Boolean(clientPackageId);

  const shouldRedeemGiftCard =
    newStatus === 'completed' &&
    appointment.status !== 'completed' &&
    Boolean(giftCardId) &&
    (giftCardApplyCents || 0) > 0;

  let redeemedResult: {
    packageRedeemedTitle?: string;
    giftCardCode?: string;
    giftCardAppliedCents?: number;
  } = {};

  try {
    await runTransaction(db, async (tx) => {
      // ALL READS STRICTLY BEFORE ANY WRITES
      const lockRef = doc(db, 'slotLocks', lockId);
      const lockSnap =
        appointment.bookingType === 'service' &&
        (newStatus === 'completed' || newStatus === 'cancelled')
          ? await tx.get(lockRef)
          : null;

      const userRef = doc(db, 'users', appointment.clientId);
      const userSnap =
        shouldAwardCompletion || shouldAutoRefundPoints ? await tx.get(userRef) : null;

      const pkgRef = clientPackageId ? doc(db, 'clientPackages', clientPackageId) : null;
      const pkgSnap = shouldRedeemPackage && pkgRef ? await tx.get(pkgRef) : null;

      const gcRef = giftCardId ? doc(db, 'giftCards', giftCardId) : null;
      const gcSnap = shouldRedeemGiftCard && gcRef ? await tx.get(gcRef) : null;

      let appliedPkgTitle = '';
      let appliedGcCode = '';
      let appliedGcCents = 0;

      if (shouldRedeemPackage && pkgRef && pkgSnap?.exists()) {
        const pkgData = pkgSnap.data();
        const rem = Math.max(0, Number(pkgData.remainingSessions) || 0);
        if (pkgData.status !== 'active' || rem <= 0) {
          throw new Error('PACKAGE_EXHAUSTED');
        }
        const nextRem = rem - 1;
        appliedPkgTitle = clampStr(String(pkgData.packageTitle || 'Service Package'), 120);
        tx.update(pkgRef, {
          remainingSessions: nextRem,
          status: nextRem === 0 ? 'exhausted' : 'active',
          updatedAt: serverTimestamp(),
        });
      }

      if (shouldRedeemGiftCard && gcRef && gcSnap?.exists()) {
        const gcData = gcSnap.data();
        const bal = Math.max(0, Number(gcData.balanceCents) || 0);
        if (gcData.status !== 'active' || bal <= 0) {
          throw new Error('GIFTCARD_UNAVAILABLE');
        }
        appliedGcCents = Math.min(bal, Math.max(0, Math.round(giftCardApplyCents || 0)));
        appliedGcCode = clampStr(String(gcData.code || ''), 32);
        if (appliedGcCents > 0) {
          const nextBal = bal - appliedGcCents;
          tx.update(gcRef, {
            balanceCents: nextBal,
            status: nextBal === 0 ? 'redeemed' : 'active',
            updatedAt: serverTimestamp(),
          });
        }
      }

      if (
        lockSnap &&
        lockSnap.exists() &&
        lockSnap.data().active === true &&
        lockSnap.data().appointmentId === appointment.id
      ) {
        tx.update(lockRef, {
          active: false,
          updatedAt: serverTimestamp(),
        });
      }

      const aptUpdates: Record<string, unknown> = {
        status: newStatus,
        updatedAt: serverTimestamp(),
      };
      if (paymentMethod !== undefined) {
        aptUpdates.paymentMethod = paymentMethod;
      }
      if (tipCents !== undefined) {
        aptUpdates.tipCents = Math.max(0, Math.min(500000, Math.round(tipCents)));
      }
      if (appliedPkgTitle && clientPackageId) {
        aptUpdates.packageRedeemedId = clientPackageId;
        aptUpdates.packageRedeemedTitle = appliedPkgTitle;
        redeemedResult.packageRedeemedTitle = appliedPkgTitle;
      }
      if (appliedGcCents > 0 && appliedGcCode) {
        aptUpdates.giftCardCode = appliedGcCode;
        aptUpdates.giftCardAppliedCents = appliedGcCents;
        redeemedResult.giftCardCode = appliedGcCode;
        redeemedResult.giftCardAppliedCents = appliedGcCents;
      }
      if (shouldAutoRefundPoints && userSnap?.exists()) {
        aptUpdates.pointsRefunded = true;
      }

      tx.update(doc(db, 'appointments', appointment.id), aptUpdates);

      tx.update(doc(db, 'bookedSlots', appointment.id), {
        active:
          appointment.bookingType === 'service' &&
          (newStatus === 'pending' || newStatus === 'accepted'),
        updatedAt: serverTimestamp(),
      });

      if (shouldAwardCompletion && userSnap?.exists()) {
        const u = userSnap.data();
        const earnedPts = Math.round((appointment.finalPriceCents / 100) * loyaltyPointsPerDollar);
        tx.update(userRef, {
          loyaltyPoints: (Number(u.loyaltyPoints) || 0) + earnedPts,
          visitCount: (Number(u.visitCount) || 0) + 1,
          totalSpentCents: (Number(u.totalSpentCents) || 0) + appointment.finalPriceCents,
          updatedAt: serverTimestamp(),
        });
      }

      if (shouldAutoRefundPoints && userSnap?.exists()) {
        const u = userSnap.data();
        tx.update(userRef, {
          loyaltyPoints: (Number(u.loyaltyPoints) || 0) + (appointment.pointsRedeemed || 0),
          updatedAt: serverTimestamp(),
        });
      }

      if (appointment.clientId !== 'walk_in') {
        const earnedPts = Math.round((appointment.finalPriceCents / 100) * loyaltyPointsPerDollar);
        const creditNote = appliedPkgTitle
          ? ` (1 session deducted from ${appliedPkgTitle})`
          : appliedGcCents > 0
            ? ` ($${(appliedGcCents / 100).toFixed(2)} applied from gift card ${appliedGcCode})`
            : '';
        tx.set(doc(db, 'notifications', notifId), {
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
              ? `Your ${appointment.serviceName} appointment is complete.${creditNote}${earnedPts > 0 ? ` +${earnedPts} loyalty points added!` : ''}`
              : newStatus === 'cancelled' && shouldAutoRefundPoints
                ? `Your ${appointment.serviceName} on ${formatShortDate(appointment.dateStr)} was cancelled and ${appointment.pointsRedeemed} loyalty points were refunded.`
                : `Your ${appointment.serviceName} on ${formatShortDate(appointment.dateStr)} is now ${newStatus}.`,
          type: newStatus === 'cancelled' ? 'cancelled' : 'booking_confirmed',
          relatedId: appointment.id,
          read: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });

    return redeemedResult;
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message === 'PACKAGE_EXHAUSTED' || err.message === 'GIFTCARD_UNAVAILABLE')
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `appointments/${appointment.id}`);
  }
}

export async function refundAppointmentPoints(appointment: Appointment): Promise<void> {
  const pts = Math.max(0, Math.round(appointment.pointsRedeemed || 0));
  if (pts <= 0 || appointment.pointsRefunded || appointment.clientId === 'walk_in') {
    return;
  }
  const notifId = generateDocId('ntf');
  try {
    await runTransaction(db, async (tx) => {
      const aptRef = doc(db, 'appointments', appointment.id);
      const userRef = doc(db, 'users', appointment.clientId);
      const [aptSnap, userSnap] = await Promise.all([tx.get(aptRef), tx.get(userRef)]);
      if (!aptSnap.exists() || aptSnap.data().pointsRefunded === true) {
        return;
      }

      tx.update(aptRef, {
        pointsRefunded: true,
        updatedAt: serverTimestamp(),
      });

      if (userSnap.exists()) {
        const currentPts = Number(userSnap.data().loyaltyPoints) || 0;
        tx.update(userRef, {
          loyaltyPoints: currentPts + pts,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(doc(db, 'notifications', notifId), {
        recipientId: appointment.clientId,
        title: 'Loyalty Points Refunded',
        body: `${pts} loyalty points from your cancelled ${appointment.serviceName} appointment have been returned to your account.`,
        type: 'booking_confirmed',
        relatedId: appointment.id,
        read: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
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

export async function cancelProductOrder(order: ProductOrder): Promise<void> {
  if (order.status !== 'placed') return;
  const adminNotifId = generateDocId('ntf');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'orders', order.id), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'notifications', adminNotifId), {
      recipientId: 'admin',
      title: 'Product Order Cancelled',
      body: `${order.clientName} cancelled their $${(order.totalCents / 100).toFixed(2)} product order.`,
      type: 'cancelled',
      relatedId: order.id,
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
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

// =========================================================================
// Waitlist Management
// =========================================================================

export async function joinWaitlist(params: {
  clientId: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  serviceId: string;
  serviceName: string;
  providerName: string;
  dateStr: string;
  preferredWindow: WaitlistWindow;
  notes?: string;
}): Promise<string> {
  const waitlistId = generateDocId('wtl');
  const adminNotifId = generateDocId('ntf');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'waitlist', waitlistId), {
      clientId: params.clientId,
      clientName: clampStr(params.clientName, 100) || 'Client',
      clientEmail: clampStr(params.clientEmail, 120),
      clientPhone: clampStr(params.clientPhone, 30),
      serviceId: params.serviceId,
      serviceName: clampStr(params.serviceName, 240) || 'Service',
      providerName: clampStr(params.providerName, 80) || 'Stylist',
      dateStr: params.dateStr,
      preferredWindow: params.preferredWindow,
      notes: clampStr(params.notes, 300),
      status: 'waiting',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'notifications', adminNotifId), {
      recipientId: 'admin',
      title: 'New Waitlist Request',
      body: `${params.clientName} joined the waitlist for ${params.serviceName} on ${formatShortDate(params.dateStr)} (${params.preferredWindow}).`,
      type: 'reminder',
      relatedId: waitlistId,
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return waitlistId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `waitlist/${waitlistId}`);
  }
}

export async function updateWaitlistStatus(
  entry: WaitlistEntry,
  status: WaitlistStatus,
  studioName: string
): Promise<void> {
  const notifId = generateDocId('ntf');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'waitlist', entry.id), {
      status,
      updatedAt: serverTimestamp(),
    });
    if (status === 'notified' && entry.clientId !== 'walk_in') {
      batch.set(doc(db, 'notifications', notifId), {
        recipientId: entry.clientId,
        title: 'Spot Opened Up!',
        body: `Good news from ${studioName}! An opening appeared on ${formatShortDate(entry.dateStr)} for ${entry.serviceName} with ${entry.providerName}. Book now to claim it.`,
        type: 'reminder',
        relatedId: entry.id,
        read: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `waitlist/${entry.id}`);
  }
}

export async function deleteWaitlistEntry(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'waitlist', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `waitlist/${id}`);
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

export async function moderateReview(
  reviewId: string,
  params: { visible: boolean; ownerReply?: string }
): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      visible: Boolean(params.visible),
    };
    if (params.ownerReply !== undefined) {
      const cleanReply = clampStr(params.ownerReply, 500);
      payload.ownerReply = cleanReply;
      if (cleanReply) {
        payload.ownerRepliedAt = serverTimestamp();
      }
    }
    await updateDoc(doc(db, 'reviews', reviewId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reviews/${reviewId}`);
  }
}

export async function deleteReview(reviewId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'reviews', reviewId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `reviews/${reviewId}`);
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

// =========================================================================
// Service Packages, Client Balances, Digital Gift Cards, Formulas & Commissions
// =========================================================================

export async function saveServicePackage(
  pkg: Omit<ServicePackage, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId || generateDocId('pkg');
  const path = `servicePackages/${id}`;
  try {
    const base = {
      title: clampStr(pkg.title, 100) || 'Service Package',
      serviceName: clampStr(pkg.serviceName, 120) || 'Studio Service',
      description: clampStr(pkg.description, 300),
      totalSessions: Math.max(2, Math.min(50, Math.round(pkg.totalSessions))),
      priceCents: Math.max(0, Math.min(1000000, Math.round(pkg.priceCents))),
      savingsNote: clampStr(pkg.savingsNote, 80),
      active: Boolean(pkg.active),
      updatedAt: serverTimestamp(),
    };
    if (existingId) {
      await updateDoc(doc(db, 'servicePackages', id), base);
    } else {
      await setDoc(doc(db, 'servicePackages', id), { ...base, createdAt: serverTimestamp() });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteServicePackage(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'servicePackages', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `servicePackages/${id}`);
  }
}

export async function requestClientPackage(params: {
  clientId: string;
  clientName: string;
  clientEmail: string;
  pkg: ServicePackage;
  notes?: string;
}): Promise<string> {
  const id = generateDocId('cpkg');
  const adminNotifId = generateDocId('ntf');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'clientPackages', id), {
      clientId: params.clientId,
      clientName: clampStr(params.clientName, 100) || 'Client',
      clientEmail: clampStr(params.clientEmail, 120),
      packageId: params.pkg.id,
      packageTitle: clampStr(params.pkg.title, 100),
      serviceName: clampStr(params.pkg.serviceName, 120),
      totalSessions: Math.max(1, Math.min(50, Math.round(params.pkg.totalSessions))),
      remainingSessions: Math.max(1, Math.min(50, Math.round(params.pkg.totalSessions))),
      priceCents: Math.max(0, Math.round(params.pkg.priceCents)),
      status: 'pending',
      notes: clampStr(params.notes, 300),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'notifications', adminNotifId), {
      recipientId: 'admin',
      title: 'New Package Request',
      body: `${params.clientName} requested ${params.pkg.title} ($${(params.pkg.priceCents / 100).toFixed(2)}). Confirm payment to activate sessions.`,
      type: 'order_update',
      relatedId: id,
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `clientPackages/${id}`);
  }
}

export async function issueClientPackage(params: {
  clientId: string;
  clientName: string;
  clientEmail: string;
  pkg: ServicePackage;
  notes?: string;
}): Promise<string> {
  const id = generateDocId('cpkg');
  const clientNotifId = generateDocId('ntf');
  const cleanClientId = params.clientId.trim() || 'walk_in';
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'clientPackages', id), {
      clientId: cleanClientId,
      clientName: clampStr(params.clientName, 100) || 'Client',
      clientEmail: clampStr(params.clientEmail, 120),
      packageId: params.pkg.id,
      packageTitle: clampStr(params.pkg.title, 100),
      serviceName: clampStr(params.pkg.serviceName, 120),
      totalSessions: Math.max(1, Math.min(50, Math.round(params.pkg.totalSessions))),
      remainingSessions: Math.max(1, Math.min(50, Math.round(params.pkg.totalSessions))),
      priceCents: Math.max(0, Math.round(params.pkg.priceCents)),
      status: 'active',
      notes: clampStr(params.notes, 300),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (cleanClientId !== 'walk_in') {
      batch.set(doc(db, 'notifications', clientNotifId), {
        recipientId: cleanClientId,
        title: 'Prepaid Package Activated',
        body: `Your ${params.pkg.title} (${params.pkg.totalSessions} sessions) is active on your profile!`,
        type: 'booking_confirmed',
        relatedId: id,
        read: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `clientPackages/${id}`);
  }
}

export async function updateClientPackageAdmin(
  cp: ClientPackage,
  updates: { status?: PackageOrderStatus; remainingSessions?: number; notes?: string }
): Promise<void> {
  const notifId = generateDocId('ntf');
  try {
    const nextRemaining =
      updates.remainingSessions !== undefined
        ? Math.max(0, Math.min(cp.totalSessions, Math.round(updates.remainingSessions)))
        : cp.remainingSessions;
    const nextStatus: PackageOrderStatus =
      updates.status ?? (nextRemaining === 0 && cp.status === 'active' ? 'exhausted' : cp.status);

    const batch = writeBatch(db);
    batch.update(doc(db, 'clientPackages', cp.id), {
      remainingSessions: nextRemaining,
      status: nextStatus,
      notes: updates.notes !== undefined ? clampStr(updates.notes, 300) : cp.notes,
      updatedAt: serverTimestamp(),
    });
    if (nextStatus === 'active' && cp.status === 'pending' && cp.clientId !== 'walk_in') {
      batch.set(doc(db, 'notifications', notifId), {
        recipientId: cp.clientId,
        title: 'Prepaid Package Activated',
        body: `Payment confirmed! Your ${cp.packageTitle} (${nextRemaining} sessions) is now active.`,
        type: 'booking_confirmed',
        relatedId: cp.id,
        read: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `clientPackages/${cp.id}`);
  }
}

export async function cancelPendingClientPackage(cpId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'clientPackages', cpId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `clientPackages/${cpId}`);
  }
}

export async function deleteClientPackage(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'clientPackages', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `clientPackages/${id}`);
  }
}

export async function requestGiftCard(params: {
  purchaserUid: string;
  purchaserName: string;
  recipientName: string;
  recipientEmail: string;
  amountCents: number;
  message: string;
}): Promise<{ id: string; code: string }> {
  const id = generateDocId('gc');
  const code = generateGiftCardCode();
  const amount = Math.max(500, Math.min(100000, Math.round(params.amountCents)));
  const adminNotifId = generateDocId('ntf');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'giftCards', id), {
      code,
      purchaserUid: params.purchaserUid,
      purchaserName: clampStr(params.purchaserName, 100) || 'Client',
      recipientName: clampStr(params.recipientName, 100) || 'Recipient',
      recipientEmail: clampStr(params.recipientEmail, 120).toLowerCase(),
      message: clampStr(params.message, 300),
      initialBalanceCents: amount,
      balanceCents: amount,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'notifications', adminNotifId), {
      recipientId: 'admin',
      title: 'New Gift Certificate Request',
      body: `${params.purchaserName} requested a $${(amount / 100).toFixed(2)} gift card (${code}) for ${params.recipientName}. Confirm payment to activate.`,
      type: 'order_update',
      relatedId: id,
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return { id, code };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `giftCards/${id}`);
  }
}

export async function issueGiftCard(params: {
  purchaserUid: string;
  purchaserName: string;
  recipientName: string;
  recipientEmail: string;
  amountCents: number;
  message: string;
}): Promise<{ id: string; code: string }> {
  const id = generateDocId('gc');
  const code = generateGiftCardCode();
  const amount = Math.max(500, Math.min(100000, Math.round(params.amountCents)));
  try {
    await setDoc(doc(db, 'giftCards', id), {
      code,
      purchaserUid: params.purchaserUid || 'studio_admin',
      purchaserName: clampStr(params.purchaserName, 100) || 'Studio Front Desk',
      recipientName: clampStr(params.recipientName, 100) || 'Recipient',
      recipientEmail: clampStr(params.recipientEmail, 120).toLowerCase(),
      message: clampStr(params.message, 300),
      initialBalanceCents: amount,
      balanceCents: amount,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id, code };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `giftCards/${id}`);
  }
}

export async function updateGiftCardAdmin(
  gc: GiftCard,
  updates: { status?: GiftCardStatus; balanceCents?: number }
): Promise<void> {
  const notifId = generateDocId('ntf');
  try {
    const nextBalance =
      updates.balanceCents !== undefined
        ? Math.max(0, Math.min(gc.initialBalanceCents, Math.round(updates.balanceCents)))
        : gc.balanceCents;
    const nextStatus: GiftCardStatus =
      updates.status ?? (nextBalance === 0 && gc.status === 'active' ? 'redeemed' : gc.status);

    const batch = writeBatch(db);
    batch.update(doc(db, 'giftCards', gc.id), {
      balanceCents: nextBalance,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    if (nextStatus === 'active' && gc.status === 'pending' && gc.purchaserUid !== 'studio_admin') {
      batch.set(doc(db, 'notifications', notifId), {
        recipientId: gc.purchaserUid,
        title: 'Gift Certificate Activated',
        body: `Gift card ${gc.code} ($${(nextBalance / 100).toFixed(2)}) for ${gc.recipientName} is now active and ready to share!`,
        type: 'booking_confirmed',
        relatedId: gc.id,
        read: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `giftCards/${gc.id}`);
  }
}

export async function cancelPendingGiftCard(gcId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'giftCards', gcId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `giftCards/${gcId}`);
  }
}

export async function deleteGiftCard(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'giftCards', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `giftCards/${id}`);
  }
}

export async function saveFormulaLog(
  log: Omit<FormulaLog, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId || generateDocId('fml');
  const path = `formulaLogs/${id}`;
  try {
    const base = {
      serviceName: clampStr(log.serviceName, 120) || 'Color / Treatment',
      stylistName: clampStr(log.stylistName, 80) || 'Stylist',
      dateStr: log.dateStr,
      formulaText: clampStr(log.formulaText, 600),
      processingNotes: clampStr(log.processingNotes, 400),
      updatedAt: serverTimestamp(),
    };
    if (existingId) {
      await updateDoc(doc(db, 'formulaLogs', id), base);
    } else {
      await setDoc(doc(db, 'formulaLogs', id), {
        ...base,
        clientId: log.clientId.trim() || 'walk_in',
        clientName: clampStr(log.clientName, 100) || 'Client',
        ...(log.appointmentId ? { appointmentId: clampStr(log.appointmentId, 128) } : {}),
        createdAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteFormulaLog(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'formulaLogs', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `formulaLogs/${id}`);
  }
}

export async function saveCommissionConfig(
  config: Omit<CommissionConfig, 'updatedAt'>
): Promise<void> {
  const path = 'businessPrivate/commissions';
  const cleanRates: Record<string, number> = {};
  const entries = Object.entries(config.rates || {}).slice(0, 20);
  for (const [name, rate] of entries) {
    const cleanName = clampStr(name, 80);
    if (!cleanName) continue;
    cleanRates[cleanName] = Math.max(0, Math.min(100, Math.round(Number(rate) || 0)));
  }
  try {
    await setDoc(doc(db, 'businessPrivate', 'commissions'), {
      defaultRate: Math.max(0, Math.min(100, Math.round(Number(config.defaultRate) || 50))),
      rates: cleanRates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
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
      paymentLinks: {
        venmo: '',
        cashApp: '',
        zelle: '',
        squareUrl: '',
      },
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

    const starterPackages: Omit<ServicePackage, 'createdAt' | 'updatedAt'>[] = [
      {
        id: 'pkg_blowout_5',
        title: 'Signature Blowout 5-Pack',
        serviceName: 'Mid-Length / Long Haircut & Style',
        description: 'Prepay for 5 studio blowouts or cuts and redeem seamlessly at checkout.',
        totalSessions: 5,
        priceCents: 36000,
        savingsNote: 'Save $65',
        active: true,
      },
      {
        id: 'pkg_glow_facial_3',
        title: 'Seasonal Glow Facial 3-Pack',
        serviceName: 'Hydrating Botanical Glow Facial',
        description: 'Three 60-minute botanical glow facials with priority booking.',
        totalSessions: 3,
        priceCents: 29500,
        savingsNote: 'Save $50',
        active: true,
      },
    ];

    for (const pk of starterPackages) {
      const { id, ...rest } = pk;
      batch.set(doc(db, 'servicePackages', id), {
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
