import type {
  ActivityChannel,
  FeedbackCategory,
  OrderStatus,
  PaymentCategory,
  PaymentMethod,
  TestimonialRecord,
  VaultCategory,
} from '../types/store';
import { isValidMediaUrl } from './imageCompress';

// Blueprint-synchronized limits & patterns (verbatim with firebase-blueprint.json)
export const VALIDATION_LIMITS = {
  NAME_MIN: 2,
  NAME_MAX: 60,
  EMAIL_MIN: 5,
  EMAIL_MAX: 120,
  CONTACT_MIN: 5,
  CONTACT_MAX: 40,
  PRODUCT_NAME_MAX: 100,
  PRODUCT_SUMMARY_MAX: 300,
  NOTES_MAX: 400,
  TESTIMONIAL_MIN: 10,
  TESTIMONIAL_MAX: 600,
  FEEDBACK_MIN: 10,
  FEEDBACK_MAX: 1000,
  INVOICE_MIN: 10,
  INVOICE_MAX: 32,
  ADMIN_NOTE_MAX: 240,
  MAINTENANCE_NOTE_MAX: 200,
  ACCOUNT_MAX: 80,
  VAULT_TITLE_MAX: 100,
  VAULT_CONTENT_MAX: 4000,
} as const;

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const INVOICE_REGEX = /^AVE-[A-Z0-9]{6,12}$/;
export const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

export function formatIDR(amount: number): string {
  const safeAmount = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return `Rp ${safeAmount.toLocaleString('id-ID')}`;
}

export function calculateOrderTotal(unitPrice: number, quantity: number, feePercent: number): {
  subtotal: number;
  fee: number;
  total: number;
} {
  const safePrice = Math.max(0, Math.round(unitPrice));
  const safeQty = Math.min(99, Math.max(1, Math.floor(quantity)));
  const safeFeePct = Math.min(15, Math.max(0, feePercent));
  const subtotal = safePrice * safeQty;
  const fee = Math.round((subtotal * safeFeePct) / 100);
  return { subtotal, fee, total: subtotal + fee };
}

export function generateInvoiceCode(randomSource: () => number = Math.random): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 8; i += 1) {
    const idx = Math.floor(randomSource() * alphabet.length) % alphabet.length;
    suffix += alphabet[idx];
  }
  return `AVE-${suffix}`;
}

export function sanitizeText(value: string, maxLength: number): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

export function sanitizeMultilineText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function slugifySafeId(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function validateOrderInput(input: {
  customerName: string;
  customerEmail: string;
  customerContact: string;
  quantity: number;
  paymentMethod?: PaymentMethod;
  notes: string;
}): string | null {
  const name = input.customerName.trim();
  const email = input.customerEmail.trim();
  const contact = input.customerContact.trim();

  if (name.length < VALIDATION_LIMITS.NAME_MIN || name.length > VALIDATION_LIMITS.NAME_MAX) {
    return `Nama lengkap harus antara ${VALIDATION_LIMITS.NAME_MIN}–${VALIDATION_LIMITS.NAME_MAX} karakter.`;
  }
  if (!EMAIL_REGEX.test(email) || email.length > VALIDATION_LIMITS.EMAIL_MAX) {
    return 'Masukkan alamat email yang valid untuk menerima notifikasi otomatis.';
  }
  if (contact.length < VALIDATION_LIMITS.CONTACT_MIN || contact.length > VALIDATION_LIMITS.CONTACT_MAX) {
    return 'Masukkan nomor WhatsApp atau username Telegram yang valid (minimal 5 karakter).';
  }
  if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > 99) {
    return 'Jumlah pesanan harus antara 1 sampai 99.';
  }
  if (!input.paymentMethod) {
    return 'Pilih metode pembayaran terlebih dahulu.';
  }
  if (input.paymentMethod.status !== 'ready') {
    return `Metode ${input.paymentMethod.name} sedang Maintenance. Silakan pilih metode berstatus Ready.`;
  }
  if (input.notes.trim().length > VALIDATION_LIMITS.NOTES_MAX) {
    return `Catatan pesanan maksimal ${VALIDATION_LIMITS.NOTES_MAX} karakter.`;
  }
  return null;
}

export function validateTestimonialInput(input: {
  customerName: string;
  productName: string;
  rating: number;
  message: string;
  verifiedInvoice: string;
}): string | null {
  const name = input.customerName.trim();
  const product = input.productName.trim();
  const msg = input.message.trim();
  const inv = input.verifiedInvoice.trim().toUpperCase();

  if (name.length < VALIDATION_LIMITS.NAME_MIN || name.length > VALIDATION_LIMITS.NAME_MAX) {
    return `Nama harus antara ${VALIDATION_LIMITS.NAME_MIN}–${VALIDATION_LIMITS.NAME_MAX} karakter.`;
  }
  if (product.length < 2 || product.length > VALIDATION_LIMITS.PRODUCT_NAME_MAX) {
    return 'Pilih atau tuliskan produk yang Anda beli.';
  }
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) {
    return 'Rating harus antara 1 hingga 5 bintang.';
  }
  if (msg.length < VALIDATION_LIMITS.TESTIMONIAL_MIN || msg.length > VALIDATION_LIMITS.TESTIMONIAL_MAX) {
    return `Ulasan testimoni harus antara ${VALIDATION_LIMITS.TESTIMONIAL_MIN}–${VALIDATION_LIMITS.TESTIMONIAL_MAX} karakter.`;
  }
  if (inv.length > 0 && !INVOICE_REGEX.test(inv)) {
    return 'Format kode invoice tidak valid (contoh: AVE-8K2P9Q4M).';
  }
  return null;
}

export function validateFeedbackInput(input: {
  customerName: string;
  customerEmail: string;
  category: FeedbackCategory;
  message: string;
}): string | null {
  const name = input.customerName.trim();
  const email = input.customerEmail.trim();
  const msg = input.message.trim();

  if (name.length < VALIDATION_LIMITS.NAME_MIN || name.length > VALIDATION_LIMITS.NAME_MAX) {
    return `Nama harus antara ${VALIDATION_LIMITS.NAME_MIN}–${VALIDATION_LIMITS.NAME_MAX} karakter.`;
  }
  if (!EMAIL_REGEX.test(email) || email.length > VALIDATION_LIMITS.EMAIL_MAX) {
    return 'Masukkan alamat email valid agar tim AVE STORE dapat membalas feedback Anda.';
  }
  if (!['saran', 'kritik', 'pembayaran', 'request_produk'].includes(input.category)) {
    return 'Kategori feedback tidak valid.';
  }
  if (msg.length < VALIDATION_LIMITS.FEEDBACK_MIN || msg.length > VALIDATION_LIMITS.FEEDBACK_MAX) {
    return `Pesan feedback harus antara ${VALIDATION_LIMITS.FEEDBACK_MIN}–${VALIDATION_LIMITS.FEEDBACK_MAX} karakter.`;
  }
  return null;
}

export function validatePaymentMethodInput(input: {
  id: string;
  name: string;
  category: PaymentCategory;
  accountNumber: string;
  accountHolder: string;
  qrImageUrl?: string;
  feePercent: number;
}): string | null {
  const cleanId = input.id.trim();
  if (!SAFE_ID_REGEX.test(cleanId) || cleanId.length < 2 || cleanId.length > 64) {
    return 'ID payment harus 2–64 karakter (huruf, angka, - atau _).';
  }
  if (input.name.trim().length < 2 || input.name.trim().length > 60) {
    return 'Nama metode pembayaran harus 2–60 karakter.';
  }
  if (input.accountNumber.trim().length < 2 || input.accountNumber.trim().length > 80) {
    return 'Nomor rekening / kode merchant QRIS wajib diisi.';
  }
  if (input.accountHolder.trim().length < 2 || input.accountHolder.trim().length > 80) {
    return 'Nama penerima / merchant wajib diisi.';
  }
  if (!Number.isFinite(input.feePercent) || input.feePercent < 0 || input.feePercent > 15) {
    return 'Biaya admin harus antara 0% sampai 15%.';
  }
  if (input.qrImageUrl && !isValidMediaUrl(input.qrImageUrl)) {
    return 'Foto QRIS harus berupa gambar unggahan (PNG/JPG/WebP) atau tautan https:// yang valid.';
  }
  return null;
}

export function validateProductInput(input: {
  id: string;
  name: string;
  category: string;
  price: number;
  deliveryEstimate: string;
  summary: string;
}): string | null {
  if (!SAFE_ID_REGEX.test(input.id.trim()) || input.id.trim().length < 2) {
    return 'ID produk tidak valid.';
  }
  if (input.name.trim().length < 2 || input.name.trim().length > VALIDATION_LIMITS.PRODUCT_NAME_MAX) {
    return 'Nama produk harus 2–100 karakter.';
  }
  if (input.category.trim().length < 2 || input.category.trim().length > 60) {
    return 'Kategori produk wajib diisi.';
  }
  if (!Number.isFinite(input.price) || input.price < 1000 || input.price > 100000000) {
    return 'Harga produk harus antara Rp 1.000 hingga Rp 100.000.000.';
  }
  if (input.deliveryEstimate.trim().length < 2 || input.deliveryEstimate.trim().length > 60) {
    return 'Estimasi proses wajib diisi.';
  }
  if (input.summary.trim().length < 5 || input.summary.trim().length > VALIDATION_LIMITS.PRODUCT_SUMMARY_MAX) {
    return 'Deskripsi produk minimal 5 karakter.';
  }
  return null;
}

export function validateVaultItemInput(input: {
  title: string;
  category: VaultCategory;
  content: string;
  attachmentUrl: string;
}): string | null {
  if (input.title.trim().length < 2 || input.title.trim().length > VALIDATION_LIMITS.VAULT_TITLE_MAX) {
    return 'Judul penyimpanan harus 2–100 karakter.';
  }
  if (!['catatan', 'stok_akun', 'asset_media', 'link_penting', 'lainnya'].includes(input.category)) {
    return 'Kategori penyimpanan tidak valid.';
  }
  if (input.content.trim().length < 1 || input.content.trim().length > VALIDATION_LIMITS.VAULT_CONTENT_MAX) {
    return 'Isi catatan/data tidak boleh kosong (maksimal 4000 karakter).';
  }
  if (input.attachmentUrl.trim() && !isValidMediaUrl(input.attachmentUrl)) {
    return 'Lampiran gambar harus berupa unggahan PNG/JPG/WebP atau tautan https://.';
  }
  return null;
}

export function summarizePaymentAvailability(methods: PaymentMethod[]): {
  readyCount: number;
  maintenanceCount: number;
  totalCount: number;
} {
  let readyCount = 0;
  let maintenanceCount = 0;
  for (const method of methods) {
    if (method.status === 'ready') readyCount += 1;
    else maintenanceCount += 1;
  }
  return { readyCount, maintenanceCount, totalCount: methods.length };
}

export function computeTestimonialStats(items: TestimonialRecord[]): {
  approvedCount: number;
  verifiedCount: number;
  averageRating: number;
} {
  const approved = items.filter((item) => item.status === 'approved');
  if (approved.length === 0) {
    return { approvedCount: 0, verifiedCount: 0, averageRating: 0 };
  }
  const verifiedCount = approved.filter((item) => item.isVerified).length;
  const sum = approved.reduce((acc, item) => acc + item.rating, 0);
  return {
    approvedCount: approved.length,
    verifiedCount,
    averageRating: Math.round((sum / approved.length) * 10) / 10,
  };
}

export function getOrderStatusLabel(status: OrderStatus): string {
  switch (status) {
    case 'pending':
      return 'Menunggu Pembayaran';
    case 'processing':
      return 'Sedang Diproses';
    case 'completed':
      return 'Pesanan Selesai';
    case 'cancelled':
      return 'Dibatalkan';
  }
}

export function getFeedbackCategoryLabel(category: FeedbackCategory): string {
  switch (category) {
    case 'saran':
      return 'Saran Fitur';
    case 'kritik':
      return 'Kritik Layanan';
    case 'pembayaran':
      return 'Laporan Pembayaran';
    case 'request_produk':
      return 'Request Produk';
  }
}

export function getVaultCategoryLabel(category: VaultCategory): string {
  switch (category) {
    case 'catatan':
      return 'Catatan Toko';
    case 'stok_akun':
      return 'Stok & Lisensi';
    case 'asset_media':
      return 'Asset & Foto QR';
    case 'link_penting':
      return 'Link Supplier';
    case 'lainnya':
      return 'Arsip Lainnya';
  }
}

export function getActivityChannelLabel(channel: ActivityChannel): string {
  switch (channel) {
    case 'order':
      return 'Jalur Pesanan';
    case 'payment':
      return 'Jalur Payment';
    case 'tracker':
      return 'Cek Invoice';
    case 'testimonial':
      return 'Testimoni';
    case 'feedback':
      return 'Feedback';
    case 'catalog':
      return 'Katalog Produk';
    case 'vault':
      return 'Brankas Admin';
    case 'email':
      return 'Notifikasi Email';
  }
}

export function normalizeWhatsAppNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 9 || digits.length > 18) return '';
  if (digits.startsWith('0')) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith('8')) {
    return `62${digits}`;
  }
  return digits;
}

export function buildWhatsAppOrderUrl(params: {
  storeWhatsapp: string;
  invoiceCode: string;
  customerName: string;
  productName: string;
  quantity: number;
  paymentMethodName: string;
  totalAmount: number;
  notes?: string;
  siteOrigin?: string;
}): string {
  const phone = normalizeWhatsAppNumber(params.storeWhatsapp);
  if (!phone) return '';
  const origin = (params.siteOrigin || 'https://avestore.lol').replace(/\/+$/, '');
  const quickCompleteLink = `${origin}/?wa_done=${encodeURIComponent(params.invoiceCode)}`;
  const lines = [
    `Halo Admin AVE STORE, saya mau konfirmasi pesanan:`,
    ``,
    `• Invoice: ${params.invoiceCode}`,
    `• Nama: ${params.customerName}`,
    `• Produk: ${params.productName} (${params.quantity}x)`,
    `• Pembayaran: ${params.paymentMethodName}`,
    `• Total: ${formatIDR(params.totalAmount)}`,
    params.notes?.trim() ? `• Catatan: ${params.notes.trim()}` : '',
    ``,
    `Saya siap lanjut transaksi di WhatsApp ini.`,
    `[Link Selesai Admin]: ${quickCompleteLink}`,
  ].filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''));
  return `https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function buildWhatsAppCompletionUrl(params: {
  customerContact: string;
  invoiceCode: string;
  customerName: string;
  productName: string;
  adminNote?: string;
  siteOrigin?: string;
}): string {
  const phone = normalizeWhatsAppNumber(params.customerContact);
  if (!phone) return '';
  const origin = (params.siteOrigin || 'https://avestore.lol').replace(/\/+$/, '');
  const lines = [
    `Halo Kak ${params.customerName}, pesanan Anda di AVE STORE sudah SELESAI!`,
    ``,
    `• Kode Invoice: ${params.invoiceCode}`,
    `• Produk: ${params.productName}`,
    `• Status Website: Pesanan Selesai`,
    params.adminNote ? `• Catatan: ${params.adminNote}` : '',
    ``,
    `Status di website juga sudah otomatis diperbarui. Boleh bantu tinggalkan testimoni terverifikasi pakai kode invoice ${params.invoiceCode} di sini ya Kak:`,
    `${origin}/#testimoni`,
  ].filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''));
  return `https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function parseWhatsAppSyncCommand(rawMessage: string): {
  invoiceCode: string;
  targetStatus: OrderStatus;
  note: string;
} | null {
  const trimmed = rawMessage.trim();
  const match = trimmed.match(
    /^(SELESAI|DONE|PROSES|PROCESS|BATAL|CANCEL)\s+(AVE-[A-Z0-9]{6,12})(?:\s+([\s\S]+))?$/i,
  );
  if (!match) return null;

  const keyword = match[1].toUpperCase();
  const invoiceCode = match[2].toUpperCase();
  const note = sanitizeText(match[3] || '', VALIDATION_LIMITS.ADMIN_NOTE_MAX);

  let targetStatus: OrderStatus = 'completed';
  if (keyword === 'PROSES' || keyword === 'PROCESS') targetStatus = 'processing';
  else if (keyword === 'BATAL' || keyword === 'CANCEL') targetStatus = 'cancelled';

  return {
    invoiceCode,
    targetStatus,
    note:
      note ||
      (targetStatus === 'completed'
        ? 'Transaksi diselesaikan via WhatsApp AVE STORE.'
        : targetStatus === 'processing'
          ? 'Pembayaran diterima via WhatsApp, pesanan sedang diproses.'
          : 'Pesanan dibatalkan via WhatsApp.'),
  };
}

