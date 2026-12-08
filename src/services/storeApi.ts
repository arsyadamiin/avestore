import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  AVE_STORE_CATALOG,
  DEFAULT_PAYMENT_METHODS,
  DEFAULT_STORE_SETTINGS,
  DEFAULT_TESTIMONIALS,
  SAMPLE_TRACKING_RECORDS,
} from '../data/seedData';
import type {
  ActivityChannel,
  ActivityLogRecord,
  AdminVaultItem,
  EmailDispatchRecord,
  FeedbackCategory,
  FeedbackRecord,
  FeedbackStatus,
  OrderRecord,
  OrderStatus,
  OrderTrackingRecord,
  PaymentMethod,
  ProductItem,
  StoreSettings,
  TestimonialRecord,
  TestimonialStatus,
  VaultCategory,
  WhatsAppSyncCommand,
} from '../types/store';
import {
  generateInvoiceCode,
  getOrderStatusLabel,
  INVOICE_REGEX,
  normalizeWhatsAppNumber,
  sanitizeMultilineText,
  sanitizeText,
  VALIDATION_LIMITS,
} from '../utils/storeLogic';
import { isValidMediaUrl } from '../utils/imageCompress';

function randomDocId(prefix: string): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${hex}`;
}

export async function recordActivityEvent(input: {
  channel: ActivityChannel;
  action: string;
  detail: string;
  actor: ActivityLogRecord['actor'];
}): Promise<void> {
  const cleanAction = sanitizeText(input.action, 100);
  const cleanDetail = sanitizeText(input.detail, 240);
  if (cleanAction.length < 2 || cleanDetail.length < 2) return;

  const logId = randomDocId('act');
  // Persist to Firestore activityLogs (best-effort, non-blocking)
  void setDoc(doc(db, 'activityLogs', logId), {
    channel: input.channel,
    action: cleanAction,
    detail: cleanDetail,
    actor: input.actor,
    createdAt: serverTimestamp(),
  }).catch(() => undefined);

  // Also ping live server pathway buffer when triggered by visitor/customer
  if (input.actor === 'visitor' || input.actor === 'customer') {
    void fetch('/api/activity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        channel: input.channel,
        action: cleanAction,
        detail: cleanDetail,
        actor: input.actor,
      }),
    }).catch(() => undefined);
  }
}

export function subscribePublicPaymentMethods(
  onData: (methods: PaymentMethod[], fromFirestore: boolean) => void,
): () => void {
  const path = 'paymentMethods';
  const q = query(
    collection(db, path),
    where('status', 'in', ['ready', 'maintenance']),
    limit(30),
  );
  return onSnapshot(
    q,
    (snapshot) => {
      if (snapshot.empty) {
        onData(DEFAULT_PAYMENT_METHODS, false);
        return;
      }
      const list: PaymentMethod[] = snapshot.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name || ''),
            category: data.category as PaymentMethod['category'],
            status: data.status as PaymentMethod['status'],
            accountNumber: String(data.accountNumber || ''),
            accountHolder: String(data.accountHolder || ''),
            maintenanceNote: String(data.maintenanceNote || ''),
            qrImageUrl: typeof data.qrImageUrl === 'string' ? data.qrImageUrl : '',
            feePercent: Number(data.feePercent || 0),
            sortOrder: Number(data.sortOrder || 0),
            updatedAt: data.updatedAt,
          };
        })
        .sort((a, b) => a.sortOrder - b.sortOrder);
      onData(list, true);
    },
    (error) => {
      console.warn('Payment methods listener fallback:', error);
      onData(DEFAULT_PAYMENT_METHODS, false);
    },
  );
}

export function subscribePublicProducts(
  onData: (products: ProductItem[], fromFirestore: boolean) => void,
): () => void {
  const path = 'products';
  const q = query(
    collection(db, path),
    where('available', '==', true),
    limit(50),
  );
  return onSnapshot(
    q,
    (snapshot) => {
      if (snapshot.empty) {
        onData(AVE_STORE_CATALOG, false);
        return;
      }
      const list: ProductItem[] = snapshot.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name || ''),
            category: String(data.category || ''),
            price: Number(data.price || 0),
            deliveryEstimate: String(data.deliveryEstimate || ''),
            summary: String(data.summary || ''),
            available: Boolean(data.available),
            sortOrder: Number(data.sortOrder || 0),
            updatedAt: data.updatedAt,
          };
        })
        .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
      onData(list, true);
    },
    (error) => {
      console.warn('Products listener fallback:', error);
      onData(AVE_STORE_CATALOG, false);
    },
  );
}

export function subscribeApprovedTestimonials(
  onData: (items: TestimonialRecord[]) => void,
): () => void {
  const path = 'testimonials';
  const q = query(
    collection(db, path),
    where('status', '==', 'approved'),
    limit(40),
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const firestoreItems: TestimonialRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          customerName: String(data.customerName || ''),
          productName: String(data.productName || ''),
          rating: Number(data.rating || 5),
          message: String(data.message || ''),
          verifiedInvoice: String(data.verifiedInvoice || ''),
          isVerified: Boolean(data.isVerified),
          status: data.status as TestimonialStatus,
          adminReply: String(data.adminReply || ''),
          userId: String(data.userId || 'guest'),
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };
      });
      if (firestoreItems.length === 0) {
        onData(DEFAULT_TESTIMONIALS);
        return;
      }
      onData(firestoreItems);
    },
    (error) => {
      console.warn('Testimonials listener fallback:', error);
      onData(DEFAULT_TESTIMONIALS);
    },
  );
}

export async function fetchPublicStoreSettings(): Promise<StoreSettings> {
  try {
    const snap = await getDoc(doc(db, 'storeSettings', 'public'));
    if (!snap.exists()) return DEFAULT_STORE_SETTINGS;
    const d = snap.data();
    return {
      ...DEFAULT_STORE_SETTINGS,
      storeName: String(d.storeName || DEFAULT_STORE_SETTINGS.storeName),
      primaryDomain: String(d.primaryDomain || DEFAULT_STORE_SETTINGS.primaryDomain),
      announcement: String(d.announcement || DEFAULT_STORE_SETTINGS.announcement),
      whatsappNumber:
        typeof d.whatsappNumber === 'string' && d.whatsappNumber.trim()
          ? d.whatsappNumber.trim()
          : DEFAULT_STORE_SETTINGS.whatsappNumber,
    };
  } catch {
    return DEFAULT_STORE_SETTINGS;
  }
}

export function subscribePublicStoreSettings(
  onData: (settings: StoreSettings) => void,
): () => void {
  return onSnapshot(
    doc(db, 'storeSettings', 'public'),
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_STORE_SETTINGS);
        return;
      }
      const d = snap.data();
      onData({
        ...DEFAULT_STORE_SETTINGS,
        storeName: String(d.storeName || DEFAULT_STORE_SETTINGS.storeName),
        primaryDomain: String(d.primaryDomain || DEFAULT_STORE_SETTINGS.primaryDomain),
        announcement: String(d.announcement || DEFAULT_STORE_SETTINGS.announcement),
        whatsappNumber:
          typeof d.whatsappNumber === 'string' && d.whatsappNumber.trim()
            ? d.whatsappNumber.trim()
            : DEFAULT_STORE_SETTINGS.whatsappNumber,
      });
    },
    () => {
      onData(DEFAULT_STORE_SETTINGS);
    },
  );
}

export async function createOrderWithTracking(input: {
  customerName: string;
  customerEmail: string;
  customerContact: string;
  productId: string;
  productName: string;
  quantity: number;
  amount: number;
  paymentMethod: PaymentMethod;
  notes: string;
}): Promise<{
  invoiceCode: string;
  orderId: string;
  emailDeliveryMode: 'smtp' | 'sandbox' | 'unavailable';
}> {
  const invoiceCode = generateInvoiceCode();
  const orderId = randomDocId('ord');
  const currentUser = auth.currentUser;
  const userId =
    currentUser && currentUser.emailVerified ? currentUser.uid : 'guest';

  const cleanName = sanitizeText(input.customerName, VALIDATION_LIMITS.NAME_MAX);
  const cleanEmail = sanitizeText(input.customerEmail, VALIDATION_LIMITS.EMAIL_MAX).toLowerCase();
  const cleanContact = sanitizeText(input.customerContact, VALIDATION_LIMITS.CONTACT_MAX);
  const cleanNotes = sanitizeText(input.notes, VALIDATION_LIMITS.NOTES_MAX);
  const cleanProductName = sanitizeText(input.productName, VALIDATION_LIMITS.PRODUCT_NAME_MAX);

  const batch = writeBatch(db);
  const trackingRef = doc(db, 'orderTracking', invoiceCode);
  const orderRef = doc(db, 'orders', orderId);

  batch.set(trackingRef, {
    invoiceCode,
    productName: cleanProductName,
    paymentMethodName: input.paymentMethod.name.slice(0, 60),
    amount: Math.round(input.amount),
    status: 'pending',
    adminNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(orderRef, {
    invoiceCode,
    customerName: cleanName,
    customerEmail: cleanEmail,
    customerContact: cleanContact,
    productId: input.productId,
    productName: cleanProductName,
    quantity: input.quantity,
    amount: Math.round(input.amount),
    paymentMethodId: input.paymentMethod.id,
    paymentMethodName: input.paymentMethod.name.slice(0, 60),
    notes: cleanNotes,
    status: 'pending',
    adminNote: '',
    userId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `orders/${orderId}`);
  }

  void recordActivityEvent({
    channel: 'order',
    action: `Checkout ${invoiceCode}`,
    detail: `${cleanProductName} (${input.quantity}x) via ${input.paymentMethod.name}`,
    actor: 'customer',
  });

  // Trigger automated email notification via Express backend
  let emailDeliveryMode: 'smtp' | 'sandbox' | 'unavailable' = 'unavailable';
  try {
    const resp = await fetch('/api/notify/order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        invoiceCode,
        customerName: cleanName,
        customerEmail: cleanEmail,
        productName: cleanProductName,
        paymentMethodName: input.paymentMethod.name,
        amount: Math.round(input.amount),
        siteOrigin: typeof window !== 'undefined' ? window.location.origin : '',
      }),
    });
    if (resp.ok) {
      const data = (await resp.json()) as { deliveryMode?: 'smtp' | 'sandbox' };
      emailDeliveryMode = data.deliveryMode || 'sandbox';
    }
  } catch {
    emailDeliveryMode = 'unavailable';
  }

  return { invoiceCode, orderId, emailDeliveryMode };
}

export async function lookupOrderByInvoice(rawCode: string): Promise<OrderTrackingRecord | null> {
  const code = rawCode.trim().toUpperCase();
  if (!INVOICE_REGEX.test(code)) {
    return null;
  }

  let found: OrderTrackingRecord | null = null;
  try {
    const snap = await getDoc(doc(db, 'orderTracking', code));
    if (snap.exists()) {
      const data = snap.data();
      found = {
        invoiceCode: String(data.invoiceCode || code),
        productName: String(data.productName || ''),
        paymentMethodName: String(data.paymentMethodName || ''),
        amount: Number(data.amount || 0),
        status: data.status as OrderStatus,
        adminNote: String(data.adminNote || ''),
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `orderTracking/${code}`);
  }

  if (!found && SAMPLE_TRACKING_RECORDS[code]) {
    found = SAMPLE_TRACKING_RECORDS[code];
  }

  void recordActivityEvent({
    channel: 'tracker',
    action: `Cek invoice ${code}`,
    detail: found ? `Ditemukan (${getOrderStatusLabel(found.status)})` : 'Invoice tidak ditemukan',
    actor: 'visitor',
  });

  return found;
}

export async function submitTestimonial(input: {
  customerName: string;
  productName: string;
  rating: number;
  message: string;
  verifiedInvoice: string;
}): Promise<{ id: string; isVerified: boolean }> {
  const id = randomDocId('tst');
  const currentUser = auth.currentUser;
  const userId =
    currentUser && currentUser.emailVerified ? currentUser.uid : 'guest';

  const cleanName = sanitizeText(input.customerName, VALIDATION_LIMITS.NAME_MAX);
  const cleanProduct = sanitizeText(input.productName, VALIDATION_LIMITS.PRODUCT_NAME_MAX);
  const cleanMessage = sanitizeText(input.message, VALIDATION_LIMITS.TESTIMONIAL_MAX);
  const cleanInvoice = input.verifiedInvoice.trim().toUpperCase().slice(0, 32);

  let isVerified = false;
  if (cleanInvoice && INVOICE_REGEX.test(cleanInvoice)) {
    try {
      const trackSnap = await getDoc(doc(db, 'orderTracking', cleanInvoice));
      isVerified = trackSnap.exists();
    } catch {
      isVerified = false;
    }
  }

  try {
    await setDoc(doc(db, 'testimonials', id), {
      customerName: cleanName,
      productName: cleanProduct,
      rating: input.rating,
      message: cleanMessage,
      verifiedInvoice: isVerified ? cleanInvoice : '',
      isVerified,
      status: 'pending',
      adminReply: '',
      userId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `testimonials/${id}`);
  }

  void recordActivityEvent({
    channel: 'testimonial',
    action: `Testimoni baru (${input.rating}/5)`,
    detail: `${cleanName} untuk ${cleanProduct}${isVerified ? ' (Invoice Terverifikasi)' : ''}`,
    actor: 'customer',
  });

  // Trigger admin email alert
  void fetch('/api/notify/testimonial', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      customerName: cleanName,
      productName: cleanProduct,
      rating: input.rating,
      message: cleanMessage,
    }),
  }).catch(() => undefined);

  return { id, isVerified };
}

export async function submitFeedback(input: {
  customerName: string;
  customerEmail: string;
  category: FeedbackCategory;
  message: string;
}): Promise<{ id: string; emailDeliveryMode: 'smtp' | 'sandbox' | 'unavailable' }> {
  const id = randomDocId('fbk');
  const currentUser = auth.currentUser;
  const userId =
    currentUser && currentUser.emailVerified ? currentUser.uid : 'guest';

  const cleanName = sanitizeText(input.customerName, VALIDATION_LIMITS.NAME_MAX);
  const cleanEmail = sanitizeText(input.customerEmail, VALIDATION_LIMITS.EMAIL_MAX).toLowerCase();
  const cleanMessage = sanitizeText(input.message, VALIDATION_LIMITS.FEEDBACK_MAX);

  try {
    await setDoc(doc(db, 'feedback', id), {
      customerName: cleanName,
      customerEmail: cleanEmail,
      category: input.category,
      message: cleanMessage,
      status: 'new',
      adminReply: '',
      userId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `feedback/${id}`);
  }

  void recordActivityEvent({
    channel: 'feedback',
    action: `Feedback (${input.category})`,
    detail: `Masukan baru dari ${cleanName}`,
    actor: 'customer',
  });

  let emailDeliveryMode: 'smtp' | 'sandbox' | 'unavailable' = 'unavailable';
  try {
    const resp = await fetch('/api/notify/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: cleanName,
        customerEmail: cleanEmail,
        category: input.category,
        message: cleanMessage,
      }),
    });
    if (resp.ok) {
      const data = (await resp.json()) as { deliveryMode?: 'smtp' | 'sandbox' };
      emailDeliveryMode = data.deliveryMode || 'sandbox';
    }
  } catch {
    emailDeliveryMode = 'unavailable';
  }

  return { id, emailDeliveryMode };
}

// ============================================================================
// ADMIN-ONLY OPERATIONS (Requires verified Admin session in Firebase Auth)
// ============================================================================

async function getAdminAuthHeader(): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sesi admin tidak ditemukan. Silakan masuk terlebih dahulu.');
  const token = await user.getIdToken();
  return `Bearer ${token}`;
}

export async function adminSeedInitialData(): Promise<void> {
  const batch = writeBatch(db);
  for (const method of DEFAULT_PAYMENT_METHODS) {
    batch.set(doc(db, 'paymentMethods', method.id), {
      id: method.id,
      name: method.name,
      category: method.category,
      status: method.status,
      accountNumber: method.accountNumber,
      accountHolder: method.accountHolder,
      maintenanceNote: method.maintenanceNote,
      qrImageUrl: method.qrImageUrl || '',
      feePercent: method.feePercent,
      sortOrder: method.sortOrder,
      updatedAt: serverTimestamp(),
    });
  }
  for (const item of AVE_STORE_CATALOG) {
    batch.set(doc(db, 'products', item.id), {
      id: item.id,
      name: item.name,
      category: item.category,
      price: item.price,
      deliveryEstimate: item.deliveryEstimate,
      summary: item.summary,
      available: item.available ?? true,
      sortOrder: item.sortOrder ?? 1,
      updatedAt: serverTimestamp(),
    });
  }
  for (const t of DEFAULT_TESTIMONIALS) {
    batch.set(doc(db, 'testimonials', t.id), {
      customerName: t.customerName,
      productName: t.productName,
      rating: t.rating,
      message: t.message,
      verifiedInvoice: t.verifiedInvoice,
      isVerified: t.isVerified,
      status: t.status,
      adminReply: t.adminReply,
      userId: auth.currentUser?.uid || 'admin',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  batch.set(doc(db, 'storeSettings', 'public'), {
    storeName: DEFAULT_STORE_SETTINGS.storeName,
    primaryDomain: DEFAULT_STORE_SETTINGS.primaryDomain,
    announcement: DEFAULT_STORE_SETTINGS.announcement,
    whatsappNumber: DEFAULT_STORE_SETTINGS.whatsappNumber,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'storeSettings', 'notifications'), {
    storeName: DEFAULT_STORE_SETTINGS.storeName,
    primaryDomain: DEFAULT_STORE_SETTINGS.primaryDomain,
    announcement: DEFAULT_STORE_SETTINGS.announcement,
    whatsappNumber: DEFAULT_STORE_SETTINGS.whatsappNumber,
    adminNotifyEmail: DEFAULT_STORE_SETTINGS.adminNotifyEmail,
    autoNotifyOrder: DEFAULT_STORE_SETTINGS.autoNotifyOrder,
    autoNotifyStatus: DEFAULT_STORE_SETTINGS.autoNotifyStatus,
    autoNotifyTestimonial: DEFAULT_STORE_SETTINGS.autoNotifyTestimonial,
    autoNotifyFeedback: DEFAULT_STORE_SETTINGS.autoNotifyFeedback,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed_initial_data');
  }

  void recordActivityEvent({
    channel: 'catalog',
    action: 'Sinkronisasi data awal',
    detail: 'Payment, katalog produk, testimoni & pengaturan toko disinkronkan ke database',
    actor: 'admin',
  });
}

export async function adminFetchOrders(): Promise<OrderRecord[]> {
  const path = 'orders';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        invoiceCode: String(data.invoiceCode || ''),
        customerName: String(data.customerName || ''),
        customerEmail: String(data.customerEmail || ''),
        customerContact: String(data.customerContact || ''),
        productId: String(data.productId || ''),
        productName: String(data.productName || ''),
        quantity: Number(data.quantity || 1),
        amount: Number(data.amount || 0),
        paymentMethodId: String(data.paymentMethodId || ''),
        paymentMethodName: String(data.paymentMethodName || ''),
        notes: String(data.notes || ''),
        status: data.status as OrderStatus,
        adminNote: String(data.adminNote || ''),
        userId: String(data.userId || 'guest'),
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminFetchAllProducts(): Promise<ProductItem[]> {
  const path = 'products';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: String(data.name || ''),
          category: String(data.category || ''),
          price: Number(data.price || 0),
          deliveryEstimate: String(data.deliveryEstimate || ''),
          summary: String(data.summary || ''),
          available: Boolean(data.available),
          sortOrder: Number(data.sortOrder || 0),
          updatedAt: data.updatedAt,
        };
      })
      .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminSaveProduct(product: ProductItem): Promise<void> {
  const path = `products/${product.id}`;
  try {
    await setDoc(doc(db, 'products', product.id), {
      id: product.id,
      name: sanitizeText(product.name, VALIDATION_LIMITS.PRODUCT_NAME_MAX),
      category: sanitizeText(product.category, 60),
      price: Math.min(100000000, Math.max(1000, Math.round(Number(product.price) || 1000))),
      deliveryEstimate: sanitizeText(product.deliveryEstimate, 60),
      summary: sanitizeText(product.summary, VALIDATION_LIMITS.PRODUCT_SUMMARY_MAX),
      available: product.available ?? true,
      sortOrder: Math.min(200, Math.max(0, Number(product.sortOrder) || 1)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  void recordActivityEvent({
    channel: 'catalog',
    action: `Simpan produk ${product.name}`,
    detail: `Status ${product.available === false ? 'Nonaktif' : 'Ready'} — Rp ${Math.round(product.price).toLocaleString('id-ID')}`,
    actor: 'admin',
  });
}

export async function adminDeleteProduct(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }

  void recordActivityEvent({
    channel: 'catalog',
    action: 'Hapus produk katalog',
    detail: `Produk ID ${productId} dihapus dari etalase`,
    actor: 'admin',
  });
}

export async function adminFetchVaultItems(): Promise<AdminVaultItem[]> {
  const path = 'adminVault';
  try {
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: String(data.title || ''),
        category: data.category as VaultCategory,
        content: String(data.content || ''),
        attachmentUrl: typeof data.attachmentUrl === 'string' ? data.attachmentUrl : '',
        pinned: Boolean(data.pinned),
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminSaveVaultItem(input: {
  id?: string;
  title: string;
  category: VaultCategory;
  content: string;
  attachmentUrl: string;
  pinned: boolean;
}): Promise<string> {
  const safeUrl = input.attachmentUrl.trim();
  if (safeUrl && !isValidMediaUrl(safeUrl)) {
    throw new Error('Lampiran media tidak valid.');
  }

  const cleanTitle = sanitizeText(input.title, VALIDATION_LIMITS.VAULT_TITLE_MAX);
  const cleanContent = sanitizeMultilineText(input.content, VALIDATION_LIMITS.VAULT_CONTENT_MAX);

  if (input.id) {
    const path = `adminVault/${input.id}`;
    try {
      await updateDoc(doc(db, 'adminVault', input.id), {
        title: cleanTitle,
        category: input.category,
        content: cleanContent,
        attachmentUrl: safeUrl,
        pinned: input.pinned,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    void recordActivityEvent({
      channel: 'vault',
      action: 'Perbarui Brankas Admin',
      detail: `Memperbarui arsip "${cleanTitle}" (${input.category})`,
      actor: 'admin',
    });
    return input.id;
  }

  const id = randomDocId('vlt');
  const path = `adminVault/${id}`;
  try {
    await setDoc(doc(db, 'adminVault', id), {
      title: cleanTitle,
      category: input.category,
      content: cleanContent,
      attachmentUrl: safeUrl,
      pinned: input.pinned,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
  void recordActivityEvent({
    channel: 'vault',
    action: 'Simpan ke Brankas Admin',
    detail: `Menyimpan arsip baru "${cleanTitle}" (${input.category})`,
    actor: 'admin',
  });
  return id;
}

export async function adminDeleteVaultItem(itemId: string): Promise<void> {
  const path = `adminVault/${itemId}`;
  try {
    await deleteDoc(doc(db, 'adminVault', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
  void recordActivityEvent({
    channel: 'vault',
    action: 'Hapus arsip Brankas',
    detail: `Arsip ${itemId} dihapus dari Brankas Admin`,
    actor: 'admin',
  });
}

export async function adminFetchActivityLogs(): Promise<ActivityLogRecord[]> {
  const path = 'activityLogs';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(120));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        channel: data.channel as ActivityChannel,
        action: String(data.action || ''),
        detail: String(data.detail || ''),
        actor: data.actor as ActivityLogRecord['actor'],
        createdAt: data.createdAt,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminFetchServerActivity(): Promise<{
  totalEvents: number;
  countsByChannel: Record<ActivityChannel, number>;
  events: ActivityLogRecord[];
}> {
  const authHeader = await getAdminAuthHeader();
  const resp = await fetch('/api/admin/activity', {
    headers: { Authorization: authHeader },
  });
  if (!resp.ok) {
    throw new Error('Gagal memuat pantauan jalur server.');
  }
  return (await resp.json()) as {
    totalEvents: number;
    countsByChannel: Record<ActivityChannel, number>;
    events: ActivityLogRecord[];
  };
}

export async function adminFetchAllTestimonials(): Promise<TestimonialRecord[]> {
  const path = 'testimonials';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        customerName: String(data.customerName || ''),
        productName: String(data.productName || ''),
        rating: Number(data.rating || 5),
        message: String(data.message || ''),
        verifiedInvoice: String(data.verifiedInvoice || ''),
        isVerified: Boolean(data.isVerified),
        status: data.status as TestimonialStatus,
        adminReply: String(data.adminReply || ''),
        userId: String(data.userId || 'guest'),
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminFetchAllFeedback(): Promise<FeedbackRecord[]> {
  const path = 'feedback';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        customerName: String(data.customerName || ''),
        customerEmail: String(data.customerEmail || ''),
        category: data.category as FeedbackCategory,
        message: String(data.message || ''),
        status: data.status as FeedbackStatus,
        adminReply: String(data.adminReply || ''),
        userId: String(data.userId || 'guest'),
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdateOrderStatus(
  order: OrderRecord,
  newStatus: OrderStatus,
  adminNote: string,
  sendEmail: boolean,
): Promise<{ emailSent: boolean; deliveryMode?: 'smtp' | 'sandbox' }> {
  const cleanNote = sanitizeText(adminNote, VALIDATION_LIMITS.ADMIN_NOTE_MAX);
  const batch = writeBatch(db);
  batch.update(doc(db, 'orders', order.id), {
    status: newStatus,
    adminNote: cleanNote,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'orderTracking', order.invoiceCode), {
    status: newStatus,
    adminNote: cleanNote,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
  }

  void recordActivityEvent({
    channel: 'order',
    action: `Status ${order.invoiceCode} diperbarui`,
    detail: `Diubah ke ${getOrderStatusLabel(newStatus)}${cleanNote ? ` — ${cleanNote}` : ''}`,
    actor: 'admin',
  });

  if (!sendEmail) return { emailSent: false };

  try {
    const authHeader = await getAdminAuthHeader();
    const resp = await fetch('/api/admin/notify-status', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeader,
      },
      body: JSON.stringify({
        mode: 'order_status',
        invoiceCode: order.invoiceCode,
        customerName: order.customerName,
        customerEmail: order.customerEmail,
        productName: order.productName,
        statusLabel: getOrderStatusLabel(newStatus),
        adminNote: cleanNote,
      }),
    });
    if (resp.ok) {
      const data = (await resp.json()) as { entry?: EmailDispatchRecord };
      return { emailSent: true, deliveryMode: data.entry?.deliveryMode };
    }
  } catch {
    return { emailSent: false };
  }
  return { emailSent: false };
}

export async function adminSavePaymentMethod(method: PaymentMethod): Promise<void> {
  const path = `paymentMethods/${method.id}`;
  const cleanQrUrl = (method.qrImageUrl || '').trim();
  if (cleanQrUrl && !isValidMediaUrl(cleanQrUrl)) {
    throw new Error('URL atau foto QRIS tidak valid.');
  }

  try {
    await setDoc(doc(db, 'paymentMethods', method.id), {
      id: method.id,
      name: sanitizeText(method.name, 60),
      category: method.category,
      status: method.status,
      accountNumber: sanitizeText(method.accountNumber, VALIDATION_LIMITS.ACCOUNT_MAX),
      accountHolder: sanitizeText(method.accountHolder, VALIDATION_LIMITS.ACCOUNT_MAX),
      maintenanceNote: sanitizeText(method.maintenanceNote, VALIDATION_LIMITS.MAINTENANCE_NOTE_MAX),
      qrImageUrl: cleanQrUrl,
      feePercent: Math.min(15, Math.max(0, Number(method.feePercent) || 0)),
      sortOrder: Math.min(100, Math.max(0, Number(method.sortOrder) || 1)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  void recordActivityEvent({
    channel: 'payment',
    action: `Update payment ${method.name}`,
    detail: `Status ${method.status.toUpperCase()}${cleanQrUrl ? ' · Foto QRIS terpasang' : ''}`,
    actor: 'admin',
  });
}

export async function adminDeletePaymentMethod(methodId: string): Promise<void> {
  const path = `paymentMethods/${methodId}`;
  try {
    await deleteDoc(doc(db, 'paymentMethods', methodId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }

  void recordActivityEvent({
    channel: 'payment',
    action: 'Hapus metode payment',
    detail: `Metode ${methodId} dihapus dari jalur pembayaran`,
    actor: 'admin',
  });
}

export async function adminModerateTestimonial(
  id: string,
  status: TestimonialStatus,
  isVerified: boolean,
  adminReply: string,
): Promise<void> {
  const path = `testimonials/${id}`;
  try {
    await updateDoc(doc(db, 'testimonials', id), {
      status,
      isVerified,
      adminReply: sanitizeText(adminReply, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  void recordActivityEvent({
    channel: 'testimonial',
    action: `Moderasi testimoni (${status})`,
    detail: `ID ${id}${isVerified ? ' · Verified Buyer' : ''}`,
    actor: 'admin',
  });
}

export async function adminDeleteTestimonial(id: string): Promise<void> {
  const path = `testimonials/${id}`;
  try {
    await deleteDoc(doc(db, 'testimonials', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminUpdateFeedback(
  id: string,
  status: FeedbackStatus,
  adminReply: string,
): Promise<void> {
  const path = `feedback/${id}`;
  try {
    await updateDoc(doc(db, 'feedback', id), {
      status,
      adminReply: sanitizeText(adminReply, 600),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  void recordActivityEvent({
    channel: 'feedback',
    action: `Update feedback (${status})`,
    detail: `Feedback ${id} diperbarui oleh admin`,
    actor: 'admin',
  });
}

export async function adminFetchEmailLogs(): Promise<{
  smtpConfigured: boolean;
  adminNotifyEmail: string;
  logs: EmailDispatchRecord[];
}> {
  const authHeader = await getAdminAuthHeader();
  const resp = await fetch('/api/admin/email-logs', {
    headers: { Authorization: authHeader },
  });
  if (!resp.ok) {
    throw new Error('Gagal memuat log notifikasi email dari server.');
  }
  return (await resp.json()) as {
    smtpConfigured: boolean;
    adminNotifyEmail: string;
    logs: EmailDispatchRecord[];
  };
}

export async function adminSendTestEmail(recipient?: string): Promise<EmailDispatchRecord> {
  const authHeader = await getAdminAuthHeader();
  const resp = await fetch('/api/admin/notify-status', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader,
    },
    body: JSON.stringify({
      mode: 'test_email',
      recipient,
    }),
  });
  if (!resp.ok) {
    throw new Error('Gagal mengirim email uji coba.');
  }
  const data = (await resp.json()) as { entry: EmailDispatchRecord };
  return data.entry;
}

export async function adminSavePublicStoreSettings(input: {
  storeName: string;
  primaryDomain: string;
  announcement: string;
  whatsappNumber: string;
}): Promise<void> {
  const normalizedWa = input.whatsappNumber.trim()
    ? normalizeWhatsAppNumber(input.whatsappNumber)
    : '';
  if (input.whatsappNumber.trim() && !normalizedWa) {
    throw new Error('Format nomor WhatsApp tidak valid. Gunakan nomor aktif (contoh: 0812xxxx atau 62812xxxx).');
  }

  const path = 'storeSettings/public';
  try {
    await setDoc(
      doc(db, 'storeSettings', 'public'),
      {
        storeName: sanitizeText(input.storeName, 40) || DEFAULT_STORE_SETTINGS.storeName,
        primaryDomain: sanitizeText(input.primaryDomain, 60) || DEFAULT_STORE_SETTINGS.primaryDomain,
        announcement: sanitizeText(input.announcement, 240),
        whatsappNumber: normalizedWa,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  void recordActivityEvent({
    channel: 'catalog',
    action: 'Perbarui pengaturan WhatsApp & Toko',
    detail: `WA Toko: ${normalizedWa || 'Belum diisi'} · Domain: ${input.primaryDomain}`,
    actor: 'admin',
  });
}

export async function adminFetchWaSyncQueue(): Promise<{
  webhookConfigured: boolean;
  commands: WhatsAppSyncCommand[];
}> {
  const authHeader = await getAdminAuthHeader();
  const resp = await fetch('/api/admin/wa-sync-queue', {
    headers: { Authorization: authHeader },
  });
  if (!resp.ok) {
    throw new Error('Gagal memuat antrean sinkronisasi bot WhatsApp.');
  }
  return (await resp.json()) as {
    webhookConfigured: boolean;
    commands: WhatsAppSyncCommand[];
  };
}

export async function adminAckWaSyncCommand(commandId: string): Promise<void> {
  const authHeader = await getAdminAuthHeader();
  const resp = await fetch('/api/admin/wa-sync-ack', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader,
    },
    body: JSON.stringify({ commandId }),
  });
  if (!resp.ok) {
    throw new Error('Gagal menandai perintah sinkronisasi selesai.');
  }
}
