import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  MailCheck,
  MessageCircle,
  Search,
  Wrench,
  X,
} from 'lucide-react';
import type { PaymentMethod, ProductItem } from '../types/store';
import {
  buildWhatsAppOrderUrl,
  calculateOrderTotal,
  formatIDR,
  validateOrderInput,
} from '../utils/storeLogic';
import { createOrderWithTracking } from '../services/storeApi';
import { QrisCard } from './QrisCard';

interface OrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: ProductItem[];
  paymentMethods: PaymentMethod[];
  storeWhatsapp: string;
  initialProduct?: ProductItem | null;
  initialPaymentMethod?: PaymentMethod | null;
  onOrderCreated: (invoiceCode: string) => void;
}

export function OrderModal({
  isOpen,
  onClose,
  products,
  paymentMethods,
  storeWhatsapp,
  initialProduct,
  initialPaymentMethod,
  onOrderCreated,
}: OrderModalProps) {
  const readyMethods = paymentMethods.filter((m) => m.status === 'ready');
  const [selectedProductId, setSelectedProductId] = useState(
    initialProduct?.id || products[0]?.id || '',
  );
  const [selectedMethodId, setSelectedMethodId] = useState(
    initialPaymentMethod?.status === 'ready'
      ? initialPaymentMethod.id
      : readyMethods[0]?.id || '',
  );
  const [quantity, setQuantity] = useState(1);
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerContact, setCustomerContact] = useState('');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [copiedInvoice, setCopiedInvoice] = useState(false);

  const [receipt, setReceipt] = useState<{
    invoiceCode: string;
    customerName: string;
    productName: string;
    quantity: number;
    paymentMethod: PaymentMethod;
    total: number;
    customerEmail: string;
    notes: string;
    emailDeliveryMode: 'smtp' | 'sandbox' | 'unavailable';
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setReceipt(null);
    if (initialProduct) {
      setSelectedProductId(initialProduct.id);
    } else if (!products.find((p) => p.id === selectedProductId) && products[0]) {
      setSelectedProductId(products[0].id);
    }
    if (initialPaymentMethod && initialPaymentMethod.status === 'ready') {
      setSelectedMethodId(initialPaymentMethod.id);
    } else if (!paymentMethods.find((m) => m.id === selectedMethodId && m.status === 'ready')) {
      setSelectedMethodId(readyMethods[0]?.id || '');
    }
  }, [isOpen, initialProduct, initialPaymentMethod, products]);

  const selectedProduct =
    products.find((p) => p.id === selectedProductId) || products[0];
  const selectedMethod = paymentMethods.find((m) => m.id === selectedMethodId);
  const pricing = calculateOrderTotal(
    selectedProduct?.price || 0,
    quantity,
    selectedMethod?.feePercent || 0,
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedProduct) {
      setErrorMsg('Belum ada produk yang tersedia saat ini.');
      return;
    }

    const validationError = validateOrderInput({
      customerName,
      customerEmail,
      customerContact,
      quantity,
      paymentMethod: selectedMethod,
      notes,
    });

    if (validationError || !selectedMethod) {
      setErrorMsg(validationError || 'Pilih metode pembayaran berstatus Ready.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await createOrderWithTracking({
        customerName,
        customerEmail,
        customerContact,
        productId: selectedProduct.id,
        productName: selectedProduct.name,
        quantity,
        amount: pricing.total,
        paymentMethod: selectedMethod,
        notes,
      });

      setReceipt({
        invoiceCode: result.invoiceCode,
        customerName: customerName.trim(),
        productName: selectedProduct.name,
        quantity,
        paymentMethod: selectedMethod,
        total: pricing.total,
        customerEmail: customerEmail.trim().toLowerCase(),
        notes: notes.trim(),
        emailDeliveryMode: result.emailDeliveryMode,
      });
      onOrderCreated(result.invoiceCode);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? 'Gagal menyimpan pesanan. Pastikan metode pembayaran Ready dan coba lagi.'
          : 'Terjadi kesalahan saat memproses pesanan.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyInvoice = async () => {
    if (!receipt) return;
    try {
      await navigator.clipboard.writeText(receipt.invoiceCode);
      setCopiedInvoice(true);
      setTimeout(() => setCopiedInvoice(false), 2000);
    } catch {
      setCopiedInvoice(false);
    }
  };

  const receiptHasQris = Boolean(
    receipt &&
      (receipt.paymentMethod.category === 'qris' ||
        (receipt.paymentMethod.qrImageUrl &&
          receipt.paymentMethod.qrImageUrl.trim().length > 0)),
  );

  const waOrderUrl = receipt
    ? buildWhatsAppOrderUrl({
        storeWhatsapp,
        invoiceCode: receipt.invoiceCode,
        customerName: receipt.customerName,
        productName: receipt.productName,
        quantity: receipt.quantity,
        paymentMethodName: receipt.paymentMethod.name,
        totalAmount: receipt.total,
        notes: receipt.notes,
        siteOrigin: typeof window !== 'undefined' ? window.location.origin : 'https://avestore.lol',
      })
    : null;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-[#0F172A]/70 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="order-modal-title"
        >
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border-2 border-[#5B21B6] rounded-2xl w-full max-w-2xl my-8 overflow-hidden shadow-[6px_6px_0_0_#1E1B4B]"
          >
            {/* Solid Purple Modal Header */}
            <div className="bg-[#5B21B6] text-white px-6 py-4 flex items-center justify-between gap-4">
              <div>
                <h2 id="order-modal-title" className="font-display text-lg font-bold">
                  {receipt ? 'Pesanan Otomatis Tercatat' : 'Buat Pesanan Otomatis — AVE STORE'}
                </h2>
                <p className="text-xs text-[#E9D5FF] mt-0.5">
                  Invoice &amp; update status dikirim otomatis ke email Anda
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup jendela pemesanan"
                className="w-9 h-9 rounded-lg inline-flex items-center justify-center border border-[#7C3AED] text-white hover:bg-[#4C1D95] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {receipt ? (
              <div className="p-6 space-y-5" data-testid="order-receipt">
                <div className="bg-[#F1EFFB] border border-[#C4B5FD] rounded-xl p-4 flex items-start gap-3">
                  <MailCheck className="w-5 h-5 text-[#5B21B6] shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="text-sm text-[#1E1B4B]">
                    <p className="font-semibold">Notifikasi Email Otomatis Diproses</p>
                    <p className="text-xs text-[#475569] mt-1">
                      Konfirmasi untuk{' '}
                      <span className="font-medium text-[#0F172A]">{receipt.customerEmail}</span>{' '}
                      dan alert Dashboard Admin telah dicatat
                      {receipt.emailDeliveryMode === 'smtp'
                        ? ' dan dikirim melalui SMTP.'
                        : ' pada antrean Sandbox Preview (siap SMTP live).'}
                    </p>
                  </div>
                </div>

                <div className="border border-[#DDDCEB] rounded-xl p-4 space-y-4">
                  <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
                    <div>
                      <span className="text-xs text-[#475569] block">Kode Invoice</span>
                      <span
                        className="font-mono text-lg font-bold text-[#1D4ED8]"
                        data-testid="receipt-invoice-code"
                      >
                        {receipt.invoiceCode}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyInvoice}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-[#1D4ED8] text-[#1D4ED8] hover:bg-[#EFF6FF] cursor-pointer whitespace-nowrap"
                    >
                      {copiedInvoice ? (
                        <>
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          Tersalin
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          Salin Kode
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-4 items-start">
                    {receiptHasQris && (
                      <QrisCard method={receipt.paymentMethod} compact />
                    )}

                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm flex-1 w-full">
                      <div>
                        <dt className="text-xs text-[#64748B]">Produk / Layanan</dt>
                        <dd className="font-semibold text-[#0F172A] mt-0.5">
                          {receipt.productName}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#64748B]">Total Pembayaran</dt>
                        <dd className="font-mono font-bold text-[#5B21B6] mt-0.5 tabular-nums">
                          {formatIDR(receipt.total)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#64748B]">
                          Tujuan Pembayaran ({receipt.paymentMethod.name})
                        </dt>
                        <dd className="font-mono font-semibold text-[#0F172A] mt-0.5 break-all">
                          {receipt.paymentMethod.accountNumber}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#64748B]">Atas Nama</dt>
                        <dd className="font-semibold text-[#0F172A] mt-0.5">
                          {receipt.paymentMethod.accountHolder}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>

                {waOrderUrl && (
                  <div className="bg-[#EFF6FF] border-2 border-[#1D4ED8] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-[#1E1B4B]">
                        Lanjut Transaksi &amp; Kirim Bukti via WhatsApp
                      </p>
                      <p className="text-xs text-[#334155] leading-relaxed">
                        Pesan otomatis sudah memuat kode invoice dan tautan Selesai Cepat khusus Admin agar begitu transaksi WA beres, status di website langsung sinkron menjadi Selesai.
                      </p>
                    </div>
                    <a
                      href={waOrderUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid="wa-handoff-btn"
                      className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#5B21B6] hover:bg-[#4C1D95] text-white text-xs font-bold shadow-[3px_3px_0_0_#1E1B4B] transition-colors whitespace-nowrap shrink-0"
                    >
                      <MessageCircle className="w-4 h-4" aria-hidden="true" />
                      Konfirmasi di WhatsApp
                    </a>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2.5 rounded-lg text-sm font-semibold border border-[#CBD5E1] text-[#334155] hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    Tutup
                  </button>
                  <a
                    href="#cek-pesanan"
                    onClick={onClose}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-[#1D4ED8] text-white hover:bg-[#1E40AF] shadow-[2px_2px_0_0_#1E1B4B] transition-colors"
                  >
                    <Search className="w-4 h-4" aria-hidden="true" />
                    Lacak Status Pesanan Ini
                  </a>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="p-6 space-y-5">
                {errorMsg && (
                  <div
                    role="alert"
                    className="bg-[#FEE2E2] border border-[#FCA5A5] rounded-xl text-[#991B1B] px-4 py-3 text-sm flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="order-product"
                      className="block text-xs font-semibold text-[#334155] mb-1.5"
                    >
                      Pilih Layanan / Produk
                    </label>
                    <select
                      id="order-product"
                      value={selectedProductId}
                      onChange={(e) => setSelectedProductId(e.target.value)}
                      className="w-full h-11 px-3 rounded-lg border border-[#CBD5E1] bg-white text-sm text-[#0F172A] focus:outline-none focus:border-[#5B21B6]"
                    >
                      {products.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name} — {formatIDR(item.price)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="order-qty"
                      className="block text-xs font-semibold text-[#334155] mb-1.5"
                    >
                      Jumlah
                    </label>
                    <input
                      id="order-qty"
                      type="number"
                      min={1}
                      max={99}
                      value={quantity}
                      onChange={(e) =>
                        setQuantity(Math.max(1, Math.min(99, Number(e.target.value) || 1)))
                      }
                      className="w-full h-11 px-3 rounded-lg border border-[#CBD5E1] bg-white text-sm font-mono tabular-nums text-[#0F172A] focus:outline-none focus:border-[#5B21B6]"
                    />
                  </div>
                </div>

                {/* Live Payment Method Selector */}
                <div>
                  <span className="block text-xs font-semibold text-[#334155] mb-2">
                    Pilih Metode Pembayaran (Otomatis Terkunci Jika Maintenance)
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {paymentMethods.map((method) => {
                      const isReady = method.status === 'ready';
                      const isActive = selectedMethodId === method.id;
                      return (
                        <button
                          key={method.id}
                          type="button"
                          disabled={!isReady}
                          onClick={() => setSelectedMethodId(method.id)}
                          className={`p-3 rounded-xl border text-left transition-all ${
                            !isReady
                              ? 'bg-[#F8FAFC] border-[#E2E8F0] text-[#94A3B8] cursor-not-allowed'
                              : isActive
                                ? 'bg-[#EFF6FF] border-2 border-[#1D4ED8] text-[#0F172A] shadow-[2px_2px_0_0_#1D4ED8] cursor-pointer'
                                : 'bg-white border-[#CBD5E1] text-[#0F172A] hover:border-[#5B21B6] cursor-pointer'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 text-[11px] font-semibold mb-1">
                            <span className={isReady ? 'text-[#15803D]' : 'text-[#B45309]'}>
                              {isReady ? 'Ready' : 'Maintenance'}
                            </span>
                            {isReady ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                            ) : (
                              <Wrench className="w-3.5 h-3.5 text-[#B45309]" aria-hidden="true" />
                            )}
                          </div>
                          <div className="text-sm font-semibold truncate">{method.name}</div>
                          <div className="text-[11px] text-[#64748B] tabular-nums">
                            {method.feePercent > 0 ? `Fee ${method.feePercent}%` : 'Fee 0%'}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="order-name"
                      className="block text-xs font-semibold text-[#334155] mb-1.5"
                    >
                      Nama Lengkap
                    </label>
                    <input
                      id="order-name"
                      type="text"
                      required
                      maxLength={60}
                      placeholder="Contoh: Raka Pratama"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full h-11 px-3 rounded-lg border border-[#CBD5E1] bg-white text-sm text-[#0F172A] focus:outline-none focus:border-[#5B21B6]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="order-email"
                      className="block text-xs font-semibold text-[#334155] mb-1.5"
                    >
                      Email (Untuk Notifikasi Otomatis)
                    </label>
                    <input
                      id="order-email"
                      type="email"
                      required
                      maxLength={120}
                      placeholder="nama@email.com"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      className="w-full h-11 px-3 rounded-lg border border-[#CBD5E1] bg-white text-sm text-[#0F172A] focus:outline-none focus:border-[#5B21B6]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="order-contact"
                      className="block text-xs font-semibold text-[#334155] mb-1.5"
                    >
                      WhatsApp / Telegram
                    </label>
                    <input
                      id="order-contact"
                      type="text"
                      required
                      maxLength={40}
                      placeholder="0812xxxx atau @username"
                      value={customerContact}
                      onChange={(e) => setCustomerContact(e.target.value)}
                      className="w-full h-11 px-3 rounded-lg border border-[#CBD5E1] bg-white text-sm text-[#0F172A] focus:outline-none focus:border-[#5B21B6]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="order-notes"
                      className="block text-xs font-semibold text-[#334155] mb-1.5"
                    >
                      Catatan Akun / Order (Opsional)
                    </label>
                    <input
                      id="order-notes"
                      type="text"
                      maxLength={400}
                      placeholder="Username tujuan atau detail tambahan"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full h-11 px-3 rounded-lg border border-[#CBD5E1] bg-white text-sm text-[#0F172A] focus:outline-none focus:border-[#5B21B6]"
                    />
                  </div>
                </div>

                {/* Pricing Summary Strip */}
                <div className="bg-[#F6F7FB] border border-[#DDDCEB] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="text-xs text-[#475569] space-y-1 tabular-nums">
                    <div>
                      Subtotal ({quantity}x):{' '}
                      <span className="font-semibold text-[#0F172A]">
                        {formatIDR(pricing.subtotal)}
                      </span>
                    </div>
                    <div>
                      Biaya Payment ({selectedMethod?.feePercent || 0}%):{' '}
                      <span className="font-semibold text-[#0F172A]">
                        {formatIDR(pricing.fee)}
                      </span>
                    </div>
                  </div>
                  <div className="text-left sm:text-right">
                    <span className="text-xs text-[#475569] block">Total Tagihan</span>
                    <span className="font-mono text-xl font-bold text-[#5B21B6] tabular-nums">
                      {formatIDR(pricing.total)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-1">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2.5 rounded-lg text-sm font-semibold border border-[#CBD5E1] text-[#334155] hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    Batal
                  </button>
                  <motion.button
                    type="submit"
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.98 }}
                    disabled={submitting || readyMethods.length === 0}
                    className="px-6 py-2.5 rounded-lg text-sm font-semibold bg-[#5B21B6] text-white hover:bg-[#4C1D95] shadow-[2px_2px_0_0_#1E1B4B] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    {submitting ? 'Membuat Pesanan...' : 'Buat Pesanan & Kirim Invoice'}
                  </motion.button>
                </div>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
