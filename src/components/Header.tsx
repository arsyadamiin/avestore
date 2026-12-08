import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Menu, X } from 'lucide-react';

interface HeaderProps {
  activeView: 'storefront' | 'admin';
  onSwitchView: (view: 'storefront' | 'admin') => void;
}

const NAV_ITEMS = [
  { href: '#payment-status', label: 'Payment' },
  { href: '#layanan', label: 'Layanan' },
  { href: '#cek-pesanan', label: 'Cek Pesanan' },
  { href: '#testimoni', label: 'Testimoni' },
  { href: '#feedback', label: 'Feedback' },
];

export function Header({ activeView, onSwitchView }: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNavClick = (href: string) => {
    setMobileMenuOpen(false);
    if (activeView !== 'storefront') {
      onSwitchView('storefront');
      setTimeout(() => {
        const el = document.querySelector(href);
        el?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#DDDCEB]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line brand wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onSwitchView('storefront');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="inline-flex items-center gap-2.5 font-display text-xl font-extrabold tracking-tight text-[#5B21B6] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1D4ED8] group"
        >
          <span
            aria-hidden="true"
            className="w-7 h-7 rounded-lg bg-[#5B21B6] text-white font-display text-sm font-black inline-flex items-center justify-center transition-transform duration-200 group-hover:-rotate-6 shadow-[2px_2px_0_0_#1D4ED8]"
          >
            A
          </span>
          <span>AVE STORE</span>
        </a>

        {/* Zone 2: 5 concise single-line text links */}
        <nav
          aria-label="Navigasi utama"
          className="hidden md:flex items-center gap-7 text-sm font-semibold text-[#334155]"
        >
          {NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={() => handleNavClick(item.href)}
              className="relative py-1 hover:text-[#1D4ED8] transition-colors whitespace-nowrap shrink-0 after:content-[''] after:absolute after:left-0 after:bottom-0 after:h-[2px] after:w-0 after:bg-[#1D4ED8] hover:after:w-full after:transition-all after:duration-200"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-2.5 shrink-0">
          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.97 }}
            onClick={() =>
              onSwitchView(activeView === 'admin' ? 'storefront' : 'admin')
            }
            className="px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold text-white bg-[#5B21B6] hover:bg-[#4C1D95] shadow-[2px_2px_0_0_#1E1B4B] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
          >
            {activeView === 'admin' ? 'Kembali ke Toko' : 'Dashboard Admin'}
          </motion.button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            aria-expanded={mobileMenuOpen}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#DDDCEB] text-[#0F172A] hover:bg-[#F1EFFB] transition-colors cursor-pointer"
          >
            {mobileMenuOpen ? (
              <X className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Menu className="w-5 h-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Animated Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.nav
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            aria-label="Navigasi seluler"
            className="md:hidden overflow-hidden bg-white border-t border-[#DDDCEB]"
          >
            <div className="px-4 py-3 flex flex-col gap-1">
              {NAV_ITEMS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => handleNavClick(item.href)}
                  className="py-2.5 px-3 rounded-lg text-sm font-semibold text-[#1E293B] hover:bg-[#F1EFFB] hover:text-[#5B21B6] transition-colors"
                >
                  {item.label}
                </a>
              ))}
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
