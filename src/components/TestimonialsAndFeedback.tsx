import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  Star,
} from 'lucide-react';
import type { FeedbackCategory, ProductItem, TestimonialRecord } from '../types/store';
import {
  computeTestimonialStats,
  validateFeedbackInput,
  validateTestimonialInput,
} from '../utils/storeLogic';
import { submitFeedback, submitTestimonial } from '../services/storeApi';

interface TestimonialsAndFeedbackProps {
  products: ProductItem[];
  testimonials: TestimonialRecord[];
  onTestimonialSubmitted: (item: TestimonialRecord) => void;
}

const VERIFIED_BANNER_IMG =
  '/src/assets/images/avestore_verified_banner_1796694640146.jpg';

export function TestimonialsAndFeedback({
  products,
  testimonials,
  onTestimonialSubmitted,
}: TestimonialsAndFeedbackProps) {
  // Testimonials Filter & Submission State
  const [filterMode, setFilterMode] = useState<'all' | 'five' | 'verified'>('all');
  const [showTestiForm, setShowTestiForm] = useState(false);
  const [tName, setTName] = useState('');
  const [tProduct, setTProduct] = useState(products[0]?.name || 'Layanan AVE STORE');
  const [tRating, setTRating] = useState(5);
  const [tInvoice, setTInvoice] = useState('');
  const [tMessage, setTMessage] = useState('');
  const [tError, setTError] = useState<string | null>(null);
  const [tSuccess, setTSuccess] = useState<string | null>(null);
  const [tSubmitting, setTSubmitting] = useState(false);

  // Feedback Form State
  const [fName, setFName] = useState('');
  const [fEmail, setFEmail] = useState('');
  const [fCategory, setFCategory] = useState<FeedbackCategory>('saran');
  const [fMessage, setFMessage] = useState('');
  const [fError, setFError] = useState<string | null>(null);
  const [fSuccess, setFSuccess] = useState<string | null>(null);
  const [fSubmitting, setFSubmitting] = useState(false);
  const [bannerError, setBannerError] = useState(false);

  useEffect(() => {
    if (products.length > 0 && !products.some((p) => p.name === tProduct)) {
      setTProduct(products[0].name);
    }
  }, [products]);

  const stats = computeTestimonialStats(testimonials);

  const filteredTestimonials = testimonials.filter((item) => {
    if (item.status !== 'approved') return false;
    if (filterMode === 'five') return item.rating === 5;
    if (filterMode === 'verified') return item.isVerified;
    return true;
  });

  const handleTestimonialSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTError(null);
    setTSuccess(null);

    const validationError = validateTestimonialInput({
      customerName: tName,
      productName: tProduct,
      rating: tRating,
      message: tMessage,
      verifiedInvoice: tInvoice,
    });
    if (validationError) {
      setTError(validationError);
      return;
    }

    setTSubmitting(true);
    try {
      const res = await submitTestimonial({
        customerName: tName,
        productName: tProduct,
        rating: tRating,
        message: tMessage,
        verifiedInvoice: tInvoice,
      });

      onTestimonialSubmitted({
        id: res.id,
        customerName: tName.trim(),
        productName: tProduct.trim(),
        rating: tRating,
        message: tMessage.trim(),
        verifiedInvoice: res.isVerified ? tInvoice.trim().toUpperCase() : '',
        isVerified: res.isVerified,
        status: 'pending',
        adminReply: '',
        userId: 'guest',
      });

      setTSuccess(
        res.isVerified
          ? 'Testimoni terkirim dengan status Pembeli Terverifikasi! Menunggu persetujuan singkat di Dashboard Admin dan notifikasi email telah dikirim.'
          : 'Testimoni berhasil dikirim! Menunggu moderasi Admin agar tampil di halaman utama.',
      );
      setTName('');
      setTInvoice('');
      setTMessage('');
      setTRating(5);
    } catch {
      setTError('Gagal mengirim testimoni. Periksa koneksi Anda dan coba lagi.');
    } finally {
      setTSubmitting(false);
    }
  };

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFError(null);
    setFSuccess(null);

    const validationError = validateFeedbackInput({
      customerName: fName,
      customerEmail: fEmail,
      category: fCategory,
      message: fMessage,
    });
    if (validationError) {
      setFError(validationError);
      return;
    }

    setFSubmitting(true);
    try {
      const res = await submitFeedback({
        customerName: fName,
        customerEmail: fEmail,
        category: fCategory,
        message: fMessage,
      });
      setFSuccess(
        res.emailDeliveryMode === 'smtp'
          ? 'Feedback berhasil disimpan! Email tanda terima otomatis telah dikirim ke inbox Anda dan Admin AVE STORE.'
          : 'Feedback berhasil disimpan ke sistem! Notifikasi email otomatis telah dicatat di antrean pengiriman Admin.',
      );
      setFName('');
      setFEmail('');
      setFMessage('');
      setFCategory('saran');
    } catch {
      setFError('Gagal mengirim feedback. Silakan coba beberapa saat lagi.');
    } finally {
      setFSubmitting(false);
    }
  };

  return (
    <>
      {/* SECTION: TESTIMONI PELANGGAN */}
      <section
        id="testimoni"
        aria-labelledby="testimoni-heading"
        className="py-16 sm:py-20 ave-paper-grid"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-wider text-[#5B21B6]">
                Ulasan Pembeli AVE STORE
              </p>
              <h2
                id="testimoni-heading"
                className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F172A] tracking-tight"
                style={{ textWrap: 'balance' }}
              >
                Testimoni Terverifikasi dari Pelanggan
              </h2>
              <div className="flex flex-wrap items-center gap-2.5 text-sm text-[#475569] tabular-nums">
                <span className="font-semibold text-[#0F172A]">
                  {stats.averageRating.toFixed(1)} / 5.0 Rating Rata-rata
                </span>
                <span aria-hidden="true">·</span>
                <span>{stats.approvedCount} Testimoni Terbit</span>
                <span aria-hidden="true">·</span>
                <span>{stats.verifiedCount} Pembeli Terverifikasi Invoice</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Interactive Segmented Filter with Shared layoutId Highlight */}
              <div
                role="group"
                aria-label="Filter testimoni"
                className="inline-flex bg-white border border-[#DDDCEB] rounded-xl p-1"
              >
                {[
                  { key: 'all', label: 'Semua' },
                  { key: 'five', label: 'Bintang 5' },
                  { key: 'verified', label: 'Terverifikasi' },
                ].map((tab) => {
                  const active = filterMode === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setFilterMode(tab.key as 'all' | 'five' | 'verified')}
                      className={`relative px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                        active ? 'text-white' : 'text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="testiFilterIndicator"
                          transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                          className="absolute inset-0 bg-[#5B21B6] rounded-lg"
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => setShowTestiForm((prev) => !prev)}
                aria-expanded={showTestiForm}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs sm:text-sm font-semibold shadow-[2px_2px_0_0_#1E1B4B] transition-colors whitespace-nowrap cursor-pointer"
              >
                <MessageSquarePlus className="w-4 h-4" aria-hidden="true" />
                {showTestiForm ? 'Tutup Form' : 'Tulis Testimoni'}
              </motion.button>
            </div>
          </div>

          {/* Animated Inline Post Testimonial Form */}
          <AnimatePresence>
            {showTestiForm && (
              <motion.form
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                onSubmit={handleTestimonialSubmit}
                noValidate
                data-testid="testimonial-form"
                className="bg-white border-2 border-[#1D4ED8] rounded-2xl p-6 space-y-4 shadow-[4px_4px_0_0_#1E1B4B]"
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
                  <h3 className="font-display text-lg font-bold text-[#0F172A]">
                    Posting Testimoni Pelanggan
                  </h3>
                  <span className="text-xs text-[#475569]">
                    Masukkan kode invoice opsional untuk label Pembeli Terverifikasi otomatis
                  </span>
                </div>

                {tError && (
                  <div
                    role="alert"
                    className="bg-[#FEE2E2] border border-[#FCA5A5] rounded-xl text-[#991B1B] px-4 py-3 text-sm flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{tError}</span>
                  </div>
                )}

                {tSuccess && (
                  <div
                    role="status"
                    className="bg-[#DCFCE7] border border-[#86EFAC] rounded-xl text-[#166534] px-4 py-3 text-sm flex items-start gap-2.5"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{tSuccess}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label
                      htmlFor="testi-name"
                      className="block text-xs font-semibold text-[#334155] mb-1.5"
                    >
                      Nama / Inisial Anda
                    </label>
                    <input
                      id="testi-name"
                      type="text"
                      required
                      maxLength={60}
                      placeholder="Contoh: Reza Mahendra"
                      value={tName}
                      onChange={(e) => setTName(e.target.value)}
                      className="w-full h-11 px-3 rounded-lg border border-[#CBD5E1] bg-white text-sm text-[#0F172A] focus:outline-none focus:border-[#5B21B6]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="testi-product"
                      className="block text-xs font-semibold text-[#334155] mb-1.5"
                    >
                      Produk / Layanan yang Dibeli
                    </label>
                    <select
                      id="testi-product"
                      value={tProduct}
                      onChange={(e) => setTProduct(e.target.value)}
                      className="w-full h-11 px-3 rounded-lg border border-[#CBD5E1] bg-white text-sm text-[#0F172A] focus:outline-none focus:border-[#5B21B6]"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.name}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="testi-invoice"
                      className="block text-xs font-semibold text-[#334155] mb-1.5"
                    >
                      Kode Invoice (Opsional — Verifikasi Otomatis)
                    </label>
                    <input
                      id="testi-invoice"
                      type="text"
                      maxLength={32}
                      placeholder="AVE-XXXXXXXX"
                      value={tInvoice}
                      onChange={(e) => setTInvoice(e.target.value.toUpperCase())}
                      className="w-full h-11 px-3 rounded-lg border border-[#CBD5E1] bg-white font-mono text-sm text-[#0F172A] focus:outline-none focus:border-[#5B21B6]"
                    />
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-[#334155] mb-1.5">
                    Penilaian Anda ({tRating} dari 5 bintang)
                  </span>
                  <div
                    className="flex items-center gap-1.5"
                    role="radiogroup"
                    aria-label="Pilih rating bintang"
                  >
                    {[1, 2, 3, 4, 5].map((star) => (
                      <motion.button
                        key={star}
                        type="button"
                        whileTap={{ scale: 0.9 }}
                        onClick={() => setTRating(star)}
                        aria-label={`Beri ${star} bintang`}
                        aria-pressed={tRating === star}
                        className={`w-10 h-10 rounded-lg border inline-flex items-center justify-center transition-colors cursor-pointer ${
                          star <= tRating
                            ? 'bg-[#5B21B6] border-[#5B21B6] text-white'
                            : 'bg-white border-[#CBD5E1] text-[#94A3B8] hover:border-[#5B21B6]'
                        }`}
                      >
                        <Star
                          className="w-4 h-4"
                          fill={star <= tRating ? 'currentColor' : 'none'}
                          aria-hidden="true"
                        />
                      </motion.button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="testi-message"
                    className="block text-xs font-semibold text-[#334155] mb-1.5"
                  >
                    Ulasan Anda (Minimal 10 karakter)
                  </label>
                  <textarea
                    id="testi-message"
                    rows={3}
                    required
                    maxLength={600}
                    placeholder="Ceritakan pengalaman pembayaran, kecepatan proses, atau hasil pesanan Anda di AVE STORE..."
                    value={tMessage}
                    onChange={(e) => setTMessage(e.target.value)}
                    className="w-full p-3 rounded-lg border border-[#CBD5E1] bg-white text-sm text-[#0F172A] focus:outline-none focus:border-[#5B21B6]"
                  />
                </div>

                <div className="flex justify-end">
                  <motion.button
                    type="submit"
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.98 }}
                    disabled={tSubmitting}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#5B21B6] hover:bg-[#4C1D95] text-white text-sm font-semibold shadow-[2px_2px_0_0_#1E1B4B] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <Send className="w-4 h-4" aria-hidden="true" />
                    {tSubmitting ? 'Mengirim Testimoni...' : 'Kirim Testimoni'}
                  </motion.button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>

          {/* Testimonials Grid */}
          {filteredTestimonials.length === 0 ? (
            <div className="bg-white border border-[#DDDCEB] rounded-2xl p-10 text-center text-sm text-[#64748B]">
              Belum ada testimoni yang sesuai dengan filter yang dipilih.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6" data-testid="testimonials-grid">
              {filteredTestimonials.map((item, idx) => (
                <motion.article
                  key={item.id}
                  layout
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 'some' }}
                  transition={{ duration: 0.28, delay: Math.min(idx * 0.05, 0.2) }}
                  className="ave-card ave-card-hover p-6 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div
                        className="flex items-center gap-1 text-[#5B21B6]"
                        aria-label={`Rating ${item.rating} dari 5`}
                      >
                        {Array.from({ length: 5 }).map((_, starIdx) => (
                          <Star
                            key={starIdx}
                            className="w-4 h-4"
                            fill={starIdx < item.rating ? 'currentColor' : 'none'}
                            aria-hidden="true"
                          />
                        ))}
                      </div>

                      {item.isVerified && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8]">
                          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          Pembeli Terverifikasi
                        </span>
                      )}
                    </div>

                    <p className="text-sm sm:text-base text-[#1E293B] leading-relaxed">
                      &ldquo;{item.message}&rdquo;
                    </p>
                  </div>

                  <div className="space-y-3 pt-3 border-t border-[#F1F5F9]">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#475569]">
                      <span className="font-semibold text-[#0F172A] text-sm">
                        {item.customerName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.productName}</span>
                    </div>

                    {item.adminReply && (
                      <div className="bg-[#F1EFFB] border border-[#DDD6FE] rounded-xl p-3 text-xs text-[#312E81]">
                        <span className="font-semibold text-[#5B21B6] block mb-0.5">
                          Balasan AVE STORE
                        </span>
                        {item.adminReply}
                      </div>
                    )}
                  </div>
                </motion.article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* SECTION: CUSTOMER FEEDBACK CENTER */}
      <section
        id="feedback"
        aria-labelledby="feedback-heading"
        className="py-16 sm:py-20 bg-white border-t border-[#DDDCEB]"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            {/* Left Visual & Context Column */}
            <div className="lg:col-span-5 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8]">
                  Suara Pelanggan &amp; Bantuan Cepat
                </p>
                <h2
                  id="feedback-heading"
                  className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F172A] tracking-tight"
                  style={{ textWrap: 'balance' }}
                >
                  Kirim Feedback, Laporan Payment, atau Request Produk
                </h2>
                <p className="text-sm sm:text-base text-[#475569] leading-relaxed">
                  Setiap masukan langsung masuk ke Dashboard Admin dan memicu email tanda terima otomatis agar Anda yakin pesan sudah kami tangani.
                </p>
              </div>

              <div className="border-2 border-[#DDDCEB] rounded-2xl bg-[#F6F7FB] overflow-hidden shadow-[4px_4px_0_0_#1E1B4B]">
                {!bannerError ? (
                  <img
                    src={VERIFIED_BANNER_IMG}
                    alt="Kartu invoice dan identitas layanan AVE STORE dengan warna solid ungu dan biru"
                    referrerPolicy="no-referrer"
                    onError={() => setBannerError(true)}
                    className="w-full aspect-video object-cover"
                  />
                ) : (
                  <div className="w-full aspect-video bg-[#1E1B4B] flex items-center justify-center p-6 text-white font-display font-bold text-lg">
                    AVE STORE · avestore.lol
                  </div>
                )}
              </div>
            </div>

            {/* Right Structured Feedback Form */}
            <form
              onSubmit={handleFeedbackSubmit}
              noValidate
              data-testid="feedback-form"
              className="lg:col-span-7 bg-[#F6F7FB] border-2 border-[#DDDCEB] rounded-2xl p-6 sm:p-8 space-y-5"
            >
              <div>
                <h3 className="font-display text-xl font-bold text-[#0F172A]">
                  Formulir Feedback Pelanggan
                </h3>
                <p className="text-xs text-[#64748B] mt-1">
                  Alamat email Anda dijaga privasinya dan hanya digunakan untuk balasan resmi AVE STORE.
                </p>
              </div>

              {fError && (
                <div
                  role="alert"
                  className="bg-[#FEE2E2] border border-[#FCA5A5] rounded-xl text-[#991B1B] px-4 py-3 text-sm flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{fError}</span>
                </div>
              )}

              {fSuccess && (
                <div
                  role="status"
                  className="bg-[#DCFCE7] border border-[#86EFAC] rounded-xl text-[#166534] px-4 py-3 text-sm flex items-start gap-2.5"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{fSuccess}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="fb-name"
                    className="block text-xs font-semibold text-[#334155] mb-1.5"
                  >
                    Nama Anda
                  </label>
                  <input
                    id="fb-name"
                    type="text"
                    required
                    maxLength={60}
                    placeholder="Nama lengkap atau panggilan"
                    value={fName}
                    onChange={(e) => setFName(e.target.value)}
                    className="w-full h-11 px-3 rounded-lg border border-[#CBD5E1] bg-white text-sm text-[#0F172A] focus:outline-none focus:border-[#5B21B6]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="fb-email"
                    className="block text-xs font-semibold text-[#334155] mb-1.5"
                  >
                    Email Aktif
                  </label>
                  <input
                    id="fb-email"
                    type="email"
                    required
                    maxLength={120}
                    placeholder="nama@email.com"
                    value={fEmail}
                    onChange={(e) => setFEmail(e.target.value)}
                    className="w-full h-11 px-3 rounded-lg border border-[#CBD5E1] bg-white text-sm text-[#0F172A] focus:outline-none focus:border-[#5B21B6]"
                  />
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-[#334155] mb-2">
                  Kategori Feedback
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'saran', label: 'Saran Fitur' },
                    { id: 'kritik', label: 'Kritik Layanan' },
                    { id: 'pembayaran', label: 'Laporan Payment' },
                    { id: 'request_produk', label: 'Request Produk' },
                  ].map((cat) => (
                    <motion.button
                      key={cat.id}
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      onClick={() => setFCategory(cat.id as FeedbackCategory)}
                      className={`py-2.5 px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        fCategory === cat.id
                          ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white shadow-[2px_2px_0_0_#1E1B4B]'
                          : 'bg-white border-[#CBD5E1] text-[#334155] hover:border-[#5B21B6]'
                      }`}
                    >
                      {cat.label}
                    </motion.button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="fb-message"
                  className="block text-xs font-semibold text-[#334155] mb-1.5"
                >
                  Detail Pesan (Minimal 10 karakter)
                </label>
                <textarea
                  id="fb-message"
                  rows={4}
                  required
                  maxLength={1000}
                  placeholder="Tuliskan saran, kendala pembayaran, atau produk digital yang Anda harapkan hadir di AVE STORE..."
                  value={fMessage}
                  onChange={(e) => setFMessage(e.target.value)}
                  className="w-full p-3 rounded-lg border border-[#CBD5E1] bg-white text-sm text-[#0F172A] focus:outline-none focus:border-[#5B21B6]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <span className="text-xs text-[#64748B]">
                  Notifikasi email otomatis aktif untuk setiap feedback.
                </span>
                <motion.button
                  type="submit"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  disabled={fSubmitting}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#5B21B6] hover:bg-[#4C1D95] text-white text-sm font-semibold shadow-[2px_2px_0_0_#1E1B4B] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                  {fSubmitting ? 'Mengirim...' : 'Kirim Feedback'}
                </motion.button>
              </div>
            </form>
          </div>
        </div>
      </section>
    </>
  );
}
