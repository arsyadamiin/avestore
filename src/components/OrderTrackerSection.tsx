import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  Search,
  XCircle,
} from 'lucide-react';
import type { OrderTrackingRecord } from '../types/store';
import { lookupOrderByInvoice } from '../services/storeApi';
import { formatIDR, getOrderStatusLabel, INVOICE_REGEX } from '../utils/storeLogic';

interface OrderTrackerSectionProps {
  recentInvoiceCode?: string | null;
}

const TRACKER_STEPS = [
  { key: 'pending', label: 'Pesanan Dibuat & Menunggu Pembayaran' },
  { key: 'processing', label: 'Pembayaran Diverifikasi & Diproses' },
  { key: 'completed', label: 'Pesanan Selesai & Terkirim' },
] as const;

export function OrderTrackerSection({ recentInvoiceCode }: OrderTrackerSectionProps) {
  const [queryCode, setQueryCode] = useState(recentInvoiceCode || '');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<OrderTrackingRecord | null>(null);
  const [searchedCode, setSearchedCode] = useState<string | null>(null);

  const performLookup = async (rawCode: string) => {
    const clean = rawCode.trim().toUpperCase();
    setErrorMsg(null);
    setResult(null);
    setSearchedCode(clean);

    if (!clean) {
      setErrorMsg('Masukkan kode invoice terlebih dahulu (contoh: AVE-8K4M2P9Q).');
      return;
    }
    if (!INVOICE_REGEX.test(clean)) {
      setErrorMsg('Format kode invoice tidak sesuai. Gunakan format AVE-XXXXXXXX.');
      return;
    }

    setLoading(true);
    try {
      const record = await lookupOrderByInvoice(clean);
      if (!record) {
        setErrorMsg(
          `Kode invoice ${clean} tidak ditemukan. Periksa kembali email konfirmasi Anda.`,
        );
      } else {
        setResult(record);
      }
    } catch {
      setErrorMsg('Gagal memeriksa status pesanan saat ini. Coba beberapa saat lagi.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (recentInvoiceCode) {
      setQueryCode(recentInvoiceCode);
      void performLookup(recentInvoiceCode);
    }
  }, [recentInvoiceCode]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void performLookup(queryCode);
  };

  const activeStepIndex =
    result?.status === 'completed'
      ? 2
      : result?.status === 'processing'
        ? 1
        : result?.status === 'pending'
          ? 0
          : -1;

  return (
    <section
      id="cek-pesanan"
      aria-labelledby="cek-pesanan-heading"
      className="py-16 sm:py-20 bg-white border-y border-[#DDDCEB]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Left Column: Heading & Quick Sample Lookup */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 'some' }}
            transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-5 space-y-4"
          >
            <p className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8]">
              Transparansi Pesanan Real-Time
            </p>
            <h2
              id="cek-pesanan-heading"
              className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F172A] tracking-tight"
              style={{ textWrap: 'balance' }}
            >
              Cek Status Pesanan Otomatis Tanpa Login
            </h2>
            <p className="text-sm sm:text-base text-[#475569] leading-relaxed">
              Masukkan kode invoice yang dikirim otomatis ke email Anda. Data pribadi seperti email dan nomor kontak tetap terlindungi dan tidak ditampilkan ke publik.
            </p>

            <div className="pt-2">
              <span className="text-xs font-semibold text-[#475569] block mb-2.5">
                Coba contoh kode invoice:
              </span>
              <div className="flex flex-wrap gap-2">
                {['AVE-8K4M2P9Q', 'AVE-3N7W5R2X'].map((sample) => (
                  <motion.button
                    key={sample}
                    type="button"
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => {
                      setQueryCode(sample);
                      void performLookup(sample);
                    }}
                    className="px-3.5 py-2 rounded-lg font-mono text-xs font-semibold border border-[#CBD5E1] bg-[#F6F7FB] text-[#1D4ED8] hover:border-[#1D4ED8] hover:bg-[#EFF6FF] transition-colors cursor-pointer"
                  >
                    {sample}
                  </motion.button>
                ))}
              </div>
            </div>
          </motion.div>

          {/* Right Column: Search Form & Live Status Result */}
          <div className="lg:col-span-7 space-y-5">
            <form onSubmit={handleSubmit} noValidate className="flex flex-col sm:flex-row gap-3">
              <label htmlFor="invoice-lookup-input" className="sr-only">
                Kode Invoice Pesanan
              </label>
              <input
                id="invoice-lookup-input"
                type="text"
                value={queryCode}
                onChange={(e) => setQueryCode(e.target.value.toUpperCase())}
                placeholder="Masukkan kode invoice (contoh: AVE-8K4M2P9Q)"
                className="flex-1 h-12 px-4 rounded-xl border-2 border-[#CBD5E1] bg-[#F6F7FB] font-mono text-sm text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#5B21B6] transition-colors"
              />
              <motion.button
                type="submit"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.98 }}
                disabled={loading}
                className="h-12 px-6 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold shadow-[3px_3px_0_0_#1E1B4B] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Search className="w-4 h-4" aria-hidden="true" />
                )}
                Lacak Pesanan
              </motion.button>
            </form>

            <AnimatePresence mode="wait">
              {errorMsg && (
                <motion.div
                  key="tracker-error"
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  role="alert"
                  className="bg-[#FEE2E2] border border-[#FCA5A5] rounded-xl text-[#991B1B] px-4 py-3 text-sm flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{errorMsg}</span>
                </motion.div>
              )}

              {result && (
                <motion.div
                  key={result.invoiceCode}
                  initial={{ opacity: 0, y: 10, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                  className="border-2 border-[#5B21B6] rounded-2xl bg-[#F6F7FB] p-5 sm:p-6 space-y-5 shadow-[4px_4px_0_0_#1E1B4B]"
                  data-testid="tracker-result-card"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[#DDDCEB]">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-[#475569]">
                        <span className="font-mono font-semibold text-[#1D4ED8]">
                          {result.invoiceCode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{result.paymentMethodName}</span>
                      </div>
                      <h3 className="font-display text-lg font-bold text-[#0F172A] mt-1">
                        {result.productName}
                      </h3>
                    </div>

                    <div className="text-left sm:text-right">
                      <span className="font-mono text-base font-bold text-[#5B21B6] block tabular-nums">
                        {formatIDR(result.amount)}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold mt-1 ${
                          result.status === 'completed'
                            ? 'text-[#15803D]'
                            : result.status === 'cancelled'
                              ? 'text-[#B91C1C]'
                              : result.status === 'processing'
                                ? 'text-[#1D4ED8]'
                                : 'text-[#B45309]'
                        }`}
                      >
                        {result.status === 'completed' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : result.status === 'cancelled' ? (
                          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        {getOrderStatusLabel(result.status)}
                      </span>
                    </div>
                  </div>

                  {/* Progress Steps */}
                  {result.status !== 'cancelled' ? (
                    <ol className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {TRACKER_STEPS.map((step, index) => {
                        const isDone = index <= activeStepIndex;
                        return (
                          <motion.li
                            key={step.key}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: index * 0.06 }}
                            className={`p-3.5 rounded-xl border transition-colors ${
                              isDone
                                ? 'bg-[#5B21B6] border-[#5B21B6] text-white'
                                : 'bg-white border-[#DDDCEB] text-[#64748B]'
                            }`}
                          >
                            <div className="text-[11px] font-mono font-semibold mb-1 opacity-85">
                              0{index + 1}.
                            </div>
                            <div className="text-xs font-semibold leading-snug">
                              {step.label}
                            </div>
                          </motion.li>
                        );
                      })}
                    </ol>
                  ) : (
                    <div className="bg-[#FEE2E2] border border-[#FCA5A5] rounded-xl p-3.5 text-xs text-[#991B1B] font-medium">
                      Pesanan ini telah dibatalkan oleh admin. Hubungi kami melalui form Feedback jika membutuhkan bantuan.
                    </div>
                  )}

                  {result.adminNote && (
                    <div className="bg-white border border-[#DDDCEB] rounded-xl p-4">
                      <span className="text-xs font-semibold text-[#1D4ED8] block mb-1">
                        Catatan Admin AVE STORE
                      </span>
                      <p className="text-sm text-[#334155] leading-relaxed">
                        {result.adminNote}
                      </p>
                    </div>
                  )}
                </motion.div>
              )}

              {!result && !errorMsg && !searchedCode && (
                <motion.div
                  key="tracker-empty"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="border-2 border-dashed border-[#CBD5E1] rounded-2xl bg-[#F6F7FB] p-6 text-sm text-[#64748B]"
                >
                  Hasil pelacakan pesanan akan muncul secara otomatis di sini setelah Anda memasukkan kode invoice.
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}
