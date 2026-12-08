import React, { useCallback, useEffect, useState } from 'react';
import { signInWithPopup, signOut, type User } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  AlertCircle,
  Archive,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Database,
  Edit3,
  ExternalLink,
  Globe,
  ImagePlus,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  MessageCircle,
  MessageSquare,
  Package,
  Plus,
  QrCode,
  RefreshCw,
  Send,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { ADMIN_EMAIL, auth, googleProvider } from '../lib/firebase';
import type {
  ActivityLogRecord,
  AdminVaultItem,
  EmailDispatchRecord,
  FeedbackRecord,
  FeedbackStatus,
  OrderRecord,
  OrderStatus,
  PaymentCategory,
  PaymentMethod,
  ProductItem,
  StoreSettings,
  TestimonialRecord,
  TestimonialStatus,
  WhatsAppSyncCommand,
} from '../types/store';
import {
  adminAckWaSyncCommand,
  adminDeletePaymentMethod,
  adminDeleteTestimonial,
  adminFetchActivityLogs,
  adminFetchAllFeedback,
  adminFetchAllProducts,
  adminFetchAllTestimonials,
  adminFetchEmailLogs,
  adminFetchOrders,
  adminFetchServerActivity,
  adminFetchVaultItems,
  adminFetchWaSyncQueue,
  adminModerateTestimonial,
  adminSavePaymentMethod,
  adminSavePublicStoreSettings,
  adminSeedInitialData,
  adminSendTestEmail,
  adminUpdateFeedback,
  adminUpdateOrderStatus,
} from '../services/storeApi';
import {
  buildWhatsAppCompletionUrl,
  formatIDR,
  getFeedbackCategoryLabel,
  getOrderStatusLabel,
  normalizeWhatsAppNumber,
  slugifySafeId,
  summarizePaymentAvailability,
  validatePaymentMethodInput,
} from '../utils/storeLogic';
import { compressImageFileToDataUrl } from '../utils/imageCompress';
import {
  AdminCatalogManager,
  AdminPathwayMonitor,
  AdminVaultManager,
} from './AdminMonitorAndVault';

interface AdminDashboardProps {
  user: User | null;
  authReady: boolean;
  paymentMethods: PaymentMethod[];
  paymentFromFirestore: boolean;
  publicProducts: ProductItem[];
  storeSettings: StoreSettings;
  waDoneInvoiceCode?: string | null;
  onClearWaDone?: () => void;
}

type AdminTab =
  | 'overview'
  | 'monitor'
  | 'orders'
  | 'payments'
  | 'catalog'
  | 'vault'
  | 'moderation'
  | 'emails'
  | 'domain';

export function AdminDashboard({
  user,
  authReady,
  paymentMethods,
  paymentFromFirestore,
  publicProducts,
  storeSettings,
  waDoneInvoiceCode,
  onClearWaDone,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>(waDoneInvoiceCode ? 'orders' : 'overview');
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [products, setProducts] = useState<ProductItem[]>(publicProducts);
  const [vaultItems, setVaultItems] = useState<AdminVaultItem[]>([]);
  const [firestoreLogs, setFirestoreLogs] = useState<ActivityLogRecord[]>([]);
  const [serverLogs, setServerLogs] = useState<ActivityLogRecord[]>([]);
  const [testimonials, setTestimonials] = useState<TestimonialRecord[]>([]);
  const [feedbacks, setFeedbacks] = useState<FeedbackRecord[]>([]);
  const [emailLogs, setEmailLogs] = useState<EmailDispatchRecord[]>([]);
  const [smtpConfigured, setSmtpConfigured] = useState(false);
  const [adminNotifyEmail, setAdminNotifyEmail] = useState(ADMIN_EMAIL);

  const [loadingData, setLoadingData] = useState(false);
  const [bannerStatus, setBannerStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Order management filter & edit state
  const [orderSearch, setOrderSearch] = useState('');
  const [orderFilter, setOrderFilter] = useState<'all' | OrderStatus>('all');
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [editOrderStatus, setEditOrderStatus] = useState<OrderStatus>('processing');
  const [editOrderNote, setEditOrderNote] = useState('');
  const [sendStatusEmail, setSendStatusEmail] = useState(true);

  // Payment method add / manual edit + QRIS photo state
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const [payDraft, setPayDraft] = useState<PaymentMethod | null>(null);
  const [uploadingQr, setUploadingQr] = useState(false);

  const [newPayId, setNewPayId] = useState('');
  const [newPayName, setNewPayName] = useState('');
  const [newPayCategory, setNewPayCategory] = useState<PaymentCategory>('qris');
  const [newPayAccount, setNewPayAccount] = useState('');
  const [newPayHolder, setNewPayHolder] = useState('AVE STORE DIGITAL');
  const [newPayFee, setNewPayFee] = useState(0);
  const [newPayQrUrl, setNewPayQrUrl] = useState('');
  const [maintenanceDrafts, setMaintenanceDrafts] = useState<Record<string, string>>({});

  // Moderation subtab & reply drafts
  const [modSubTab, setModSubTab] = useState<'testimonials' | 'feedback'>('testimonials');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  // Email test recipient
  const [testEmailTarget, setTestEmailTarget] = useState(ADMIN_EMAIL);
  const [sendingTestEmail, setSendingTestEmail] = useState(false);

  // WhatsApp sync & public settings state
  const [waSyncQueue, setWaSyncQueue] = useState<WhatsAppSyncCommand[]>([]);
  const [waWebhookConfigured, setWaWebhookConfigured] = useState(false);
  const [waQuickNote, setWaQuickNote] = useState(
    'Transaksi selesai melalui WhatsApp AVE STORE. Terima kasih sudah order!',
  );
  const [waQuickWorking, setWaQuickWorking] = useState(false);
  const [waQuickDoneOrder, setWaQuickDoneOrder] = useState<OrderRecord | null>(null);
  const [settingsWaNumber, setSettingsWaNumber] = useState(storeSettings.whatsappNumber);
  const [settingsDomain, setSettingsDomain] = useState(storeSettings.primaryDomain);
  const [settingsAnnouncement, setSettingsAnnouncement] = useState(storeSettings.announcement);
  const [savingSettings, setSavingSettings] = useState(false);
  const [copiedWebhookUrl, setCopiedWebhookUrl] = useState(false);

  useEffect(() => {
    setSettingsWaNumber(storeSettings.whatsappNumber);
    setSettingsDomain(storeSettings.primaryDomain);
    setSettingsAnnouncement(storeSettings.announcement);
  }, [storeSettings]);

  useEffect(() => {
    if (waDoneInvoiceCode) {
      setActiveTab('orders');
    }
  }, [waDoneInvoiceCode]);

  const isVerifiedAdmin = Boolean(
    user &&
      user.emailVerified &&
      user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase(),
  );

  const loadAdminData = useCallback(async () => {
    if (!isVerifiedAdmin) return;
    setLoadingData(true);
    try {
      const [
        ordList,
        prodList,
        vltList,
        fsLogList,
        srvActRes,
        testiList,
        fbList,
        mailRes,
        waQueueRes,
      ] = await Promise.all([
        adminFetchOrders(),
        adminFetchAllProducts().catch(() => publicProducts),
        adminFetchVaultItems().catch(() => []),
        adminFetchActivityLogs().catch(() => []),
        adminFetchServerActivity().catch(() => ({
          totalEvents: 0,
          countsByChannel: {
            order: 0,
            payment: 0,
            tracker: 0,
            testimonial: 0,
            feedback: 0,
            catalog: 0,
            vault: 0,
            email: 0,
          },
          events: [],
        })),
        adminFetchAllTestimonials(),
        adminFetchAllFeedback(),
        adminFetchEmailLogs().catch(() => ({
          smtpConfigured: false,
          adminNotifyEmail: ADMIN_EMAIL,
          logs: [],
        })),
        adminFetchWaSyncQueue().catch(() => ({
          webhookConfigured: false,
          commands: [],
        })),
      ]);
      setOrders(ordList);
      setProducts(prodList.length > 0 ? prodList : publicProducts);
      setVaultItems(vltList);
      setFirestoreLogs(fsLogList);
      setServerLogs(srvActRes.events);
      setTestimonials(testiList);
      setFeedbacks(fbList);
      setEmailLogs(mailRes.logs);
      setSmtpConfigured(mailRes.smtpConfigured);
      setAdminNotifyEmail(mailRes.adminNotifyEmail);
      setWaSyncQueue(waQueueRes.commands);
      setWaWebhookConfigured(waQueueRes.webhookConfigured);
    } catch (err) {
      setBannerStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memuat data admin.',
      });
    } finally {
      setLoadingData(false);
    }
  }, [isVerifiedAdmin, publicProducts]);

  useEffect(() => {
    if (isVerifiedAdmin) {
      void loadAdminData();
    }
  }, [isVerifiedAdmin, loadAdminData]);

  const handleGoogleLogin = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? 'Login Google dibatalkan atau gagal. Silakan coba lagi.'
          : 'Gagal masuk dengan Google.',
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
  };

  const handleSeedInitial = async () => {
    setBannerStatus(null);
    try {
      await adminSeedInitialData();
      setBannerStatus({
        type: 'success',
        text: 'Data awal (7 metode payment, katalog produk, & testimoni contoh) berhasil disinkronkan ke Firestore.',
      });
      await loadAdminData();
    } catch {
      setBannerStatus({
        type: 'error',
        text: 'Gagal menginisialisasi data awal ke Firestore.',
      });
    }
  };

  const handleSaveOrder = async (order: OrderRecord) => {
    setBannerStatus(null);
    try {
      const res = await adminUpdateOrderStatus(
        order,
        editOrderStatus,
        editOrderNote,
        sendStatusEmail,
      );
      setEditingOrderId(null);
      setBannerStatus({
        type: 'success',
        text: res.emailSent
          ? `Pesanan ${order.invoiceCode} diperbarui ke "${getOrderStatusLabel(editOrderStatus)}" dan email otomatis terkirim (${res.deliveryMode === 'smtp' ? 'SMTP' : 'Sandbox'}).`
          : `Pesanan ${order.invoiceCode} berhasil diperbarui ke "${getOrderStatusLabel(editOrderStatus)}".`,
      });
      await loadAdminData();
    } catch {
      setBannerStatus({
        type: 'error',
        text: `Gagal memperbarui pesanan ${order.invoiceCode}.`,
      });
    }
  };

  const handleQuickCompleteViaWa = async (order: OrderRecord, customNote?: string) => {
    setBannerStatus(null);
    setWaQuickWorking(true);
    try {
      const finalNote =
        (customNote ?? '').trim() ||
        'Transaksi selesai melalui WhatsApp AVE STORE. Terima kasih sudah order!';
      const res = await adminUpdateOrderStatus(order, 'completed', finalNote, true);
      setWaQuickDoneOrder({ ...order, status: 'completed', adminNote: finalNote });
      setBannerStatus({
        type: 'success',
        text: res.emailSent
          ? `Sinkron WA berhasil! Pesanan ${order.invoiceCode} kini SELESAI di website dan notifikasi email otomatis terkirim.`
          : `Sinkron WA berhasil! Pesanan ${order.invoiceCode} kini SELESAI di website.`,
      });
      await loadAdminData();
    } catch {
      setBannerStatus({
        type: 'error',
        text: `Gagal menandai pesanan ${order.invoiceCode} selesai.`,
      });
    } finally {
      setWaQuickWorking(false);
    }
  };

  const handleApplyWaQueueCommand = async (cmd: WhatsAppSyncCommand) => {
    setBannerStatus(null);
    const matchedOrder = orders.find(
      (o) => o.invoiceCode.toUpperCase() === cmd.invoiceCode.toUpperCase(),
    );
    if (!matchedOrder) {
      setBannerStatus({
        type: 'error',
        text: `Invoice ${cmd.invoiceCode} belum ditemukan di daftar pesanan Firestore.`,
      });
      return;
    }
    try {
      await adminUpdateOrderStatus(matchedOrder, cmd.targetStatus, cmd.note, true);
      await adminAckWaSyncCommand(cmd.id);
      setBannerStatus({
        type: 'success',
        text: `Perintah Bot WA untuk ${cmd.invoiceCode} berhasil diterapkan (${getOrderStatusLabel(cmd.targetStatus)}).`,
      });
      await loadAdminData();
    } catch {
      setBannerStatus({
        type: 'error',
        text: `Gagal menerapkan perintah bot WA untuk ${cmd.invoiceCode}.`,
      });
    }
  };

  const handleDismissWaQueueCommand = async (commandId: string) => {
    try {
      await adminAckWaSyncCommand(commandId);
      setWaSyncQueue((prev) => prev.filter((c) => c.id !== commandId));
    } catch {
      setBannerStatus({ type: 'error', text: 'Gagal menghapus perintah dari antrean.' });
    }
  };

  const handleSaveStoreSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setBannerStatus(null);
    try {
      await adminSavePublicStoreSettings({
        storeName: storeSettings.storeName,
        primaryDomain: settingsDomain,
        announcement: settingsAnnouncement,
        whatsappNumber: settingsWaNumber,
      });
      setBannerStatus({
        type: 'success',
        text: 'Nomor WhatsApp Toko & pengaturan publikasi berhasil disimpan dan langsung aktif di checkout.',
      });
    } catch (err) {
      setBannerStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan pengaturan toko.',
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleTogglePayment = async (method: PaymentMethod) => {
    setBannerStatus(null);
    const nextStatus = method.status === 'ready' ? 'maintenance' : 'ready';
    const note =
      maintenanceDrafts[method.id] !== undefined
        ? maintenanceDrafts[method.id]
        : method.maintenanceNote ||
          (nextStatus === 'maintenance'
            ? 'Sedang dalam pemeliharaan berkala. Silakan gunakan metode Ready lainnya.'
            : '');

    try {
      await adminSavePaymentMethod({
        ...method,
        status: nextStatus,
        maintenanceNote: nextStatus === 'maintenance' ? note : '',
      });
      setBannerStatus({
        type: 'success',
        text: `Status ${method.name} berhasil diubah menjadi ${nextStatus === 'ready' ? 'READY' : 'MAINTENANCE'} dan langsung aktif di halaman utama.`,
      });
    } catch {
      setBannerStatus({
        type: 'error',
        text: `Gagal mengubah status ${method.name}.`,
      });
    }
  };

  const handleQrFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'edit' | 'new',
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingQr(true);
    setBannerStatus(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      if (target === 'edit' && payDraft) {
        setPayDraft({ ...payDraft, qrImageUrl: dataUrl });
      } else {
        setNewPayQrUrl(dataUrl);
      }
      setBannerStatus({
        type: 'success',
        text: 'Foto QRIS berhasil dimuat dan dioptimalkan. Klik tombol Simpan agar langsung tampil di halaman utama.',
      });
    } catch (err) {
      setBannerStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membaca foto QRIS.',
      });
    } finally {
      setUploadingQr(false);
      e.target.value = '';
    }
  };

  const handleSaveEditedPayment = async () => {
    if (!payDraft) return;
    setBannerStatus(null);
    const err = validatePaymentMethodInput({
      id: payDraft.id,
      name: payDraft.name,
      category: payDraft.category,
      accountNumber: payDraft.accountNumber,
      accountHolder: payDraft.accountHolder,
      qrImageUrl: payDraft.qrImageUrl,
      feePercent: Number(payDraft.feePercent),
    });
    if (err) {
      setBannerStatus({ type: 'error', text: err });
      return;
    }

    try {
      await adminSavePaymentMethod({
        ...payDraft,
        feePercent: Number(payDraft.feePercent) || 0,
      });
      setEditingPaymentId(null);
      setPayDraft(null);
      setBannerStatus({
        type: 'success',
        text: `Detail & foto QRIS untuk ${payDraft.name} berhasil disimpan ke Firestore.`,
      });
    } catch {
      setBannerStatus({
        type: 'error',
        text: `Gagal menyimpan perubahan pada ${payDraft.name}.`,
      });
    }
  };

  const handleAddPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerStatus(null);
    const cleanId = slugifySafeId(newPayId || newPayName);
    const err = validatePaymentMethodInput({
      id: cleanId,
      name: newPayName,
      category: newPayCategory,
      accountNumber: newPayAccount,
      accountHolder: newPayHolder || 'AVE STORE DIGITAL',
      qrImageUrl: newPayQrUrl,
      feePercent: Number(newPayFee),
    });
    if (err) {
      setBannerStatus({ type: 'error', text: err });
      return;
    }

    try {
      await adminSavePaymentMethod({
        id: cleanId,
        name: newPayName.trim(),
        category: newPayCategory,
        status: 'ready',
        accountNumber: newPayAccount.trim(),
        accountHolder: newPayHolder.trim() || 'AVE STORE DIGITAL',
        maintenanceNote: '',
        qrImageUrl: newPayQrUrl.trim(),
        feePercent: Number(newPayFee) || 0,
        sortOrder: paymentMethods.length + 1,
      });
      setNewPayId('');
      setNewPayName('');
      setNewPayAccount('');
      setNewPayFee(0);
      setNewPayQrUrl('');
      setBannerStatus({
        type: 'success',
        text: `Metode pembayaran ${newPayName.trim()} berhasil ditambahkan${newPayQrUrl ? ' lengkap dengan foto QRIS' : ''} (status READY).`,
      });
    } catch {
      setBannerStatus({
        type: 'error',
        text: 'Gagal menambahkan metode pembayaran baru.',
      });
    }
  };

  const handleModerateTestimonial = async (
    item: TestimonialRecord,
    status: TestimonialStatus,
  ) => {
    setBannerStatus(null);
    const reply = replyDrafts[item.id] ?? item.adminReply;
    try {
      await adminModerateTestimonial(item.id, status, item.isVerified, reply);
      setBannerStatus({
        type: 'success',
        text: `Testimoni dari ${item.customerName} diperbarui ke status "${status}".`,
      });
      await loadAdminData();
    } catch {
      setBannerStatus({ type: 'error', text: 'Gagal memoderasi testimoni.' });
    }
  };

  const handleUpdateFeedbackStatus = async (
    item: FeedbackRecord,
    status: FeedbackStatus,
  ) => {
    setBannerStatus(null);
    const reply = replyDrafts[item.id] ?? item.adminReply;
    try {
      await adminUpdateFeedback(item.id, status, reply);
      setBannerStatus({
        type: 'success',
        text: `Feedback dari ${item.customerName} diperbarui ke status "${status}".`,
      });
      await loadAdminData();
    } catch {
      setBannerStatus({ type: 'error', text: 'Gagal memperbarui status feedback.' });
    }
  };

  const handleSendTestEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingTestEmail(true);
    setBannerStatus(null);
    try {
      const entry = await adminSendTestEmail(testEmailTarget);
      setEmailLogs((prev) => [entry, ...prev]);
      setBannerStatus({
        type: 'success',
        text: `Email uji coba berhasil dicatat (${entry.deliveryMode === 'smtp' ? 'Terkirim via SMTP' : 'Mode Sandbox Preview'}) ke ${entry.recipient}.`,
      });
    } catch {
      setBannerStatus({ type: 'error', text: 'Gagal mengirim email uji coba.' });
    } finally {
      setSendingTestEmail(false);
    }
  };

  // Loading auth gate
  if (!authReady) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-6">
        <div className="bg-white border border-[#DDDCEB] rounded-2xl p-8 text-sm text-[#475569]">
          Memeriksa sesi autentikasi Admin AVE STORE...
        </div>
      </div>
    );
  }

  // Unauthenticated or Non-Admin Gate
  if (!isVerifiedAdmin) {
    return (
      <section
        aria-labelledby="admin-login-heading"
        className="max-w-4xl mx-auto px-4 sm:px-6 py-16"
      >
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32 }}
          className="bg-white border-2 border-[#5B21B6] rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 shadow-[6px_6px_0_0_#1E1B4B]"
        >
          {/* Left Info Panel */}
          <div className="md:col-span-5 bg-[#1E1B4B] text-white p-8 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#93C5FD]">
                <Lock className="w-4 h-4" aria-hidden="true" />
                Akses Terbatas Owner
              </div>
              <h1
                id="admin-login-heading"
                className="font-display text-2xl font-bold tracking-tight"
              >
                Dashboard Admin AVE STORE
              </h1>
              <p className="text-sm text-[#C7D2FE] leading-relaxed">
                Pantau seluruh jalur website, unggah foto QRIS manual, ubah status Payment Ready/Maintenance, kelola katalog &amp; pesanan, serta simpan catatan/aset apapun di Brankas Admin.
              </p>
            </div>

            <div className="text-xs text-[#A5B4FC] border-t border-[#312E81] pt-4 space-y-1">
              <div>Domain: avestore.lol / avestore.com</div>
              <div>Keamanan: Firebase Auth + Verified Admin Rules</div>
            </div>
          </div>

          {/* Right Auth Action Panel */}
          <div className="md:col-span-7 p-8 flex flex-col justify-center space-y-5">
            {user && !isVerifiedAdmin ? (
              <div className="space-y-4">
                <div
                  role="alert"
                  className="bg-[#FEE2E2] border border-[#FCA5A5] rounded-xl text-[#991B1B] p-4 text-sm flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="font-semibold">Akses Ditolak</p>
                    <p className="mt-1 text-xs">
                      Akun <strong>{user.email}</strong> tidak terdaftar sebagai Admin AVE STORE. Masuk menggunakan akun pemilik toko yang terverifikasi.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-[#CBD5E1] text-sm font-semibold text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                  Keluar &amp; Ganti Akun
                </button>
              </div>
            ) : (
              <>
                {waDoneInvoiceCode && (
                  <div
                    data-testid="wa-sync-login-notice"
                    className="bg-[#EFF6FF] border-2 border-[#1D4ED8] rounded-xl p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1D4ED8]">
                        <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                        Sinkronisasi Cepat WhatsApp
                      </span>
                      {onClearWaDone && (
                        <button
                          type="button"
                          onClick={onClearWaDone}
                          className="text-xs text-[#475569] hover:text-[#0F172A] cursor-pointer"
                        >
                          Tutup
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-[#1E1B4B] leading-relaxed">
                      Invoice <strong className="font-mono text-[#5B21B6]">{waDoneInvoiceCode}</strong> siap ditandai <strong>Selesai</strong>. Masuk dengan akun Google Admin terverifikasi di bawah untuk menyelesaikan secara aman.
                    </p>
                  </div>
                )}

                <div className="space-y-2">
                  <h2 className="font-display text-xl font-bold text-[#0F172A]">
                    Masuk ke Panel Pengelola
                  </h2>
                  <p className="text-sm text-[#475569] leading-relaxed">
                    Gunakan akun Google pemilik toko (<strong>{ADMIN_EMAIL}</strong>) untuk membuka pantauan jalur, unggah foto QRIS, sinkron WhatsApp, Brankas Admin, dan kontrol pesanan.
                  </p>
                </div>

                {authError && (
                  <div
                    role="alert"
                    className="bg-[#FEE2E2] border border-[#FCA5A5] rounded-xl text-[#991B1B] p-3 text-xs"
                  >
                    {authError}
                  </div>
                )}

                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={handleGoogleLogin}
                  disabled={signingIn}
                  className="w-full h-12 rounded-xl bg-[#5B21B6] hover:bg-[#4C1D95] text-white text-sm font-semibold shadow-[3px_3px_0_0_#1E1B4B] inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  {signingIn ? 'Membuka Google Sign-In...' : 'Masuk Admin dengan Google'}
                </motion.button>

                <ul className="pt-3 border-t border-[#E2E8F0] space-y-2 text-xs text-[#475569]">
                  <li>01. Pantau seluruh jalur website (Pesanan, Payment, Invoice, Testimoni, Feedback).</li>
                  <li>02. Unggah foto QRIS manual &amp; toggle Ready / Maintenance secara instan.</li>
                  <li>03. Brankas Admin pribadi untuk menyimpan stok, catatan, link, atau media.</li>
                </ul>
              </>
            )}
          </div>
        </motion.div>
      </section>
    );
  }

  // Authenticated Admin Data Aggregations
  const paymentSummary = summarizePaymentAvailability(paymentMethods);
  const pendingOrdersCount = orders.filter(
    (o) => o.status === 'pending' || o.status === 'processing',
  ).length;
  const pendingTestiCount = testimonials.filter((t) => t.status === 'pending').length;
  const newFeedbackCount = feedbacks.filter((f) => f.status === 'new').length;

  const filteredOrders = orders.filter((order) => {
    if (orderFilter !== 'all' && order.status !== orderFilter) return false;
    if (!orderSearch.trim()) return true;
    const q = orderSearch.trim().toLowerCase();
    return (
      order.invoiceCode.toLowerCase().includes(q) ||
      order.customerName.toLowerCase().includes(q) ||
      order.customerEmail.toLowerCase().includes(q) ||
      order.productName.toLowerCase().includes(q)
    );
  });

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ReactNode; count?: number }> = [
    { id: 'overview', label: 'Ringkasan', icon: <LayoutDashboard className="w-4 h-4" /> },
    {
      id: 'monitor',
      label: 'Pantau Jalur',
      icon: <Activity className="w-4 h-4" />,
      count: firestoreLogs.length + serverLogs.length,
    },
    {
      id: 'orders',
      label: 'Kelola Pesanan',
      icon: <ShoppingBag className="w-4 h-4" />,
      count: pendingOrdersCount,
    },
    { id: 'payments', label: 'Payment & QRIS', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'catalog', label: 'Kelola Katalog', icon: <Package className="w-4 h-4" /> },
    {
      id: 'vault',
      label: 'Brankas Admin',
      icon: <Archive className="w-4 h-4" />,
      count: vaultItems.length,
    },
    {
      id: 'moderation',
      label: 'Testimoni & Feedback',
      icon: <MessageSquare className="w-4 h-4" />,
      count: pendingTestiCount + newFeedbackCount,
    },
    { id: 'emails', label: 'Notifikasi Email', icon: <Mail className="w-4 h-4" /> },
    { id: 'domain', label: 'Publikasi & WA', icon: <Globe className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col lg:flex-row bg-[#F6F7FB]">
      {/* Sidebar Navigation (solid deep indigo-purple) */}
      <aside className="w-full lg:w-64 shrink-0 bg-[#1E1B4B] text-white flex flex-col justify-between">
        <div>
          <div className="px-5 py-5 border-b border-[#312E81]">
            <div className="font-display text-base font-bold text-white">Admin Console</div>
            <div className="text-xs text-[#C7D2FE] truncate mt-0.5">{user?.email}</div>
          </div>

          <nav aria-label="Menu Admin" className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'text-white'
                      : 'text-[#CBD5E1] hover:bg-[#312E81] hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="adminSidebarActive"
                      transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                      className="absolute inset-0 bg-[#5B21B6] rounded-xl"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-2.5">
                    {item.icon}
                    {item.label}
                  </span>
                  {item.count !== undefined && item.count > 0 && (
                    <span className="relative z-10 font-mono text-[11px] bg-[#1D4ED8] text-white rounded-md px-1.5 py-0.5 tabular-nums">
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-[#312E81] hidden lg:block">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border border-[#4338CA] text-[#E0E7FF] hover:bg-[#312E81] transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            Keluar Admin
          </button>
        </div>
      </aside>

      {/* Main Content Viewport */}
      <div className="flex-1 min-w-0">
        {/* Contextual Breadcrumb Bar */}
        <div className="bg-white border-b border-[#DDDCEB] px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="text-sm text-[#475569]">
            <span>AVE STORE</span>
            <span className="mx-2">/</span>
            <span className="font-semibold text-[#0F172A]">
              {navItems.find((n) => n.id === activeTab)?.label}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!paymentFromFirestore && (
              <button
                type="button"
                onClick={handleSeedInitial}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#1D4ED8] hover:bg-[#1E40AF] text-white cursor-pointer whitespace-nowrap"
              >
                <Database className="w-3.5 h-3.5" aria-hidden="true" />
                Sinkronkan Data Awal ke Firestore
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadAdminData()}
              disabled={loadingData}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border border-[#CBD5E1] bg-white text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Muat Ulang Data
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6 max-w-6xl">
          <AnimatePresence>
            {bannerStatus && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                role="status"
                className={`px-4 py-3 rounded-xl border text-sm flex items-start justify-between gap-3 ${
                  bannerStatus.type === 'success'
                    ? 'bg-[#DCFCE7] border-[#86EFAC] text-[#166534]'
                    : 'bg-[#FEE2E2] border-[#FCA5A5] text-[#991B1B]'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {bannerStatus.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <span>{bannerStatus.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setBannerStatus(null)}
                  aria-label="Tutup notifikasi"
                  className="opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* WHATSAPP QUICK-COMPLETE PANEL (Triggered via ?wa_done=AVE-XXXXXXXX) */}
          {waDoneInvoiceCode && (
            <div
              data-testid="wa-quick-complete-panel"
              className="bg-white border-2 border-[#1D4ED8] rounded-2xl p-5 space-y-4 shadow-[4px_4px_0_0_#1E1B4B]"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-lg bg-[#5B21B6] text-white inline-flex items-center justify-center">
                    <Zap className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="font-display text-base font-bold text-[#0F172A]">
                      Sinkronisasi Cepat WhatsApp → Website
                    </h2>
                    <p className="text-xs text-[#475569]">
                      Tautan dari chat WhatsApp untuk invoice{' '}
                      <strong className="font-mono text-[#1D4ED8]">{waDoneInvoiceCode}</strong>
                    </p>
                  </div>
                </div>
                {onClearWaDone && (
                  <button
                    type="button"
                    onClick={() => {
                      setWaQuickDoneOrder(null);
                      onClearWaDone();
                    }}
                    className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] text-xs font-semibold text-[#475569] hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    Tutup Panel
                  </button>
                )}
              </div>

              {(() => {
                const matched = orders.find(
                  (o) => o.invoiceCode.toUpperCase() === waDoneInvoiceCode.toUpperCase(),
                );
                if (!matched) {
                  return (
                    <div className="bg-[#F6F7FB] border border-[#DDDCEB] rounded-xl p-4 text-xs text-[#475569] flex flex-wrap items-center justify-between gap-3">
                      <span>
                        Pesanan <strong>{waDoneInvoiceCode}</strong> belum ditemukan di daftar terbaru. Klik Muat Ulang Data jika pesanan baru saja masuk.
                      </span>
                      <button
                        type="button"
                        onClick={() => void loadAdminData()}
                        className="px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white font-semibold cursor-pointer"
                      >
                        Muat Ulang
                      </button>
                    </div>
                  );
                }

                const completionWaUrl = buildWhatsAppCompletionUrl({
                  customerContact: matched.customerContact,
                  invoiceCode: matched.invoiceCode,
                  customerName: matched.customerName,
                  productName: matched.productName,
                  adminNote: matched.adminNote || waQuickNote,
                  siteOrigin: typeof window !== 'undefined' ? window.location.origin : 'https://avestore.lol',
                });

                return (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-[#F6F7FB] border border-[#E2E8F0] rounded-xl p-3.5 text-xs">
                      <div>
                        <span className="text-[#64748B] block">Pembeli</span>
                        <strong className="text-[#0F172A]">{matched.customerName}</strong>
                      </div>
                      <div>
                        <span className="text-[#64748B] block">Produk</span>
                        <strong className="text-[#0F172A]">{matched.productName}</strong>
                      </div>
                      <div>
                        <span className="text-[#64748B] block">Total</span>
                        <strong className="font-mono text-[#5B21B6]">{formatIDR(matched.amount)}</strong>
                      </div>
                      <div>
                        <span className="text-[#64748B] block">Status Website</span>
                        <strong className="text-[#1D4ED8]">{getOrderStatusLabel(matched.status)}</strong>
                      </div>
                    </div>

                    {matched.status === 'completed' || waQuickDoneOrder?.invoiceCode === matched.invoiceCode ? (
                      <div className="bg-[#DCFCE7] border border-[#86EFAC] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="text-xs text-[#166534] font-semibold">
                          Pesanan {matched.invoiceCode} sudah berstatus SELESAI di website &amp; Cek Pesanan!
                        </div>
                        {completionWaUrl && (
                          <a
                            href={completionWaUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5B21B6] hover:bg-[#4C1D95] text-white text-xs font-bold"
                          >
                            <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            Kirim Pesan Selesai ke WA Pembeli
                          </a>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
                        <input
                          type="text"
                          maxLength={240}
                          value={waQuickNote}
                          onChange={(e) => setWaQuickNote(e.target.value)}
                          placeholder="Catatan selesai (muncul di Cek Pesanan & email pembeli)"
                          className="flex-1 h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm"
                        />
                        <button
                          type="button"
                          disabled={waQuickWorking}
                          onClick={() => void handleQuickCompleteViaWa(matched, waQuickNote)}
                          className="h-10 px-5 rounded-lg bg-[#5B21B6] hover:bg-[#4C1D95] text-white text-xs font-bold shadow-[2px_2px_0_0_#1E1B4B] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          {waQuickWorking ? 'Menyinkronkan...' : 'Tandai Selesai Sekarang'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="ave-card p-5">
                  <div className="text-xs font-semibold text-[#64748B]">Total Pesanan</div>
                  <div className="font-mono text-2xl font-bold text-[#0F172A] mt-2 tabular-nums">
                    {orders.length}
                  </div>
                  <div className="text-xs text-[#1D4ED8] mt-1 tabular-nums">
                    {pendingOrdersCount} perlu diproses
                  </div>
                </div>

                <div className="ave-card p-5">
                  <div className="text-xs font-semibold text-[#64748B]">Payment &amp; QRIS</div>
                  <div className="font-mono text-2xl font-bold text-[#5B21B6] mt-2 tabular-nums">
                    {paymentSummary.readyCount} / {paymentSummary.totalCount}
                  </div>
                  <div className="text-xs text-[#475569] mt-1 tabular-nums">
                    {paymentSummary.maintenanceCount} sedang Maintenance
                  </div>
                </div>

                <div className="ave-card p-5">
                  <div className="text-xs font-semibold text-[#64748B]">Katalog &amp; Brankas</div>
                  <div className="font-mono text-2xl font-bold text-[#0F172A] mt-2 tabular-nums">
                    {products.length} / {vaultItems.length}
                  </div>
                  <div className="text-xs text-[#475569] mt-1">
                    Produk aktif · Arsip tersimpan
                  </div>
                </div>

                <div className="ave-card p-5">
                  <div className="text-xs font-semibold text-[#64748B]">Notifikasi Email</div>
                  <div className="font-display text-lg font-bold text-[#1D4ED8] mt-2">
                    {smtpConfigured ? 'SMTP Live Aktif' : 'Sandbox Preview'}
                  </div>
                  <div className="text-xs text-[#475569] mt-1 tabular-nums">
                    {emailLogs.length} email tercatat di sesi ini
                  </div>
                </div>
              </div>

              {/* Quick Action Shortcuts */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <button
                  type="button"
                  onClick={() => setActiveTab('monitor')}
                  className="ave-card ave-card-hover p-5 text-left cursor-pointer"
                >
                  <Activity className="w-5 h-5 text-[#5B21B6] mb-2" aria-hidden="true" />
                  <div className="font-display font-bold text-[#0F172A]">Pantau Seluruh Jalur</div>
                  <p className="text-xs text-[#475569] mt-1">
                    Lihat aktivitas real-time checkout, cek invoice, testimoni, feedback, dan server.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('payments')}
                  className="ave-card ave-card-hover p-5 text-left cursor-pointer"
                >
                  <QrCode className="w-5 h-5 text-[#1D4ED8] mb-2" aria-hidden="true" />
                  <div className="font-display font-bold text-[#0F172A]">Unggah Foto QRIS Manual</div>
                  <p className="text-xs text-[#475569] mt-1">
                    Pasang foto QRIS sendiri, tambah metode bank/e-wallet baru, atau set Maintenance.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('vault')}
                  className="ave-card ave-card-hover p-5 text-left cursor-pointer"
                >
                  <Archive className="w-5 h-5 text-[#5B21B6] mb-2" aria-hidden="true" />
                  <div className="font-display font-bold text-[#0F172A]">Brankas Simpan Apapun</div>
                  <p className="text-xs text-[#475569] mt-1">
                    Simpan stok lisensi, catatan toko, link supplier, dan cadangan gambar secara privat.
                  </p>
                </button>
              </div>

              <div className="bg-white border border-[#DDDCEB] rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold text-[#0F172A]">
                    Pesanan Terbaru
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('orders')}
                    className="text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                  >
                    Lihat Semua Pesanan
                  </button>
                </div>

                {orders.length === 0 ? (
                  <p className="text-sm text-[#64748B]">
                    Belum ada pesanan masuk di Firestore. Pesanan baru dari halaman utama akan langsung muncul di sini.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] text-xs text-[#64748B]">
                          <th className="py-2.5 pr-4 font-semibold">Invoice</th>
                          <th className="py-2.5 pr-4 font-semibold">Pelanggan</th>
                          <th className="py-2.5 pr-4 font-semibold">Produk</th>
                          <th className="py-2.5 pr-4 font-semibold text-right">Total</th>
                          <th className="py-2.5 font-semibold">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9]">
                        {orders.slice(0, 5).map((ord) => (
                          <tr key={ord.id}>
                            <td className="py-3 pr-4 font-mono text-xs font-semibold text-[#1D4ED8]">
                              {ord.invoiceCode}
                            </td>
                            <td className="py-3 pr-4 text-[#0F172A]">{ord.customerName}</td>
                            <td className="py-3 pr-4 text-[#475569]">{ord.productName}</td>
                            <td className="py-3 pr-4 font-mono text-right tabular-nums">
                              {formatIDR(ord.amount)}
                            </td>
                            <td className="py-3 text-xs font-semibold text-[#5B21B6]">
                              {getOrderStatusLabel(ord.status)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: FULL-SITE PATHWAY MONITOR */}
          {activeTab === 'monitor' && (
            <AdminPathwayMonitor
              firestoreLogs={firestoreLogs}
              serverLogs={serverLogs}
              countsSummary={{
                orders: orders.length,
                readyPayments: paymentSummary.readyCount,
                totalPayments: paymentSummary.totalCount,
                products: products.length,
                testimonials: testimonials.length,
                feedbacks: feedbacks.length,
                vaultItems: vaultItems.length,
                emails: emailLogs.length,
              }}
              onJumpTab={(t) => setActiveTab(t)}
            />
          )}

          {/* TAB 3: ORDERS */}
          {activeTab === 'orders' && (
            <div className="space-y-5">
              {waSyncQueue.length > 0 && (
                <div className="bg-[#EFF6FF] border-2 border-[#1D4ED8] rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-base font-bold text-[#1E1B4B] inline-flex items-center gap-2">
                      <Zap className="w-4 h-4 text-[#5B21B6]" aria-hidden="true" />
                      Antrean Sinkronisasi Bot WhatsApp ({waSyncQueue.length})
                    </h2>
                    <span className="text-xs text-[#1D4ED8] font-semibold">
                      Klik Terapkan agar status website &amp; email pembeli langsung sinkron
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {waSyncQueue.map((cmd) => (
                      <div
                        key={cmd.id}
                        className="bg-white border border-[#BFDBFE] rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                      >
                        <div className="space-y-0.5 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-[#1D4ED8]">{cmd.invoiceCode}</span>
                            <span>→</span>
                            <span className="font-bold text-[#5B21B6]">
                              {getOrderStatusLabel(cmd.targetStatus)}
                            </span>
                            <span className="text-[#64748B]">dari {cmd.sender}</span>
                          </div>
                          <p className="text-[#475569]">{cmd.note}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleApplyWaQueueCommand(cmd)}
                            className="px-3.5 py-2 rounded-lg bg-[#5B21B6] hover:bg-[#4C1D95] text-white text-xs font-semibold cursor-pointer"
                          >
                            Terapkan ke Website
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDismissWaQueueCommand(cmd.id)}
                            className="px-3 py-2 rounded-lg border border-[#CBD5E1] text-xs text-[#475569] hover:bg-[#F1F5F9] cursor-pointer"
                          >
                            Abaikan
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="bg-white border border-[#DDDCEB] rounded-2xl p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <input
                    type="search"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Cari kode invoice, nama, atau email..."
                    aria-label="Cari pesanan"
                    className="h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm w-full sm:w-80 focus:outline-none focus:border-[#5B21B6]"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {(['all', 'pending', 'processing', 'completed', 'cancelled'] as const).map(
                      (st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setOrderFilter(st)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                            orderFilter === st
                              ? 'bg-[#5B21B6] border-[#5B21B6] text-white'
                              : 'bg-white border-[#CBD5E1] text-[#475569]'
                          }`}
                        >
                          {st === 'all' ? 'Semua' : getOrderStatusLabel(st)}
                        </button>
                      ),
                    )}
                  </div>
                </div>

                {filteredOrders.length === 0 ? (
                  <div className="border-2 border-dashed border-[#CBD5E1] rounded-xl p-8 text-center text-sm text-[#64748B]">
                    Tidak ada pesanan yang cocok dengan filter saat ini.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredOrders.map((ord) => {
                      const isEditing = editingOrderId === ord.id;
                      const customerWaDigits = normalizeWhatsAppNumber(ord.customerContact);
                      const customerCompletionWaUrl = buildWhatsAppCompletionUrl({
                        customerContact: ord.customerContact,
                        invoiceCode: ord.invoiceCode,
                        customerName: ord.customerName,
                        productName: ord.productName,
                        adminNote: ord.adminNote,
                        siteOrigin:
                          typeof window !== 'undefined' ? window.location.origin : 'https://avestore.lol',
                      });

                      return (
                        <div key={ord.id} className="border border-[#DDDCEB] rounded-xl p-4 space-y-3">
                          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-mono font-bold text-[#1D4ED8]">
                                  {ord.invoiceCode}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-semibold text-[#0F172A]">
                                  {ord.customerName}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#475569]">{ord.customerEmail}</span>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#475569]">{ord.customerContact}</span>
                              </div>
                              <div className="text-sm font-semibold text-[#0F172A]">
                                {ord.productName} ({ord.quantity}x) — {ord.paymentMethodName}
                              </div>
                              {ord.notes && (
                                <div className="text-xs text-[#64748B]">
                                  Catatan Pembeli: {ord.notes}
                                </div>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                              <div className="text-right mr-1">
                                <div className="font-mono text-sm font-bold text-[#5B21B6] tabular-nums">
                                  {formatIDR(ord.amount)}
                                </div>
                                <div className="text-xs font-semibold text-[#1D4ED8]">
                                  {getOrderStatusLabel(ord.status)}
                                </div>
                              </div>

                              {ord.status !== 'completed' && ord.status !== 'cancelled' && (
                                <button
                                  type="button"
                                  disabled={waQuickWorking}
                                  onClick={() => void handleQuickCompleteViaWa(ord)}
                                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#5B21B6] hover:bg-[#4C1D95] text-white cursor-pointer disabled:opacity-60"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  Selesai via WA
                                </button>
                              )}

                              {ord.status === 'completed' && customerCompletionWaUrl ? (
                                <a
                                  href={customerCompletionWaUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-[#5B21B6] text-[#5B21B6] hover:bg-[#F1EFFB]"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                  Info Selesai WA
                                </a>
                              ) : customerWaDigits ? (
                                <a
                                  href={`https://wa.me/${customerWaDigits}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-[#1D4ED8] text-[#1D4ED8] hover:bg-[#EFF6FF]"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                  Chat WA
                                </a>
                              ) : null}

                              <button
                                type="button"
                                onClick={() => {
                                  if (isEditing) {
                                    setEditingOrderId(null);
                                  } else {
                                    setEditingOrderId(ord.id);
                                    setEditOrderStatus(ord.status);
                                    setEditOrderNote(ord.adminNote || '');
                                    setSendStatusEmail(true);
                                  }
                                }}
                                className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#1D4ED8] hover:bg-[#1E40AF] text-white cursor-pointer"
                              >
                                {isEditing ? 'Tutup' : 'Kelola'}
                              </button>
                            </div>
                          </div>

                        {isEditing && (
                          <div className="pt-3 border-t border-[#E2E8F0] grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                            <div className="md:col-span-3">
                              <label className="block text-xs font-semibold text-[#334155] mb-1">
                                Ubah Status
                              </label>
                              <select
                                value={editOrderStatus}
                                onChange={(e) => setEditOrderStatus(e.target.value as OrderStatus)}
                                className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white text-sm"
                              >
                                <option value="pending">Menunggu Pembayaran</option>
                                <option value="processing">Sedang Diproses</option>
                                <option value="completed">Pesanan Selesai</option>
                                <option value="cancelled">Dibatalkan</option>
                              </select>
                            </div>

                            <div className="md:col-span-5">
                              <label className="block text-xs font-semibold text-[#334155] mb-1">
                                Catatan Admin (Tampil di Cek Pesanan &amp; Email)
                              </label>
                              <input
                                type="text"
                                maxLength={240}
                                value={editOrderNote}
                                onChange={(e) => setEditOrderNote(e.target.value)}
                                placeholder="Contoh: Pesanan aktif, cek inbox Anda."
                                className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white text-sm"
                              />
                            </div>

                            <div className="md:col-span-4 flex flex-col gap-2">
                              <label className="inline-flex items-center gap-2 text-xs text-[#334155]">
                                <input
                                  type="checkbox"
                                  checked={sendStatusEmail}
                                  onChange={(e) => setSendStatusEmail(e.target.checked)}
                                />
                                Kirim Email Otomatis ke Pembeli
                              </label>
                              <button
                                type="button"
                                onClick={() => void handleSaveOrder(ord)}
                                className="h-10 px-4 rounded-lg bg-[#5B21B6] hover:bg-[#4C1D95] text-white text-xs font-semibold cursor-pointer"
                              >
                                Simpan Status &amp; Sinkronkan
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
              </div>
            </div>
          )}

          {/* TAB 4: PAYMENTS READY / MAINTENANCE + MANUAL QRIS PHOTO UPLOAD */}
          {activeTab === 'payments' && (
            <div className="space-y-6">
              <div className="bg-white border border-[#DDDCEB] rounded-2xl p-6 space-y-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0F172A]">
                    Kontrol Status Payment &amp; Foto QRIS Manual
                  </h2>
                  <p className="text-xs text-[#475569] mt-1">
                    Klik <strong>Edit &amp; Foto QRIS</strong> pada metode mana saja untuk mengunggah foto QRIS manual (PNG/JPG/WebP) atau mengubah nomor rekening. Perubahan langsung tampil di bar atas toko dan struk pesanan.
                  </p>
                </div>

                <div className="space-y-3">
                  {paymentMethods.map((method) => {
                    const isReady = method.status === 'ready';
                    const isEditing = editingPaymentId === method.id && payDraft !== null;
                    const hasQr = Boolean(method.qrImageUrl && method.qrImageUrl.trim().length > 0);

                    return (
                      <div
                        key={method.id}
                        className="border border-[#DDDCEB] rounded-xl p-4 space-y-4"
                      >
                        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                          <div className="flex items-start gap-4 flex-1 min-w-0">
                            {hasQr && (
                              <img
                                src={method.qrImageUrl}
                                alt={`QRIS ${method.name}`}
                                className="w-16 h-16 rounded-lg border border-[#DDDCEB] bg-white p-1 object-contain shrink-0"
                              />
                            )}
                            <div className="space-y-1 flex-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                                <span className={isReady ? 'text-[#15803D]' : 'text-[#B45309]'}>
                                  {isReady ? 'READY' : 'MAINTENANCE'}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#475569]">
                                  {method.category.toUpperCase()}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#475569] tabular-nums">
                                  Fee {method.feePercent}%
                                </span>
                                {hasQr && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-[#5B21B6]">Foto QRIS Terpasang</span>
                                  </>
                                )}
                              </div>
                              <div className="font-display text-base font-bold text-[#0F172A]">
                                {method.name}
                              </div>
                              <div className="font-mono text-xs text-[#1D4ED8] break-all">
                                {method.accountNumber} — a.n. {method.accountHolder}
                              </div>

                              <div className="pt-2 max-w-xl">
                                <input
                                  type="text"
                                  maxLength={200}
                                  value={
                                    maintenanceDrafts[method.id] !== undefined
                                      ? maintenanceDrafts[method.id]
                                      : method.maintenanceNote
                                  }
                                  onChange={(e) =>
                                    setMaintenanceDrafts((prev) => ({
                                      ...prev,
                                      [method.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Catatan saat Maintenance (mis. Estimasi normal pukul 23:00 WIB)"
                                  aria-label={`Catatan maintenance untuk ${method.name}`}
                                  className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs bg-[#F6F7FB] focus:bg-white focus:outline-none focus:border-[#5B21B6]"
                                />
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                if (isEditing) {
                                  setEditingPaymentId(null);
                                  setPayDraft(null);
                                } else {
                                  setEditingPaymentId(method.id);
                                  setPayDraft({ ...method, qrImageUrl: method.qrImageUrl || '' });
                                }
                              }}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs font-semibold border border-[#5B21B6] text-[#5B21B6] hover:bg-[#F1EFFB] cursor-pointer whitespace-nowrap"
                            >
                              <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                              {isEditing ? 'Tutup Editor' : 'Edit & Foto QRIS'}
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleTogglePayment(method)}
                              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer whitespace-nowrap ${
                                isReady
                                  ? 'bg-[#B45309] hover:bg-[#92400E]'
                                  : 'bg-[#1D4ED8] hover:bg-[#1E40AF]'
                              }`}
                            >
                              {isReady ? (
                                <>
                                  <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                                  Set Maintenance
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  Set Ready
                                </>
                              )}
                            </button>

                            {paymentFromFirestore && (
                              <button
                                type="button"
                                onClick={() => void adminDeletePaymentMethod(method.id)}
                                aria-label={`Hapus metode ${method.name}`}
                                className="w-9 h-9 rounded-lg inline-flex items-center justify-center border border-[#FCA5A5] text-[#B91C1C] hover:bg-[#FEE2E2] cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Inline Manual Edit & QRIS Photo Upload Drawer */}
                        {isEditing && payDraft && (
                          <div className="pt-4 border-t border-[#E2E8F0] bg-[#F6F7FB] rounded-xl p-4 space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                              <div>
                                <label className="block text-xs font-semibold text-[#334155] mb-1">
                                  Nama Tampilan
                                </label>
                                <input
                                  type="text"
                                  value={payDraft.name}
                                  onChange={(e) =>
                                    setPayDraft({ ...payDraft, name: e.target.value })
                                  }
                                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white text-sm"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-[#334155] mb-1">
                                  Nomor Rekening / Merchant ID
                                </label>
                                <input
                                  type="text"
                                  value={payDraft.accountNumber}
                                  onChange={(e) =>
                                    setPayDraft({ ...payDraft, accountNumber: e.target.value })
                                  }
                                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white font-mono text-sm"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-[#334155] mb-1">
                                  Atas Nama
                                </label>
                                <input
                                  type="text"
                                  value={payDraft.accountHolder}
                                  onChange={(e) =>
                                    setPayDraft({ ...payDraft, accountHolder: e.target.value })
                                  }
                                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white text-sm"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-[#334155] mb-1">
                                  Biaya Admin (%)
                                </label>
                                <input
                                  type="number"
                                  step="0.1"
                                  min={0}
                                  max={15}
                                  value={payDraft.feePercent}
                                  onChange={(e) =>
                                    setPayDraft({
                                      ...payDraft,
                                      feePercent: Number(e.target.value),
                                    })
                                  }
                                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white font-mono text-sm"
                                />
                              </div>
                            </div>

                            {/* QRIS Photo Uploader */}
                            <div className="bg-white border border-[#DDDCEB] rounded-xl p-4 space-y-3">
                              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                                <div>
                                  <div className="text-xs font-bold text-[#0F172A]">
                                    Foto QRIS / Kode QR Pembayaran (Manual)
                                  </div>
                                  <p className="text-[11px] text-[#64748B] mt-0.5">
                                    Unggah langsung foto QRIS dari galeri/komputer (PNG/JPG/WebP) atau tempel tautan https:// gambar QR.
                                  </p>
                                </div>
                                <div className="flex items-center gap-2">
                                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer">
                                    <ImagePlus className="w-4 h-4" aria-hidden="true" />
                                    {uploadingQr ? 'Mengompres...' : 'Unggah Foto QRIS'}
                                    <input
                                      type="file"
                                      accept="image/png,image/jpeg,image/webp"
                                      onChange={(e) => void handleQrFileUpload(e, 'edit')}
                                      className="sr-only"
                                    />
                                  </label>
                                  {payDraft.qrImageUrl && (
                                    <button
                                      type="button"
                                      onClick={() => setPayDraft({ ...payDraft, qrImageUrl: '' })}
                                      className="px-3 py-2 rounded-lg border border-[#FCA5A5] text-[#B91C1C] text-xs font-semibold hover:bg-[#FEE2E2] cursor-pointer"
                                    >
                                      Hapus Foto
                                    </button>
                                  )}
                                </div>
                              </div>

                              <input
                                type="text"
                                value={
                                  payDraft.qrImageUrl?.startsWith('data:image/')
                                    ? '[Foto QRIS lokal siap disimpan]'
                                    : payDraft.qrImageUrl || ''
                                }
                                onChange={(e) => {
                                  if (!e.target.value.startsWith('[Foto QRIS')) {
                                    setPayDraft({ ...payDraft, qrImageUrl: e.target.value });
                                  }
                                }}
                                placeholder="Atau tempel URL gambar QRIS (https://...)"
                                className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs font-mono"
                              />

                              {payDraft.qrImageUrl && (
                                <div className="pt-1">
                                  <img
                                    src={payDraft.qrImageUrl}
                                    alt={`Pratinjau QRIS ${payDraft.name}`}
                                    className="max-h-44 rounded-lg border border-[#E2E8F0] p-2 bg-white object-contain"
                                  />
                                </div>
                              )}
                            </div>

                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPaymentId(null);
                                  setPayDraft(null);
                                }}
                                className="px-4 py-2 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#475569] cursor-pointer"
                              >
                                Batal
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleSaveEditedPayment()}
                                className="px-5 py-2 rounded-lg bg-[#5B21B6] hover:bg-[#4C1D95] text-white text-xs font-semibold shadow-[2px_2px_0_0_#1E1B4B] cursor-pointer"
                              >
                                Simpan Perubahan &amp; QRIS
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Add New Payment Channel (with QRIS Photo Upload) */}
              <form
                onSubmit={handleAddPayment}
                className="bg-white border border-[#DDDCEB] rounded-2xl p-6 space-y-4"
              >
                <div>
                  <h3 className="font-display text-base font-bold text-[#0F172A]">
                    Tambah Metode Pembayaran / QRIS Manual Baru
                  </h3>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Tambahkan QRIS toko sendiri, rekening bank baru, atau e-wallet beserta foto QR jika diperlukan.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  <input
                    type="text"
                    placeholder="ID unik (mis. qris-toko atau seabank)"
                    value={newPayId}
                    onChange={(e) => setNewPayId(e.target.value)}
                    className="h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Nama tampilan (mis. QRIS Utama)"
                    value={newPayName}
                    onChange={(e) => setNewPayName(e.target.value)}
                    className="h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm"
                  />
                  <select
                    value={newPayCategory}
                    onChange={(e) => setNewPayCategory(e.target.value as PaymentCategory)}
                    className="h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm bg-white"
                  >
                    <option value="qris">QRIS (Dengan Foto QR)</option>
                    <option value="bank">Transfer Bank</option>
                    <option value="ewallet">E-Wallet</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Nomor Rekening / Merchant ID QRIS"
                    value={newPayAccount}
                    onChange={(e) => setNewPayAccount(e.target.value)}
                    className="h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm font-mono"
                  />
                  <input
                    type="text"
                    placeholder="Atas Nama"
                    value={newPayHolder}
                    onChange={(e) => setNewPayHolder(e.target.value)}
                    className="h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm"
                  />
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    max={15}
                    placeholder="Biaya Admin (%)"
                    value={newPayFee}
                    onChange={(e) => setNewPayFee(Number(e.target.value))}
                    className="h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm font-mono"
                  />
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-3 bg-[#F6F7FB] border border-[#DDDCEB] rounded-xl p-3.5">
                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer shrink-0">
                    <ImagePlus className="w-4 h-4" aria-hidden="true" />
                    {uploadingQr ? 'Memproses...' : 'Unggah Foto QRIS (Opsional)'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => void handleQrFileUpload(e, 'new')}
                      className="sr-only"
                    />
                  </label>
                  <input
                    type="text"
                    value={
                      newPayQrUrl.startsWith('data:image/')
                        ? '[Foto QRIS lokal terunggah]'
                        : newPayQrUrl
                    }
                    onChange={(e) => {
                      if (!e.target.value.startsWith('[Foto QRIS')) {
                        setNewPayQrUrl(e.target.value);
                      }
                    }}
                    placeholder="Atau tempel URL foto QRIS https://..."
                    className="flex-1 h-9 px-3 rounded-lg border border-[#CBD5E1] bg-white text-xs font-mono"
                  />
                  {newPayQrUrl && (
                    <button
                      type="button"
                      onClick={() => setNewPayQrUrl('')}
                      className="text-xs font-semibold text-[#B91C1C] hover:underline cursor-pointer"
                    >
                      Hapus
                    </button>
                  )}
                </div>

                {newPayQrUrl && (
                  <img
                    src={newPayQrUrl}
                    alt="Pratinjau QRIS baru"
                    className="max-h-36 rounded-lg border border-[#DDDCEB] p-1.5 bg-white object-contain"
                  />
                )}

                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#5B21B6] hover:bg-[#4C1D95] text-white text-xs font-semibold shadow-[2px_2px_0_0_#1E1B4B] cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  Simpan Metode Pembayaran
                </button>
              </form>
            </div>
          )}

          {/* TAB 5: CATALOG MANAGER */}
          {activeTab === 'catalog' && (
            <AdminCatalogManager
              products={products}
              onRefresh={loadAdminData}
              onBanner={setBannerStatus}
            />
          )}

          {/* TAB 6: PRIVATE ADMIN VAULT */}
          {activeTab === 'vault' && (
            <AdminVaultManager
              items={vaultItems}
              onRefresh={loadAdminData}
              onBanner={setBannerStatus}
            />
          )}

          {/* TAB 7: MODERATION */}
          {activeTab === 'moderation' && (
            <div className="bg-white border border-[#DDDCEB] rounded-2xl p-6 space-y-5">
              <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-4">
                <button
                  type="button"
                  onClick={() => setModSubTab('testimonials')}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                    modSubTab === 'testimonials'
                      ? 'bg-[#5B21B6] text-white'
                      : 'bg-[#F1F5F9] text-[#475569]'
                  }`}
                >
                  Testimoni ({testimonials.length})
                </button>
                <button
                  type="button"
                  onClick={() => setModSubTab('feedback')}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                    modSubTab === 'feedback'
                      ? 'bg-[#1D4ED8] text-white'
                      : 'bg-[#F1F5F9] text-[#475569]'
                  }`}
                >
                  Feedback Pelanggan ({feedbacks.length})
                </button>
              </div>

              {modSubTab === 'testimonials' ? (
                testimonials.length === 0 ? (
                  <p className="text-sm text-[#64748B]">
                    Belum ada testimoni tersimpan di Firestore.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {testimonials.map((item) => (
                      <div
                        key={item.id}
                        className="border border-[#DDDCEB] rounded-xl p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-[#0F172A]">{item.customerName}</span>
                            <span>·</span>
                            <span className="text-[#475569]">{item.productName}</span>
                            <span>·</span>
                            <span className="font-mono font-semibold text-[#5B21B6]">
                              {item.rating}/5 Bintang
                            </span>
                            {item.isVerified && (
                              <>
                                <span>·</span>
                                <span className="text-[#1D4ED8] font-semibold">
                                  Terverifikasi ({item.verifiedInvoice || 'Admin'})
                                </span>
                              </>
                            )}
                          </div>
                          <span
                            className={`font-semibold uppercase ${
                              item.status === 'approved'
                                ? 'text-[#15803D]'
                                : item.status === 'rejected'
                                  ? 'text-[#B91C1C]'
                                  : 'text-[#B45309]'
                            }`}
                          >
                            {item.status}
                          </span>
                        </div>

                        <p className="text-sm text-[#1E293B]">&ldquo;{item.message}&rdquo;</p>

                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            maxLength={400}
                            value={replyDrafts[item.id] ?? item.adminReply}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({
                                ...prev,
                                [item.id]: e.target.value,
                              }))
                            }
                            placeholder="Tulis balasan resmi AVE STORE (opsional)..."
                            className="flex-1 h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleModerateTestimonial(item, 'approved')}
                              className="px-3.5 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer"
                            >
                              Setujui
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleModerateTestimonial(item, 'rejected')}
                              className="px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-[#475569] hover:bg-[#F1F5F9] text-xs font-semibold cursor-pointer"
                            >
                              Tolak
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await adminDeleteTestimonial(item.id);
                                await loadAdminData();
                              }}
                              aria-label={`Hapus testimoni ${item.customerName}`}
                              className="w-8 h-8 rounded-lg inline-flex items-center justify-center border border-[#FCA5A5] text-[#B91C1C] hover:bg-[#FEE2E2] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : feedbacks.length === 0 ? (
                <p className="text-sm text-[#64748B]">Belum ada feedback pelanggan yang masuk.</p>
              ) : (
                <div className="space-y-4">
                  {feedbacks.map((fb) => (
                    <div key={fb.id} className="border border-[#DDDCEB] rounded-xl p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-[#0F172A]">{fb.customerName}</span>
                          <span>·</span>
                          <span className="text-[#1D4ED8]">{fb.customerEmail}</span>
                          <span>·</span>
                          <span className="font-semibold text-[#5B21B6]">
                            {getFeedbackCategoryLabel(fb.category)}
                          </span>
                        </div>
                        <span className="font-semibold uppercase text-[#475569]">
                          {fb.status}
                        </span>
                      </div>
                      <p className="text-sm text-[#1E293B]">{fb.message}</p>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          maxLength={600}
                          value={replyDrafts[fb.id] ?? fb.adminReply}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({
                              ...prev,
                              [fb.id]: e.target.value,
                            }))
                          }
                          placeholder="Catatan tindak lanjut admin..."
                          className="flex-1 h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => void handleUpdateFeedbackStatus(fb, 'reviewed')}
                          className="px-3.5 py-2 rounded-lg border border-[#1D4ED8] text-[#1D4ED8] text-xs font-semibold hover:bg-[#EFF6FF] cursor-pointer"
                        >
                          Ditinjau
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleUpdateFeedbackStatus(fb, 'resolved')}
                          className="px-3.5 py-2 rounded-lg bg-[#5B21B6] hover:bg-[#4C1D95] text-white text-xs font-semibold cursor-pointer"
                        >
                          Selesai
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 8: AUTOMATED EMAIL NOTIFICATIONS */}
          {activeTab === 'emails' && (
            <div className="space-y-6">
              <div className="bg-white border border-[#DDDCEB] rounded-2xl p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#0F172A]">
                      Pusat Notifikasi Email Otomatis
                    </h2>
                    <p className="text-xs text-[#475569] mt-1">
                      Mode saat ini:{' '}
                      <strong className="text-[#1D4ED8]">
                        {smtpConfigured ? 'SMTP Live Aktif' : 'Sandbox Preview (Siap SMTP)'}
                      </strong>{' '}
                      · Penerima Alert Admin: <strong>{adminNotifyEmail}</strong>
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={handleSendTestEmail}
                  className="flex flex-col sm:flex-row gap-3 pt-2"
                >
                  <input
                    type="email"
                    required
                    value={testEmailTarget}
                    onChange={(e) => setTestEmailTarget(e.target.value)}
                    placeholder="Email tujuan uji coba"
                    className="flex-1 h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm"
                  />
                  <button
                    type="submit"
                    disabled={sendingTestEmail}
                    className="inline-flex items-center justify-center gap-2 px-5 h-10 rounded-lg bg-[#5B21B6] hover:bg-[#4C1D95] text-white text-xs font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    {sendingTestEmail ? 'Mengirim...' : 'Kirim Email Uji Coba'}
                  </button>
                </form>

                {!smtpConfigured && (
                  <div className="bg-[#F6F7FB] border border-[#DDDCEB] rounded-xl p-4 text-xs text-[#334155] space-y-1.5">
                    <div className="font-semibold text-[#5B21B6]">
                      Cara Mengaktifkan Pengiriman Email Live (SMTP)
                    </div>
                    <p>
                      Tambahkan variabel berikut pada panel <strong>Secrets / Environment Variables</strong> server Anda:
                    </p>
                    <div className="font-mono text-[11px] bg-white border border-[#E2E8F0] rounded-lg p-2.5 text-[#0F172A]">
                      SMTP_HOST · SMTP_PORT=587 · SMTP_USER · SMTP_PASS · SMTP_FROM=&quot;AVE STORE &lt;noreply@avestore.lol&gt;&quot;
                    </div>
                  </div>
                )}
              </div>

              <div className="bg-white border border-[#DDDCEB] rounded-2xl p-6 space-y-4">
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Riwayat Pengiriman Email ({emailLogs.length})
                </h3>
                {emailLogs.length === 0 ? (
                  <p className="text-sm text-[#64748B]">
                    Belum ada email tercatat di sesi server ini. Coba kirim email uji coba di atas atau buat pesanan baru.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {emailLogs.map((log) => (
                      <div key={log.id} className="border border-[#DDDCEB] rounded-xl p-4 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#0F172A]">{log.subject}</span>
                          <span className="font-mono text-[#1D4ED8] uppercase">
                            {log.deliveryMode} · {log.status}
                          </span>
                        </div>
                        <div className="text-xs text-[#475569]">
                          Penerima: <span className="font-mono">{log.recipient}</span> ·{' '}
                          {new Date(log.createdAtIso).toLocaleString('id-ID')}
                        </div>
                        <p className="text-xs text-[#64748B] bg-[#F6F7FB] border border-[#E2E8F0] rounded-lg p-2.5">
                          {log.previewText}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 9: PUBLIKASI, WHATSAPP SYNC & DOMAIN */}
          {activeTab === 'domain' && (
            <div className="space-y-6">
              {/* Editable Store WhatsApp & Domain Settings */}
              <form
                onSubmit={handleSaveStoreSettings}
                className="bg-white border-2 border-[#5B21B6] rounded-2xl p-6 space-y-4"
              >
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0F172A]">
                    Pengaturan Nomor WhatsApp Toko &amp; Domain
                  </h2>
                  <p className="text-xs text-[#475569] mt-1">
                    Nomor ini otomatis menjadi tujuan tombol <strong>Konfirmasi di WhatsApp</strong> setelah pembeli membuat pesanan di website.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                      Nomor WhatsApp Admin Toko
                    </label>
                    <input
                      type="text"
                      maxLength={24}
                      value={settingsWaNumber}
                      onChange={(e) => setSettingsWaNumber(e.target.value)}
                      placeholder="Contoh: 081234567890 atau 6281234567890"
                      className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                      Domain Utama
                    </label>
                    <input
                      type="text"
                      maxLength={60}
                      value={settingsDomain}
                      onChange={(e) => setSettingsDomain(e.target.value)}
                      placeholder="avestore.lol"
                      className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                      Catatan Pengumuman Toko
                    </label>
                    <input
                      type="text"
                      maxLength={240}
                      value={settingsAnnouncement}
                      onChange={(e) => setSettingsAnnouncement(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="px-5 py-2.5 rounded-lg bg-[#5B21B6] hover:bg-[#4C1D95] text-white text-xs font-bold shadow-[2px_2px_0_0_#1E1B4B] cursor-pointer disabled:opacity-60"
                  >
                    {savingSettings ? 'Menyimpan...' : 'Simpan Nomor WhatsApp & Pengaturan'}
                  </button>
                </div>
              </form>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Public Deployment & Live Testing Steps */}
                <div className="bg-white border border-[#DDDCEB] rounded-2xl p-6 space-y-4">
                  <h2 className="font-display text-lg font-bold text-[#0F172A]">
                    Cara Akses Publik &amp; Uji Coba Sekarang
                  </h2>
                  <ol className="space-y-3 text-sm text-[#334155]">
                    <li className="border-b border-[#F1F5F9] pb-3">
                      <strong className="text-[#5B21B6] block">1. Aktifkan URL Publik Instan</strong>
                      Klik tombol <strong>Share / Deploy</strong> di pojok kanan atas AI Studio agar website langsung aktif di link publik Cloud Run (bisa langsung dibuka dari HP, laptop, dan dibagikan ke pembeli untuk uji coba).
                    </li>
                    <li className="border-b border-[#F1F5F9] pb-3">
                      <strong className="text-[#1D4ED8] block">2. Izinkan Login Admin di Domain Publik</strong>
                      Buka <strong>Firebase Console → Authentication → Settings → Authorized domains</strong>, lalu tambahkan hostname URL publik Anda (dan nanti <span className="font-mono">avestore.lol</span> serta <span className="font-mono">avestore.com</span>) agar tombol Login Admin Google berjalan mulus.
                    </li>
                    <li>
                      <strong className="text-[#5B21B6] block">3. Hubungkan Domain avestore.lol / avestore.com</strong>
                      Saat siap pindah ke domain sendiri, deploy ke Cloud Run lalu petakan custom domain <span className="font-mono">avestore.lol</span> (dan redirect 301 dari <span className="font-mono">avestore.com</span>). Database Firestore tetap terhubung otomatis.
                    </li>
                  </ol>
                </div>

                {/* WhatsApp <-> Website Sync Architecture */}
                <div className="bg-white border border-[#DDDCEB] rounded-2xl p-6 space-y-4">
                  <h2 className="font-display text-lg font-bold text-[#0F172A]">
                    Sinkronisasi Transaksi WhatsApp → Website
                  </h2>
                  <ul className="space-y-3 text-sm text-[#334155]">
                    <li className="border-b border-[#F1F5F9] pb-3">
                      <strong className="text-[#1D4ED8] block">
                        Jalur 1 — Langsung Jalan Tanpa Bot (1-Klik dari Chat WA)
                      </strong>
                      Saat pembeli klik <strong>Konfirmasi di WhatsApp</strong>, pesan otomatis menyertakan kode invoice dan link khusus <span className="font-mono text-xs">/?wa_done=AVE-XXXX</span>. Begitu transaksi di WA selesai, Admin cukup tap link tersebut → klik <strong>Tandai Selesai Sekarang</strong> → status di Cek Pesanan otomatis Selesai &amp; email terkirim (aman, pembeli tidak bisa mengaksesnya).
                    </li>
                    <li className="border-b border-[#F1F5F9] pb-3">
                      <strong className="text-[#5B21B6] block">
                        Jalur 2 — Integrasi Bot WA Webhook (Opsional: Fonnte / Wablas / n8n)
                      </strong>
                      Status Secret Server:{' '}
                      <span className="font-mono font-bold text-[#1D4ED8]">
                        {waWebhookConfigured ? 'AKTIF' : 'BELUM DIATUR (Set WHATSAPP_WEBHOOK_SECRET)'}
                      </span>
                      <div className="mt-2 bg-[#F6F7FB] border border-[#E2E8F0] rounded-lg p-2.5 space-y-1.5 text-xs font-mono">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate">
                            POST {typeof window !== 'undefined' ? window.location.origin : 'https://avestore.lol'}/api/webhook/whatsapp-sync
                          </span>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const endpoint = `${window.location.origin}/api/webhook/whatsapp-sync`;
                                await navigator.clipboard.writeText(endpoint);
                                setCopiedWebhookUrl(true);
                                setTimeout(() => setCopiedWebhookUrl(false), 2000);
                              } catch {
                                setCopiedWebhookUrl(false);
                              }
                            }}
                            className="inline-flex items-center gap-1 text-[#1D4ED8] hover:underline shrink-0 cursor-pointer"
                          >
                            {copiedWebhookUrl ? (
                              <>
                                <Check className="w-3 h-3" /> Tersalin
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" /> Salin
                              </>
                            )}
                          </button>
                        </div>
                        <div className="text-[#475569]">Header: x-webhook-secret: &lt;WHATSAPP_WEBHOOK_SECRET&gt;</div>
                        <div className="text-[#5B21B6]">Format Pesan WA: SELESAI AVE-8K4M2P9Q Akun sudah aktif</div>
                      </div>
                    </li>
                    <li className="flex items-center gap-2 text-xs text-[#475569]">
                      <ExternalLink className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                      Setelah status diubah menjadi Selesai, gunakan tombol <strong>Info Selesai WA</strong> pada pesanan untuk mengirim pesan selesai + ajakan testimoni ke WA pembeli dalam 1 klik.
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
