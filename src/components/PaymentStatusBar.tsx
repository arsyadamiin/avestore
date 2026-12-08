import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Image as ImageIcon,
  Landmark,
  QrCode,
  ShoppingBag,
  Smartphone,
  Wrench,
  X,
} from 'lucide-react';
import type { PaymentMethod } from '../types/store';
import { summarizePaymentAvailability } from '../utils/storeLogic';
import { QrisCard } from './QrisCard';

interface PaymentStatusBarProps {
  methods: PaymentMethod[];
  onOrderWithMethod: (method: PaymentMethod) => void;
}

function CategoryIcon({ category }: { category: PaymentMethod['category'] }) {
  if (category === 'qris') return <QrCode className="w-4 h-4 shrink-0" aria-hidden="true" />;
  if (category === 'bank') return <Landmark className="w-4 h-4 shrink-0" aria-hidden="true" />;
  return <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />;
}

export function PaymentStatusBar({ methods, onOrderWithMethod }: PaymentStatusBarProps) {
  const [selectedMethodId, setSelectedMethodId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const summary = summarizePaymentAvailability(methods);
  const selectedMethod = methods.find((m) => m.id === selectedMethodId) || null;
  const shouldShowQrisCard = Boolean(
    selectedMethod &&
      (selectedMethod.category === 'qris' ||
        (selectedMethod.qrImageUrl && selectedMethod.qrImageUrl.trim().length > 0)),
  );

  const handleCopy = async (method: PaymentMethod) => {
    try {
      await navigator.clipboard.writeText(method.accountNumber);
      setCopiedId(method.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setCopiedId(null);
    }
  };

  return (
    <section
      id="payment-status"
      aria-label="Sarana status pembayaran otomatis"
      className="bg-[#1E1B4B] text-white border-b-4 border-[#1D4ED8]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5">
        {/* Top Row: Clear Title + Live Summary */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[#312E81]">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-[#5B21B6] inline-flex items-center justify-center shrink-0">
              <CreditCard className="w-4 h-4 text-[#BFDBFE]" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold tracking-tight text-white leading-tight">
                Status Payment Otomatis
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-[#E0E7FF] tabular-nums">
            <span className="font-semibold text-[#86EFAC]">{summary.readyCount} Metode Ready</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-[#FDE68A]">{summary.maintenanceCount} Sedang Maintenance</span>
            <span aria-hidden="true" className="hidden sm:inline">·</span>
            <span className="text-[#BFDBFE] w-full sm:w-auto">
              Klik metode untuk detail nomor &amp; foto QRIS
            </span>
          </div>
        </div>

        {/* Payment Channels Strip with Tactile Spring Hover */}
        <div
          className={`mt-4 grid gap-2.5 ${
            methods.length <= 1
              ? 'grid-cols-1 sm:max-w-xs'
              : methods.length === 2
                ? 'grid-cols-2 sm:max-w-xl'
                : methods.length <= 4
                  ? 'grid-cols-2 sm:grid-cols-4'
                  : methods.length <= 6
                    ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6'
                    : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-7'
          }`}
          data-testid="payment-status-grid"
        >
          {methods.map((method, idx) => {
            const isReady = method.status === 'ready';
            const isSelected = selectedMethodId === method.id;
            const hasQr = Boolean(method.qrImageUrl && method.qrImageUrl.trim().length > 0);
            const isOddLastOnMobile =
              methods.length % 2 === 1 && idx === methods.length - 1;
            return (
              <motion.button
                key={method.id}
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                transition={{ type: 'spring', stiffness: 460, damping: 28 }}
                onClick={() =>
                  setSelectedMethodId((prev) => (prev === method.id ? null : method.id))
                }
                aria-expanded={isSelected}
                aria-label={`${method.name} status ${isReady ? 'Ready' : 'Maintenance'}`}
                className={`text-left p-3 rounded-xl border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                  isOddLastOnMobile ? 'col-span-2 sm:col-span-1' : ''
                } ${
                  isSelected
                    ? 'bg-white text-[#0F172A] border-white shadow-[3px_3px_0_0_#1D4ED8]'
                    : isReady
                      ? 'bg-[#2E1065] hover:bg-[#3B0764] text-white border-[#5B21B6]'
                      : 'bg-[#172554] hover:bg-[#1E3A8A] text-[#CBD5E1] border-[#334155]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span
                    className={`inline-flex items-center gap-1 ${
                      isSelected
                        ? 'text-[#5B21B6]'
                        : isReady
                          ? 'text-[#93C5FD]'
                          : 'text-[#FCD34D]'
                    }`}
                  >
                    <CategoryIcon category={method.category} />
                    {hasQr && (
                      <ImageIcon className="w-3 h-3 opacity-85" aria-hidden="true" />
                    )}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold whitespace-nowrap ${
                      isSelected
                        ? isReady
                          ? 'text-[#15803D]'
                          : 'text-[#B45309]'
                        : isReady
                          ? 'text-[#86EFAC]'
                          : 'text-[#FDE68A]'
                    }`}
                  >
                    {isReady ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <Wrench className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
                    {isReady ? 'Ready' : 'Maintenance'}
                  </span>
                </div>
                <div className="font-semibold text-sm truncate">{method.name}</div>
                <div
                  className={`text-[11px] mt-0.5 tabular-nums ${
                    isSelected ? 'text-[#475569]' : 'text-[#C7D2FE]'
                  }`}
                >
                  {method.feePercent > 0 ? `Fee ${method.feePercent}%` : 'Tanpa biaya admin'}
                </div>
              </motion.button>
            );
          })}
        </div>

        {/* Smoothly Animated Expanded Detail Panel (with QRIS Photo Card) */}
        <AnimatePresence initial={false}>
          {selectedMethod && (
            <motion.div
              key={selectedMethod.id}
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="mt-4 bg-white text-[#0F172A] border-2 border-[#1D4ED8] rounded-2xl p-4 sm:p-5 shadow-[4px_4px_0_0_#0F172A]"
              data-testid="payment-detail-panel"
            >
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
                <div className="flex flex-col sm:flex-row sm:items-center gap-5 flex-1 min-w-0">
                  {shouldShowQrisCard && (
                    <QrisCard method={selectedMethod} compact />
                  )}

                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                      <span
                        className={
                          selectedMethod.status === 'ready'
                            ? 'text-[#15803D]'
                            : 'text-[#B45309]'
                        }
                      >
                        {selectedMethod.status === 'ready'
                          ? 'Siap Digunakan (Ready)'
                          : 'Sedang Maintenance'}
                      </span>
                      <span aria-hidden="true" className="text-[#94A3B8]">
                        ·
                      </span>
                      <span className="text-[#475569]">
                        Atas Nama: {selectedMethod.accountHolder}
                      </span>
                      <span aria-hidden="true" className="text-[#94A3B8]">
                        ·
                      </span>
                      <span className="text-[#475569] tabular-nums">
                        Biaya: {selectedMethod.feePercent}%
                      </span>
                    </div>

                    <h3 className="font-display text-lg sm:text-xl font-bold text-[#0F172A]">
                      {selectedMethod.name}
                    </h3>

                    {selectedMethod.status === 'ready' ? (
                      <p className="font-mono text-sm sm:text-base font-semibold text-[#1D4ED8] tracking-wide break-all">
                        {selectedMethod.accountNumber}
                      </p>
                    ) : (
                      <p className="text-sm text-[#92400E] max-w-2xl leading-relaxed">
                        {selectedMethod.maintenanceNote ||
                          'Channel pembayaran ini sedang dalam pemeliharaan sementara. Silakan pilih metode lain berstatus Ready.'}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {selectedMethod.status === 'ready' && (
                    <>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        onClick={() => handleCopy(selectedMethod)}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold border border-[#1D4ED8] text-[#1D4ED8] hover:bg-[#EFF6FF] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {copiedId === selectedMethod.id ? (
                          <>
                            <Check className="w-4 h-4" aria-hidden="true" />
                            Nomor Tersalin
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4" aria-hidden="true" />
                            Salin Nomor
                          </>
                        )}
                      </motion.button>

                      <motion.button
                        type="button"
                        whileHover={{ y: -1 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => onOrderWithMethod(selectedMethod)}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-[#5B21B6] text-white hover:bg-[#4C1D95] shadow-[2px_2px_0_0_#1E1B4B] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                        Pesan via {selectedMethod.name}
                      </motion.button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => setSelectedMethodId(null)}
                    aria-label="Tutup detail metode pembayaran"
                    className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#CBD5E1] text-[#475569] hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
