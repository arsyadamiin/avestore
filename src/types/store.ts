export type PaymentCategory = 'qris' | 'bank' | 'ewallet';
export type PaymentStatus = 'ready' | 'maintenance';
export type OrderStatus = 'pending' | 'processing' | 'completed' | 'cancelled';
export type TestimonialStatus = 'pending' | 'approved' | 'rejected';
export type FeedbackCategory = 'saran' | 'kritik' | 'pembayaran' | 'request_produk';
export type FeedbackStatus = 'new' | 'reviewed' | 'resolved';
export type VaultCategory = 'catatan' | 'stok_akun' | 'asset_media' | 'link_penting' | 'lainnya';
export type ActivityChannel =
  | 'order'
  | 'payment'
  | 'tracker'
  | 'testimonial'
  | 'feedback'
  | 'catalog'
  | 'vault'
  | 'email';

export interface PaymentMethod {
  id: string;
  name: string;
  category: PaymentCategory;
  status: PaymentStatus;
  accountNumber: string;
  accountHolder: string;
  maintenanceNote: string;
  qrImageUrl?: string;
  feePercent: number;
  sortOrder: number;
  updatedAt?: unknown;
}

export interface ProductItem {
  id: string;
  name: string;
  category: string;
  price: number;
  deliveryEstimate: string;
  summary: string;
  available?: boolean;
  sortOrder?: number;
  popular?: boolean;
  updatedAt?: unknown;
}

export interface AdminVaultItem {
  id: string;
  title: string;
  category: VaultCategory;
  content: string;
  attachmentUrl: string;
  pinned: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ActivityLogRecord {
  id: string;
  channel: ActivityChannel;
  action: string;
  detail: string;
  actor: 'visitor' | 'customer' | 'admin' | 'system';
  createdAt?: unknown;
  createdAtIso?: string;
}

export interface OrderRecord {
  id: string;
  invoiceCode: string;
  customerName: string;
  customerEmail: string;
  customerContact: string;
  productId: string;
  productName: string;
  quantity: number;
  amount: number;
  paymentMethodId: string;
  paymentMethodName: string;
  notes: string;
  status: OrderStatus;
  adminNote: string;
  userId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderTrackingRecord {
  invoiceCode: string;
  productName: string;
  paymentMethodName: string;
  amount: number;
  status: OrderStatus;
  adminNote: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TestimonialRecord {
  id: string;
  customerName: string;
  productName: string;
  rating: number;
  message: string;
  verifiedInvoice: string;
  isVerified: boolean;
  status: TestimonialStatus;
  adminReply: string;
  userId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FeedbackRecord {
  id: string;
  customerName: string;
  customerEmail: string;
  category: FeedbackCategory;
  message: string;
  status: FeedbackStatus;
  adminReply: string;
  userId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EmailDispatchRecord {
  id: string;
  eventType: 'order_created' | 'order_status' | 'testimonial_new' | 'feedback_new' | 'test_email';
  recipient: string;
  subject: string;
  deliveryMode: 'smtp' | 'sandbox';
  status: 'sent' | 'queued' | 'failed';
  previewText: string;
  createdAtIso: string;
}

export interface StoreSettings {
  storeName: string;
  primaryDomain: string;
  announcement: string;
  whatsappNumber: string;
  adminNotifyEmail: string;
  autoNotifyOrder: boolean;
  autoNotifyStatus: boolean;
  autoNotifyTestimonial: boolean;
  autoNotifyFeedback: boolean;
}

export interface WhatsAppSyncCommand {
  id: string;
  invoiceCode: string;
  targetStatus: OrderStatus;
  note: string;
  sender: string;
  rawMessage?: string;
  receivedAtIso: string;
}

