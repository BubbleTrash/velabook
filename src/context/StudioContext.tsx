import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { collection, doc, getDoc, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import {
  AdminRecord,
  Appointment,
  BOOTSTRAP_OWNER_EMAILS,
  BlockedTime,
  BookedSlot,
  BusinessConfig,
  CartItem,
  ClientPackage,
  CommissionConfig,
  FormulaLog,
  GiftCard,
  ProductOrder,
  ServicePackage,
  StudioClass,
  StudioDeal,
  StudioNotification,
  StudioProduct,
  StudioReview,
  StudioService,
  UserProfile,
  WaitlistEntry,
} from '../types/studio';
import {
  DEFAULT_BUSINESS_CONFIG,
  ensureUserProfile,
  seedStarterStudioData,
} from '../services/studioData';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'error' | 'info';
}

interface StudioContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  isSeeding: boolean;
  studioInitialized: boolean;
  businessConfig: BusinessConfig;
  services: StudioService[];
  classes: StudioClass[];
  products: StudioProduct[];
  deals: StudioDeal[];
  servicePackages: ServicePackage[];
  reviews: StudioReview[];
  bookedSlots: BookedSlot[];
  blockedTimes: BlockedTime[];
  appointments: Appointment[];
  waitlist: WaitlistEntry[];
  orders: ProductOrder[];
  clientPackages: ClientPackage[];
  giftCards: GiftCard[];
  formulaLogs: FormulaLog[];
  commissionConfig: CommissionConfig;
  notifications: StudioNotification[];
  userProfile: UserProfile | null;
  clients: UserProfile[];
  admins: AdminRecord[];
  cart: CartItem[];
  cartCount: number;
  cartTotalCents: number;
  unreadNotificationsCount: number;
  toasts: ToastMessage[];
  showToast: (text: string, tone?: 'success' | 'error' | 'info') => void;
  dismissToast: (id: string) => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  addToCart: (product: StudioProduct) => void;
  updateCartQty: (productId: string, delta: number) => void;
  clearCart: () => void;
  runStarterSeed: () => Promise<void>;
}

const StudioContext = createContext<StudioContextValue | null>(null);

export const StudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);
  const [studioInitialized, setStudioInitialized] = useState(false);

  const [businessConfig, setBusinessConfig] = useState<BusinessConfig>(DEFAULT_BUSINESS_CONFIG);
  const [services, setServices] = useState<StudioService[]>([]);
  const [classes, setClasses] = useState<StudioClass[]>([]);
  const [products, setProducts] = useState<StudioProduct[]>([]);
  const [deals, setDeals] = useState<StudioDeal[]>([]);
  const [servicePackages, setServicePackages] = useState<ServicePackage[]>([]);
  const [reviews, setReviews] = useState<StudioReview[]>([]);
  const [bookedSlots, setBookedSlots] = useState<BookedSlot[]>([]);
  const [blockedTimes, setBlockedTimes] = useState<BlockedTime[]>([]);

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>([]);
  const [orders, setOrders] = useState<ProductOrder[]>([]);
  const [clientPackages, setClientPackages] = useState<ClientPackage[]>([]);
  const [giftCards, setGiftCards] = useState<GiftCard[]>([]);
  const [formulaLogs, setFormulaLogs] = useState<FormulaLog[]>([]);
  const [commissionConfig, setCommissionConfig] = useState<CommissionConfig>({
    defaultRate: 50,
    rates: {},
  });
  const [notifications, setNotifications] = useState<StudioNotification[]>([]);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [clients, setClients] = useState<UserProfile[]>([]);
  const [admins, setAdmins] = useState<AdminRecord[]>([]);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const autoSeededRef = useRef(false);

  const showToast = useCallback((text: string, tone: 'success' | 'error' | 'info' = 'success') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Auth listener + admin check
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setIsAdmin(false);
        setUserProfile(null);
        setAppointments([]);
        setWaitlist([]);
        setOrders([]);
        setClientPackages([]);
        setGiftCards([]);
        setFormulaLogs([]);
        setCommissionConfig({ defaultRate: 50, rates: {} });
        setNotifications([]);
        setClients([]);
        setAdmins([]);
        setAuthReady(true);
        return;
      }

      const emailLower = (nextUser.email || '').toLowerCase();
      let adminFlag = Boolean(
        nextUser.emailVerified && BOOTSTRAP_OWNER_EMAILS.includes(emailLower)
      );

      if (!adminFlag && nextUser.emailVerified) {
        try {
          const adminSnap = await getDoc(doc(db, 'admins', nextUser.uid));
          adminFlag = adminSnap.exists();
        } catch {
          adminFlag = false;
        }
      }

      setIsAdmin(adminFlag);
      setAuthReady(true);

      if (nextUser.emailVerified) {
        ensureUserProfile({
          uid: nextUser.uid,
          displayName: nextUser.displayName || 'Valued Client',
          email: nextUser.email || '',
        }).catch(() => {
          // Handled via structured error log
        });
      }
    });
    return () => unsub();
  }, []);

  // Public Catalog Listeners (Active items for everyone; all items for admin)
  useEffect(() => {
    const unsubConfig = onSnapshot(
      doc(db, 'businessConfig', 'main'),
      (snap) => {
        if (snap.exists()) {
          setStudioInitialized(true);
          setBusinessConfig({ id: snap.id, ...(snap.data() as Omit<BusinessConfig, 'id'>) });
        } else {
          setStudioInitialized(false);
          setBusinessConfig(DEFAULT_BUSINESS_CONFIG);
        }
      },
      (err) => {
        console.error('businessConfig listener error:', err);
      }
    );

    const servicesQuery = isAdmin
      ? collection(db, 'services')
      : query(collection(db, 'services'), where('active', '==', true));
    const unsubServices = onSnapshot(
      servicesQuery,
      (snap) => {
        setServices(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudioService, 'id'>) }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'services')
    );

    const classesQuery = isAdmin
      ? collection(db, 'classes')
      : query(collection(db, 'classes'), where('active', '==', true));
    const unsubClasses = onSnapshot(
      classesQuery,
      (snap) => {
        setClasses(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<StudioClass, 'id'>) }))
            .sort((a, b) => `${a.dateStr} ${a.startTime}`.localeCompare(`${b.dateStr} ${b.startTime}`))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'classes')
    );

    const productsQuery = isAdmin
      ? collection(db, 'products')
      : query(collection(db, 'products'), where('active', '==', true));
    const unsubProducts = onSnapshot(
      productsQuery,
      (snap) => {
        setProducts(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudioProduct, 'id'>) }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'products')
    );

    const dealsQuery = isAdmin
      ? collection(db, 'deals')
      : query(collection(db, 'deals'), where('active', '==', true));
    const unsubDeals = onSnapshot(
      dealsQuery,
      (snap) => {
        setDeals(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudioDeal, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'deals')
    );

    const reviewsQuery = isAdmin
      ? collection(db, 'reviews')
      : query(collection(db, 'reviews'), where('visible', '==', true));
    const unsubReviews = onSnapshot(
      reviewsQuery,
      (snap) => {
        setReviews(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<StudioReview, 'id'>) }))
            .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'reviews')
    );

    const slotsQuery = isAdmin
      ? collection(db, 'bookedSlots')
      : query(collection(db, 'bookedSlots'), where('active', '==', true));
    const unsubSlots = onSnapshot(
      slotsQuery,
      (snap) => {
        setBookedSlots(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BookedSlot, 'id'>) }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'bookedSlots')
    );

    const blocksQuery = isAdmin
      ? collection(db, 'blockedTimes')
      : query(collection(db, 'blockedTimes'), where('active', '==', true));
    const unsubBlocks = onSnapshot(
      blocksQuery,
      (snap) => {
        setBlockedTimes(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BlockedTime, 'id'>) }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'blockedTimes')
    );

    const packagesQuery = isAdmin
      ? collection(db, 'servicePackages')
      : query(collection(db, 'servicePackages'), where('active', '==', true));
    const unsubPackages = onSnapshot(
      packagesQuery,
      (snap) => {
        setServicePackages(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ServicePackage, 'id'>) }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'servicePackages')
    );

    return () => {
      unsubConfig();
      unsubServices();
      unsubClasses();
      unsubProducts();
      unsubDeals();
      unsubPackages();
      unsubReviews();
      unsubSlots();
      unsubBlocks();
    };
  }, [isAdmin]);

  // Auto-seed starter studio catalog on very first owner sign-in when empty
  const runStarterSeed = useCallback(async () => {
    if (!isAdmin) return;
    setIsSeeding(true);
    try {
      await seedStarterStudioData(user?.displayName || 'Jordan Vela');
      showToast('Starter studio services, products, deals, and classes loaded!', 'success');
    } catch {
      showToast('Could not initialize starter studio data.', 'error');
    } finally {
      setIsSeeding(false);
    }
  }, [isAdmin, showToast, user?.displayName]);

  useEffect(() => {
    if (authReady && isAdmin && !studioInitialized && !autoSeededRef.current) {
      autoSeededRef.current = true;
      void (async () => {
        try {
          const snap = await getDoc(doc(db, 'businessConfig', 'main'));
          if (!snap.exists()) {
            await runStarterSeed();
          }
        } catch {
          // Ignore transient error
        }
      })();
    }
  }, [authReady, isAdmin, studioInitialized, runStarterSeed]);

  // Authenticated Private Listeners (User profile, Appointments, Orders, Notifications, Admin CRM)
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) return;

    const unsubProfile = onSnapshot(
      doc(db, 'users', user.uid),
      (snap) => {
        if (snap.exists()) {
          setUserProfile(snap.data() as UserProfile);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${user.uid}`)
    );

    const aptQuery = isAdmin
      ? collection(db, 'appointments')
      : query(collection(db, 'appointments'), where('clientId', '==', user.uid));
    const unsubAppointments = onSnapshot(
      aptQuery,
      (snap) => {
        setAppointments(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Appointment, 'id'>) }))
            .sort((a, b) => `${b.dateStr} ${b.startTime}`.localeCompare(`${a.dateStr} ${a.startTime}`))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'appointments')
    );

    const ordersQuery = isAdmin
      ? collection(db, 'orders')
      : query(collection(db, 'orders'), where('clientId', '==', user.uid));
    const unsubOrders = onSnapshot(
      ordersQuery,
      (snap) => {
        setOrders(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<ProductOrder, 'id'>) }))
            .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    const notifQuery = isAdmin
      ? collection(db, 'notifications')
      : query(collection(db, 'notifications'), where('recipientId', '==', user.uid));
    const unsubNotifs = onSnapshot(
      notifQuery,
      (snap) => {
        setNotifications(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<StudioNotification, 'id'>) }))
            .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    );

    const waitlistQuery = isAdmin
      ? collection(db, 'waitlist')
      : query(collection(db, 'waitlist'), where('clientId', '==', user.uid));
    const unsubWaitlist = onSnapshot(
      waitlistQuery,
      (snap) => {
        setWaitlist(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<WaitlistEntry, 'id'>) }))
            .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'waitlist')
    );

    const clientPackagesQuery = isAdmin
      ? collection(db, 'clientPackages')
      : query(collection(db, 'clientPackages'), where('clientId', '==', user.uid));
    const unsubClientPackages = onSnapshot(
      clientPackagesQuery,
      (snap) => {
        setClientPackages(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<ClientPackage, 'id'>) }))
            .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'clientPackages')
    );

    let unsubGiftCardsAdmin: (() => void) | undefined;
    let unsubGiftCardsPurchased: (() => void) | undefined;
    let unsubGiftCardsReceived: (() => void) | undefined;

    if (isAdmin) {
      unsubGiftCardsAdmin = onSnapshot(
        collection(db, 'giftCards'),
        (snap) => {
          setGiftCards(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<GiftCard, 'id'>) }))
              .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'giftCards')
      );
    } else {
      let purchasedList: GiftCard[] = [];
      let receivedList: GiftCard[] = [];
      const mergeCards = () => {
        const map = new Map<string, GiftCard>();
        for (const c of [...purchasedList, ...receivedList]) {
          map.set(c.id, c);
        }
        setGiftCards(
          Array.from(map.values()).sort(
            (a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0)
          )
        );
      };
      unsubGiftCardsPurchased = onSnapshot(
        query(collection(db, 'giftCards'), where('purchaserUid', '==', user.uid)),
        (snap) => {
          purchasedList = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GiftCard, 'id'>) }));
          mergeCards();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'giftCards')
      );
      if (user.email) {
        unsubGiftCardsReceived = onSnapshot(
          query(
            collection(db, 'giftCards'),
            where('recipientEmail', '==', user.email.toLowerCase())
          ),
          (snap) => {
            receivedList = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<GiftCard, 'id'>),
            }));
            mergeCards();
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'giftCards')
        );
      }
    }

    let unsubClients: (() => void) | undefined;
    let unsubAdmins: (() => void) | undefined;
    let unsubFormulas: (() => void) | undefined;
    let unsubCommissions: (() => void) | undefined;

    if (isAdmin) {
      unsubClients = onSnapshot(
        collection(db, 'users'),
        (snap) => {
          setClients(snap.docs.map((d) => d.data() as UserProfile));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'users')
      );

      unsubAdmins = onSnapshot(
        collection(db, 'admins'),
        (snap) => {
          setAdmins(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminRecord, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'admins')
      );

      unsubFormulas = onSnapshot(
        collection(db, 'formulaLogs'),
        (snap) => {
          setFormulaLogs(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<FormulaLog, 'id'>) }))
              .sort(
                (a, b) =>
                  b.dateStr.localeCompare(a.dateStr) ||
                  (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0)
              )
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'formulaLogs')
      );

      unsubCommissions = onSnapshot(
        doc(db, 'businessPrivate', 'commissions'),
        (snap) => {
          if (snap.exists()) {
            const d = snap.data() as CommissionConfig;
            setCommissionConfig({
              defaultRate: Number(d.defaultRate) ?? 50,
              rates: d.rates || {},
              updatedAt: d.updatedAt,
            });
          } else {
            setCommissionConfig({ defaultRate: 50, rates: {} });
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'businessPrivate/commissions')
      );
    }

    return () => {
      unsubProfile();
      unsubAppointments();
      unsubWaitlist();
      unsubOrders();
      unsubClientPackages();
      unsubGiftCardsAdmin?.();
      unsubGiftCardsPurchased?.();
      unsubGiftCardsReceived?.();
      unsubNotifs();
      unsubClients?.();
      unsubAdmins?.();
      unsubFormulas?.();
      unsubCommissions?.();
    };
  }, [authReady, user, isAdmin]);

  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in successfully.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled';
      if (!msg.includes('popup-closed-by-user')) {
        showToast('Could not complete Google sign-in. Please try again.', 'error');
      }
    }
  }, [showToast]);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
    setCart([]);
    showToast('Signed out.', 'info');
  }, [showToast]);

  const addToCart = useCallback(
    (product: StudioProduct) => {
      setCart((prev) => {
        const existing = prev.find((i) => i.product.id === product.id);
        if (existing) {
          return prev.map((i) =>
            i.product.id === product.id
              ? { ...i, qty: Math.min(product.stockCount || 10, i.qty + 1) }
              : i
          );
        }
        return [...prev, { product, qty: 1 }];
      });
      showToast(`Added ${product.name} to bag`, 'success');
    },
    [showToast]
  );

  const updateCartQty = useCallback((productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) => (i.product.id === productId ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0)
    );
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.qty, 0), [cart]);
  const cartTotalCents = useMemo(
    () => cart.reduce((sum, item) => sum + item.product.priceCents * item.qty, 0),
    [cart]
  );

  const unreadNotificationsCount = useMemo(
    () =>
      notifications.filter(
        (n) => !n.read && (n.recipientId === user?.uid || (isAdmin && n.recipientId === 'admin'))
      ).length,
    [notifications, user?.uid, isAdmin]
  );

  const value: StudioContextValue = {
    user,
    authReady,
    isAdmin,
    isSeeding,
    studioInitialized,
    businessConfig,
    services,
    classes,
    products,
    deals,
    servicePackages,
    reviews,
    bookedSlots,
    blockedTimes,
    appointments,
    waitlist,
    orders,
    clientPackages,
    giftCards,
    formulaLogs,
    commissionConfig,
    notifications,
    userProfile,
    clients,
    admins,
    cart,
    cartCount,
    cartTotalCents,
    unreadNotificationsCount,
    toasts,
    showToast,
    dismissToast,
    signInWithGoogle,
    signOutUser,
    addToCart,
    updateCartQty,
    clearCart,
    runStarterSeed,
  };

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
};

export function useStudio() {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio must be used within StudioProvider');
  return ctx;
}
