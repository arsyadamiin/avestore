import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Download, Maximize2, QrCode, X } from 'lucide-react';
import type { PaymentMethod } from '../types/store';

interface QrisCardProps {
  method: PaymentMethod;
  compact?: boolean;
}

export function QrisCard({ method, compact = false }: QrisCardProps) {
  const [zoomOpen, setZoomOpen] = useState(false);
  const hasPhoto = Boolean(method.qrImageUrl && method.qrImageUrl.trim().length > 0);

  const handleDownload = () => {
    if (!method.qrImageUrl) return;
    const link = document.createElement('a');
    link.href = method.qrImageUrl;
    link.download = `qris-${method.id}.webp`;
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <>
      <div
        className={`bg-[#F6F7FB] border-2 border-[#DDDCEB] rounded-xl overflow-hidden ${
          compact ? 'w-full sm:w-56 shrink-0' : 'w-full max-w-xs'
        }`}
        data-testid="qris-photo-card"
      >
        {/* Solid Merchant Strip (Zero Gradient) */}
        <div className="bg-[#5B21B6] text-white px-3.5 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <QrCode className="w-3.5 h-3.5 text-[#BFDBFE] shrink-0" aria-hidden="true" />
            <span className="text-[11px] font-bold tracking-wide truncate">
              {method.name}
            </span>
          </div>
          <span className="text-[10px] font-mono text-[#E9D5FF] shrink-0">
            QRIS
          </span>
        </div>

        <div className="p-3.5 space-y-3">
          {hasPhoto ? (
            <button
              type="button"
              onClick={() => setZoomOpen(true)}
              aria-label={`Perbesar foto QR ${method.name}`}
              className="group relative block w-full bg-white border border-[#E2E8F0] rounded-lg p-2.5 cursor-pointer overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
            >
              <img
                src={method.qrImageUrl}
                alt={`Foto QRIS resmi ${method.name} atas nama ${method.accountHolder}`}
                referrerPolicy="no-referrer"
                className={`w-full object-contain mx-auto transition-transform duration-200 group-hover:scale-[1.02] ${
                  compact ? 'max-h-44' : 'max-h-60'
                }`}
              />
              <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D4ED8]">
                <Maximize2 className="w-3 h-3" aria-hidden="true" />
                Klik untuk perbesar
              </span>
            </button>
          ) : (
            <div className="bg-white border border-dashed border-[#C7CBE8] rounded-lg p-4 text-center space-y-2.5">
              {/* Crisp flat geometric QR placeholder (solid indigo, zero gradient) */}
              <svg
                viewBox="0 0 84 84"
                className="w-24 h-24 mx-auto text-[#1E1B4B]"
                aria-hidden="true"
              >
                <rect x="4" y="4" width="24" height="24" rx="3" fill="none" stroke="currentColor" strokeWidth="5" />
                <rect x="11" y="11" width="10" height="10" rx="1.5" fill="#5B21B6" />
                <rect x="56" y="4" width="24" height="24" rx="3" fill="none" stroke="currentColor" strokeWidth="5" />
                <rect x="63" y="11" width="10" height="10" rx="1.5" fill="#1D4ED8" />
                <rect x="4" y="56" width="24" height="24" rx="3" fill="none" stroke="currentColor" strokeWidth="5" />
                <rect x="11" y="63" width="10" height="10" rx="1.5" fill="#5B21B6" />
                <rect x="36" y="8" width="6" height="6" rx="1" fill="currentColor" />
                <rect x="36" y="20" width="6" height="12" rx="1" fill="#1D4ED8" />
                <rect x="44" y="36" width="12" height="6" rx="1" fill="currentColor" />
                <rect x="34" y="44" width="8" height="8" rx="1" fill="#5B21B6" />
                <rect x="56" y="42" width="8" height="14" rx="1" fill="currentColor" />
                <rect x="70" y="42" width="10" height="8" rx="1" fill="#1D4ED8" />
                <rect x="42" y="60" width="10" height="10" rx="1" fill="currentColor" />
                <rect x="58" y="64" width="8" height="16" rx="1" fill="#5B21B6" />
                <rect x="70" y="58" width="10" height="10" rx="1" fill="currentColor" />
                <rect x="70" y="72" width="10" height="8" rx="1" fill="#1D4ED8" />
              </svg>
              <div>
                <p className="text-xs font-bold text-[#0F172A]">{method.accountHolder}</p>
                <p className="text-[11px] font-mono text-[#1D4ED8] mt-0.5 break-words">
                  {method.accountNumber}
                </p>
                <p className="text-[10px] text-[#64748B] mt-1.5 leading-snug">
                  Foto QRIS belum diunggah. Admin dapat mengunggah foto QRIS manual di Dashboard Admin.
                </p>
              </div>
            </div>
          )}

          {hasPhoto && (
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setZoomOpen(true)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-[11px] font-semibold rounded-lg border border-[#1D4ED8] text-[#1D4ED8] bg-white hover:bg-[#EFF6FF] transition-colors cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                Perbesar
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-[11px] font-semibold rounded-lg bg-[#1E1B4B] text-white hover:bg-[#312E81] transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Simpan QR
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Full-size QRIS Lightbox Modal */}
      <AnimatePresence>
        {zoomOpen && hasPhoto && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setZoomOpen(false)}
            className="fixed inset-0 z-50 bg-[#0F172A]/80 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label={`Tampilan penuh QRIS ${method.name}`}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 6 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white border-2 border-[#5B21B6] rounded-2xl max-w-md w-full overflow-hidden shadow-[6px_6px_0_0_#1E1B4B]"
            >
              <div className="bg-[#5B21B6] text-white px-5 py-3.5 flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-base font-bold">{method.name}</h3>
                  <p className="text-xs text-[#E9D5FF]">{method.accountHolder}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setZoomOpen(false)}
                  aria-label="Tutup tampilan penuh QRIS"
                  className="w-8 h-8 rounded-lg inline-flex items-center justify-center bg-[#4C1D95] text-white hover:bg-[#3B0764] cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              <div className="p-5 bg-[#F6F7FB] space-y-4">
                <div className="bg-white border border-[#DDDCEB] rounded-xl p-4">
                  <img
                    src={method.qrImageUrl}
                    alt={`Scan QRIS ${method.name}`}
                    referrerPolicy="no-referrer"
                    className="w-full max-h-[60vh] object-contain mx-auto"
                  />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-xs text-[#1D4ED8] font-semibold truncate">
                    {method.accountNumber}
                  </span>
                  <button
                    type="button"
                    onClick={handleDownload}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    Unduh Foto
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
