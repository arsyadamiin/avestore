import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWhatsAppCompletionUrl,
  buildWhatsAppOrderUrl,
  calculateOrderTotal,
  computeTestimonialStats,
  formatIDR,
  generateInvoiceCode,
  INVOICE_REGEX,
  normalizeWhatsAppNumber,
  parseWhatsAppSyncCommand,
  slugifySafeId,
  summarizePaymentAvailability,
  validateFeedbackInput,
  validateOrderInput,
  validatePaymentMethodInput,
  validateProductInput,
  validateTestimonialInput,
  validateVaultItemInput,
} from './storeLogic';
import { isValidMediaUrl } from './imageCompress';
import type { PaymentMethod, TestimonialRecord } from '../types/store';

const readyPayment: PaymentMethod = {
  id: 'qris',
  name: 'QRIS All Payment',
  category: 'qris',
  status: 'ready',
  accountNumber: 'QRIS-AVESTORE-ID',
  accountHolder: 'AVE STORE DIGITAL',
  maintenanceNote: '',
  qrImageUrl: '',
  feePercent: 0.7,
  sortOrder: 1,
};

const maintenancePayment: PaymentMethod = {
  id: 'bca',
  name: 'Bank BCA',
  category: 'bank',
  status: 'maintenance',
  accountNumber: '8820194421',
  accountHolder: 'AVE STORE DIGITAL',
  maintenanceNote: 'Pemeliharaan mutasi otomatis',
  qrImageUrl: '',
  feePercent: 0,
  sortOrder: 2,
};

test('formatIDR formats Indonesian Rupiah cleanly', () => {
  assert.equal(formatIDR(50000), 'Rp 50.000');
  assert.equal(formatIDR(0), 'Rp 0');
  assert.equal(formatIDR(-500), 'Rp 0');
});

test('calculateOrderTotal computes subtotal, percentage fee, and total accurately', () => {
  const result = calculateOrderTotal(100000, 2, 1.5);
  assert.deepEqual(result, { subtotal: 200000, fee: 3000, total: 203000 });
});

test('generateInvoiceCode matches strict AVE-XXXXXXXX blueprint pattern', () => {
  const code = generateInvoiceCode(() => 0.42);
  assert.equal(INVOICE_REGEX.test(code), true);
  assert.equal(code.startsWith('AVE-'), true);
});

test('validateOrderInput blocks maintenance payment methods and invalid emails', () => {
  const errMaintenance = validateOrderInput({
    customerName: 'Raka Pratama',
    customerEmail: 'raka@avestore.lol',
    customerContact: '08123456789',
    quantity: 1,
    paymentMethod: maintenancePayment,
    notes: '',
  });
  assert.match(errMaintenance ?? '', /Maintenance/i);

  const errEmail = validateOrderInput({
    customerName: 'Raka Pratama',
    customerEmail: 'invalid-email',
    customerContact: '08123456789',
    quantity: 1,
    paymentMethod: readyPayment,
    notes: '',
  });
  assert.match(errEmail ?? '', /email/i);

  const valid = validateOrderInput({
    customerName: 'Raka Pratama',
    customerEmail: 'raka@avestore.lol',
    customerContact: '08123456789',
    quantity: 2,
    paymentMethod: readyPayment,
    notes: 'Proses cepat ya',
  });
  assert.equal(valid, null);
});

test('validateTestimonialInput validates rating range, message length, and optional invoice format', () => {
  assert.notEqual(
    validateTestimonialInput({
      customerName: 'A',
      productName: 'Nitro Boost',
      rating: 5,
      message: 'Sangat cepat dan aman sekali!',
      verifiedInvoice: '',
    }),
    null,
  );
  assert.notEqual(
    validateTestimonialInput({
      customerName: 'Nadia Putri',
      productName: 'Nitro Boost',
      rating: 5,
      message: 'Pelayanan cepat dan responsif!',
      verifiedInvoice: 'INVALID-123',
    }),
    null,
  );
  assert.equal(
    validateTestimonialInput({
      customerName: 'Nadia Putri',
      productName: 'Nitro Boost',
      rating: 5,
      message: 'Pelayanan cepat, status payment akurat, dan email konfirmasi langsung masuk!',
      verifiedInvoice: 'AVE-9X4K2M8P',
    }),
    null,
  );
});

test('validateFeedbackInput enforces email and message bounds', () => {
  assert.notEqual(
    validateFeedbackInput({
      customerName: 'Dika',
      customerEmail: 'dika@mail.com',
      category: 'saran',
      message: 'Pendek',
    }),
    null,
  );
  assert.equal(
    validateFeedbackInput({
      customerName: 'Dika',
      customerEmail: 'dika@mail.com',
      category: 'request_produk',
      message: 'Tolong tambahkan paket langganan cloud storage tahunan di AVE STORE.',
    }),
    null,
  );
});

test('isValidMediaUrl allows safe https and raster base64 while rejecting javascript/svg', () => {
  assert.equal(isValidMediaUrl(''), true);
  assert.equal(isValidMediaUrl('https://avestore.lol/qris.png'), true);
  assert.equal(isValidMediaUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isValidMediaUrl('javascript:alert(1)'), false);
  assert.equal(isValidMediaUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
});

test('validatePaymentMethodInput, validateProductInput, and validateVaultItemInput enforce schemas', () => {
  assert.equal(
    validatePaymentMethodInput({
      id: slugifySafeId('QRIS Utama'),
      name: 'QRIS Utama',
      category: 'qris',
      accountNumber: 'ID1026008841290',
      accountHolder: 'AVE STORE DIGITAL',
      qrImageUrl: 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4',
      feePercent: 0.7,
    }),
    null,
  );
  assert.notEqual(
    validatePaymentMethodInput({
      id: 'qris',
      name: 'QRIS',
      category: 'qris',
      accountNumber: 'ID1234',
      accountHolder: 'AVE',
      qrImageUrl: 'javascript:evil()',
      feePercent: 0,
    }),
    null,
  );

  assert.equal(
    validateProductInput({
      id: 'youtube-fam-1m',
      name: 'YouTube Premium Family (1 Bulan)',
      category: 'Hiburan',
      price: 25000,
      deliveryEstimate: 'Instan 5 menit',
      summary: 'Aktivasi invite resmi ke email pribadi Anda tanpa ganti password.',
    }),
    null,
  );

  assert.equal(
    validateVaultItemInput({
      title: 'Backup Supplier Nitro & Harga Modal',
      category: 'stok_akun',
      content: 'Supplier A: Rp 55.000 / bulan — kontak @supplier_resmi',
      attachmentUrl: '',
    }),
    null,
  );
});

test('summarizePaymentAvailability and computeTestimonialStats calculate totals accurately', () => {
  assert.deepEqual(summarizePaymentAvailability([readyPayment, maintenancePayment]), {
    readyCount: 1,
    maintenanceCount: 1,
    totalCount: 2,
  });

  const testimonials: TestimonialRecord[] = [
    {
      id: '1',
      customerName: 'Siti',
      productName: 'Canva Pro',
      rating: 5,
      message: 'Cepat banget prosesnya!',
      verifiedInvoice: 'AVE-11223344',
      isVerified: true,
      status: 'approved',
      adminReply: '',
      userId: 'guest',
    },
    {
      id: '2',
      customerName: 'Budi',
      productName: 'Spotify',
      rating: 4,
      message: 'Mantap dan amanah!',
      verifiedInvoice: '',
      isVerified: false,
      status: 'approved',
      adminReply: '',
      userId: 'guest',
    },
    {
      id: '3',
      customerName: 'Hidden',
      productName: 'Test',
      rating: 1,
      message: 'Pending item ignored in public average.',
      verifiedInvoice: '',
      isVerified: false,
      status: 'pending',
      adminReply: '',
      userId: 'guest',
    },
  ];
  assert.deepEqual(computeTestimonialStats(testimonials), {
    approvedCount: 2,
    verifiedCount: 1,
    averageRating: 4.5,
  });
});

test('WhatsApp helpers normalize phone numbers, build checkout/completion links, and parse bot sync commands', () => {
  assert.equal(normalizeWhatsAppNumber('0812-8840-2219'), '6281288402219');
  assert.equal(normalizeWhatsAppNumber('+62 813 1111 2222'), '6281311112222');
  assert.equal(normalizeWhatsAppNumber('@telegram_only'), '');

  const orderUrl = buildWhatsAppOrderUrl({
    storeWhatsapp: '0812-8840-2219',
    invoiceCode: 'AVE-8K4M2P9Q',
    customerName: 'Raka',
    productName: 'Canva Pro Invite (1 Tahun)',
    quantity: 1,
    paymentMethodName: 'QRIS All Payment',
    totalAmount: 45315,
    siteOrigin: 'https://avestore.lol',
  });
  assert.equal(orderUrl.startsWith('https://wa.me/6281288402219?text='), true);
  assert.match(decodeURIComponent(orderUrl), /AVE-8K4M2P9Q/);
  assert.match(decodeURIComponent(orderUrl), /\?wa_done=AVE-8K4M2P9Q/);

  const doneUrl = buildWhatsAppCompletionUrl({
    customerContact: '0856-9900-1122',
    invoiceCode: 'AVE-8K4M2P9Q',
    customerName: 'Raka',
    productName: 'Canva Pro Invite (1 Tahun)',
    siteOrigin: 'https://avestore.lol',
  });
  assert.equal(doneUrl.startsWith('https://wa.me/6285699001122?text='), true);
  assert.match(decodeURIComponent(doneUrl), /#testimoni/);

  assert.deepEqual(parseWhatsAppSyncCommand('SELESAI AVE-8K4M2P9Q Akun sudah dikirim via WA'), {
    invoiceCode: 'AVE-8K4M2P9Q',
    targetStatus: 'completed',
    note: 'Akun sudah dikirim via WA',
  });
  assert.deepEqual(parseWhatsAppSyncCommand('proses ave-3n7w5r2x'), {
    invoiceCode: 'AVE-3N7W5R2X',
    targetStatus: 'processing',
    note: 'Pembayaran diterima via WhatsApp, pesanan sedang diproses.',
  });
  assert.equal(parseWhatsAppSyncCommand('halo admin apa kabar'), null);
});

