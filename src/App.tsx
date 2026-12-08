import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { motion } from 'motion/react';
import {
  ArrowRight,
  CheckCircle2,
  Mail,
  Search,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react';
import { auth } from './lib/firebase';
import {
  AVE_STORE_CATALOG,
  DEFAULT_PAYMENT_METHODS,
  DEFAULT_STORE_SETTINGS,
  DEFAULT_TESTIMONIALS,
} from './data/seedData';
import type {
  PaymentMethod,
  ProductItem,
  StoreSettings,
  TestimonialRecord,
} from './types/store';
import {
  subscribeApprovedTestimonials,
  subscribePublicPaymentMethods,
  subscribePublicProducts,
  subscribePublicStoreSettings,
} from './services/storeApi';
import {
  computeTestimonialStats,
  formatIDR,
  INVOICE_REGEX,
  summarizePaymentAvailability,
} from './utils/storeLogic';
import { Header } from './components/Header';
import { PaymentStatusBar } from './components/PaymentStatusBar';
import { OrderModal } from './components/OrderModal';
import { OrderTrackerSection } from './components/OrderTrackerSection';
import { TestimonialsAndFeedback } from './components/TestimonialsAndFeedback';
import { AdminDashboard } from './components/AdminDashboard';

const HERO_SHOWCASE_IMG =
  '/src/assets/images/avestore_hero_showcase_1796694642834.jpg';

export default function App() {
  const [activeView, setActiveView] = useState<'storefront' | 'admin'>(() => {
    if (typeof window === 'undefined') return 'storefront';
    const waDone = new URLSearchParams(window.location.search).get('wa_done')?.trim().toUpperCase();
    return waDone && INVOICE_REGEX.test(waDone) ? 'admin' : 'storefront';
  });
  const [waDoneInvoiceCode, setWaDoneInvoiceCode] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const waDone = new URLSearchParams(window.location.search).get('wa_done')?.trim().toUpperCase();
    return waDone && INVOICE_REGEX.test(waDone) ? waDone : null;
  });
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>(
    DEFAULT_PAYMENT_METHODS,
  );
  const [paymentFromFirestore, setPaymentFromFirestore] = useState(false);
  const [products, setProducts] = useState<ProductItem[]>(AVE_STORE_CATALOG);
  const [testimonials, setTestimonials] = useState<TestimonialRecord[]>(
    DEFAULT_TESTIMONIALS,
  );
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(
    DEFAULT_STORE_SETTINGS,
  );

  // Order modal state
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<ProductItem | null>(null);
  const [selectedPayment, setSelectedPayment] = useState<PaymentMethod | null>(null);
  const [recentInvoiceCode, setRecentInvoiceCode] = useState<string | null>(null);
  const [heroImgError, setHeroImgError] = useState(false);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsubAuth;
  }, []);

  useEffect(() => {
    const unsubPayments = subscribePublicPaymentMethods((list, fromDb) => {
      setPaymentMethods(list);
      setPaymentFromFirestore(fromDb);
    });
    const unsubProducts = subscribePublicProducts((list) => {
      setProducts(list);
    });
    const unsubTesti = subscribeApprovedTestimonials((list) => {
      setTestimonials(list);
    });
    const unsubSettings = subscribePublicStoreSettings((settings) => {
      setStoreSettings(settings);
    });
    return () => {
      unsubPayments();
      unsubProducts();
      unsubTesti();
      unsubSettings();
    };
  }, []);

  const handleClearWaDone = () => {
    setWaDoneInvoiceCode(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.has('wa_done')) {
        url.searchParams.delete('wa_done');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      }
    }
  };

  const paymentSummary = summarizePaymentAvailability(paymentMethods);
  const testimonialStats = computeTestimonialStats(testimonials);

  const openOrderModal = (product?: ProductItem | null, payment?: PaymentMethod | null) => {
    setSelectedProduct(product || products[0] || AVE_STORE_CATALOG[0]);
    setSelectedPayment(payment || null);
    setOrderModalOpen(true);
  };

  return (
    <div id="top" className="min-h-screen flex flex-col bg-[#F6F7FB] text-[#0F172A]">
      <Header activeView={activeView} onSwitchView={setActiveView} />

      {activeView === 'admin' ? (
        <main className="flex-1">
          <AdminDashboard
            user={user}
            authReady={authReady}
            paymentMethods={paymentMethods}
            paymentFromFirestore={paymentFromFirestore}
            publicProducts={products}
            storeSettings={storeSettings}
            waDoneInvoiceCode={waDoneInvoiceCode}
            onClearWaDone={handleClearWaDone}
          />
        </main>
      ) : (
        <main className="flex-1">
          {/* TOP AUTOMATIC PAYMENT STATUS FACILITY (Ready / Maintenance + QRIS Photo) */}
          <PaymentStatusBar
            methods={paymentMethods}
            onOrderWithMethod={(method) =>
              openOrderModal(products[0] || AVE_STORE_CATALOG[0], method)
            }
          />

          {/* HERO SECTION — Strictly Solid Purple & Blue, Zero Gradients */}
          <section
            aria-labelledby="hero-heading"
            className="bg-white border-b border-[#DDDCEB]"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
                {/* Left Copy & Dominant Primary Action */}
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
                  className="lg:col-span-7 flex flex-col justify-center space-y-6"
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-bold text-[#1D4ED8]">
                    <span className="font-mono">avestore.lol</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">avestore.com</span>
                    <span aria-hidden="true" className="hidden sm:inline">
                      ·
                    </span>
                    <span className="text-[#5B21B6] w-full sm:w-auto">
                      Sistem Otomatis &amp; Terverifikasi
                    </span>
                  </div>

                  <h1
                    id="hero-heading"
                    className="font-display font-extrabold text-[#0F172A] tracking-tight leading-[1.06]"
                    style={{
                      fontSize: 'clamp(2.25rem, 4vw, 3.5rem)',
                      textWrap: 'balance',
                    }}
                  >
                    Belanja Digital Lebih Pasti dengan Status Payment Real-Time
                  </h1>

                  <p className="text-base sm:text-lg text-[#475569] leading-relaxed max-w-2xl">
                    Pantau metode pembayaran Ready maupun Maintenance beserta QRIS langsung dari bar atas, buat pesanan otomatis dengan notifikasi email instan, dan baca testimoni terverifikasi pelanggan AVE STORE.
                  </p>

                  <div className="flex flex-wrap items-center gap-3.5 pt-1">
                    <motion.button
                      type="button"
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() =>
                        openOrderModal(products[0] || AVE_STORE_CATALOG[0], null)
                      }
                      className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl bg-[#5B21B6] hover:bg-[#4C1D95] text-white text-sm font-semibold shadow-[3px_3px_0_0_#1E1B4B] transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                    >
                      <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                      Buat Pesanan Otomatis
                    </motion.button>

                    <motion.a
                      href="#cek-pesanan"
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.98 }}
                      className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl border-2 border-[#1D4ED8] text-[#1D4ED8] hover:bg-[#EFF6FF] text-sm font-semibold transition-colors whitespace-nowrap"
                    >
                      <Search className="w-4 h-4" aria-hidden="true" />
                      Cek Status Pesanan
                    </motion.a>
                  </div>
                </motion.div>

                {/* Right Architectural Showcase Image */}
                <motion.div
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.42, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
                  className="lg:col-span-5 flex"
                >
                  <div className="w-full border-2 border-[#1E1B4B] rounded-2xl bg-[#F1EFFB] overflow-hidden flex items-stretch shadow-[6px_6px_0_0_#5B21B6]">
                    {!heroImgError ? (
                      <img
                        src={HERO_SHOWCASE_IMG}
                        alt="Visual terminal pembayaran dan struk digital AVE STORE bertema warna solid ungu dan biru"
                        referrerPolicy="no-referrer"
                        onError={() => setHeroImgError(true)}
                        className="w-full h-full min-h-[280px] object-cover transition-transform duration-500 hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="w-full min-h-[280px] bg-[#5B21B6] text-white p-8 flex flex-col justify-between">
                        <span className="font-mono text-xs text-[#E9D5FF]">avestore.lol</span>
                        <div className="font-display text-2xl font-bold">
                          AVE STORE Digital Checkout
                        </div>
                      </div>
                    )}
                  </div>
                </motion.div>
              </div>

              {/* Full-Width 4-Column Proof Strip Below Hero Split */}
              <div className="mt-10 pt-8 border-t border-[#E2E8F0] grid grid-cols-2 lg:grid-cols-4 gap-5">
                {[
                  {
                    value: `${paymentSummary.readyCount}/${paymentSummary.totalCount}`,
                    color: 'text-[#1D4ED8]',
                    title: 'Channel Payment Ready',
                    sub: 'Sinkron otomatis dari Admin',
                    mono: true,
                  },
                  {
                    value: `${testimonialStats.averageRating.toFixed(1)} / 5.0`,
                    color: 'text-[#5B21B6]',
                    title: 'Kepuasan Pelanggan',
                    sub: `Dari ${testimonialStats.approvedCount} ulasan terbit`,
                    mono: true,
                  },
                  {
                    value: `${testimonialStats.verifiedCount}`,
                    color: 'text-[#1D4ED8]',
                    title: 'Pembeli Terverifikasi',
                    sub: 'Tervalidasi kode invoice',
                    mono: true,
                  },
                  {
                    value: 'Otomatis',
                    color: 'text-[#5B21B6]',
                    title: 'Notifikasi Email Instan',
                    sub: 'Order baru & update status',
                    mono: false,
                  },
                ].map((stat, idx) => (
                  <motion.div
                    key={stat.title}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.12 + idx * 0.05, duration: 0.3 }}
                    className="p-4 rounded-xl bg-[#F6F7FB] border border-[#E2E4F3]"
                  >
                    <div
                      className={`${stat.mono ? 'font-mono' : 'font-display'} text-2xl font-bold ${stat.color} tabular-nums`}
                    >
                      {stat.value}
                    </div>
                    <div className="text-xs font-bold text-[#0F172A] mt-1">
                      {stat.title}
                    </div>
                    <div className="text-xs text-[#64748B] mt-0.5">{stat.sub}</div>
                  </motion.div>
                ))}
              </div>
            </div>
          </section>

          {/* KATALOG LAYANAN AVE STORE (Synced Live with Admin Dashboard) */}
          <section
            id="layanan"
            aria-labelledby="layanan-heading"
            className="py-16 sm:py-20 ave-paper-grid"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
              <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#5B21B6]">
                    Katalog Digital AVE STORE
                  </p>
                  <h2
                    id="layanan-heading"
                    className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F172A] tracking-tight"
                  >
                    Pilih Layanan &amp; Pesan Otomatis
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs text-[#475569]">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
                    Harga transparan
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="w-4 h-4 text-[#5B21B6]" aria-hidden="true" />
                    Invoice otomatis ke email
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {products.map((product, idx) => (
                  <motion.article
                    key={product.id}
                    initial={{ opacity: 0, y: 14 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 'some' }}
                    transition={{
                      duration: 0.3,
                      delay: Math.min(idx * 0.05, 0.25),
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className="ave-card ave-card-hover p-6 flex flex-col justify-between gap-5"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 text-xs text-[#64748B]">
                        <span className="font-bold text-[#1D4ED8]">
                          {product.category}
                        </span>
                        <span className="font-medium">{product.deliveryEstimate}</span>
                      </div>

                      <h3 className="font-display text-lg font-bold text-[#0F172A]">
                        {product.name}
                      </h3>

                      <p className="text-sm text-[#475569] leading-relaxed">
                        {product.summary}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-[#F1F5F9] flex items-center justify-between gap-3">
                      <div>
                        <span className="text-[11px] text-[#64748B] block">Harga</span>
                        <span className="font-mono text-base font-bold text-[#0F172A] tabular-nums">
                          {formatIDR(product.price)}
                        </span>
                      </div>

                      <motion.button
                        type="button"
                        whileHover={{ y: -1 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => openOrderModal(product, null)}
                        aria-label={`Pesan ${product.name}`}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#5B21B6] hover:bg-[#4C1D95] text-white text-xs font-semibold shadow-[2px_2px_0_0_#1E1B4B] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        Pesan Sekarang
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </motion.button>
                    </div>
                  </motion.article>
                ))}
              </div>
            </div>
          </section>

          {/* ORDER STATUS TRACKER */}
          <OrderTrackerSection recentInvoiceCode={recentInvoiceCode} />

          {/* TESTIMONIALS & CUSTOMER FEEDBACK */}
          <TestimonialsAndFeedback
            products={products}
            testimonials={testimonials}
            onTestimonialSubmitted={() => undefined}
          />
        </main>
      )}

      {/* CLEAN SOLID FOOTER */}
      <footer className="bg-[#1E1B4B] text-[#CBD5E1] border-t-4 border-[#5B21B6]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-1.5">
            <div className="font-display text-lg font-extrabold text-white tracking-tight">
              AVE STORE
            </div>
            <p className="text-xs text-[#C7D2FE] max-w-md">
              Platform layanan digital, pemantauan payment Ready &amp; Maintenance otomatis, testimoni terverifikasi, dan feedback pelanggan.
            </p>
            <div className="flex items-center gap-2 text-xs text-[#93C5FD] font-mono pt-1">
              <span>avestore.lol</span>
              <span aria-hidden="true">·</span>
              <span>avestore.com</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-[#E0E7FF]">
            <a
              href="#payment-status"
              onClick={() => setActiveView('storefront')}
              className="hover:text-white transition-colors"
            >
              Status Payment
            </a>
            <a
              href="#layanan"
              onClick={() => setActiveView('storefront')}
              className="hover:text-white transition-colors"
            >
              Layanan
            </a>
            <a
              href="#cek-pesanan"
              onClick={() => setActiveView('storefront')}
              className="hover:text-white transition-colors"
            >
              Cek Pesanan
            </a>
            <a
              href="#testimoni"
              onClick={() => setActiveView('storefront')}
              className="hover:text-white transition-colors"
            >
              Testimoni
            </a>
            <a
              href="#feedback"
              onClick={() => setActiveView('storefront')}
              className="hover:text-white transition-colors"
            >
              Feedback
            </a>
            <button
              type="button"
              onClick={() => {
                setActiveView('admin');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="inline-flex items-center gap-1.5 text-[#93C5FD] hover:text-white transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Dashboard Admin
            </button>
          </div>
        </div>
      </footer>

      <OrderModal
        isOpen={orderModalOpen}
        onClose={() => setOrderModalOpen(false)}
        products={products}
        paymentMethods={paymentMethods}
        storeWhatsapp={storeSettings.whatsappNumber}
        initialProduct={selectedProduct}
        initialPaymentMethod={selectedPayment}
        onOrderCreated={(code) => setRecentInvoiceCode(code)}
      />
    </div>
  );
}
