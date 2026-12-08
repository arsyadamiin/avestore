import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  Archive,
  Check,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  ImagePlus,
  Package,
  Pin,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ActivityChannel,
  ActivityLogRecord,
  AdminVaultItem,
  ProductItem,
  VaultCategory,
} from '../types/store';
import {
  formatIDR,
  getActivityChannelLabel,
  getVaultCategoryLabel,
  slugifySafeId,
  validateProductInput,
  validateVaultItemInput,
} from '../utils/storeLogic';
import { compressImageFileToDataUrl } from '../utils/imageCompress';
import {
  adminDeleteProduct,
  adminDeleteVaultItem,
  adminSaveProduct,
  adminSaveVaultItem,
} from '../services/storeApi';

function formatEventTime(record: ActivityLogRecord): string {
  if (record.createdAtIso) {
    return new Date(record.createdAtIso).toLocaleString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: 'short',
    });
  }
  const ts = record.createdAt as { toDate?: () => Date } | undefined;
  if (ts && typeof ts.toDate === 'function') {
    return ts.toDate().toLocaleString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: 'short',
    });
  }
  return 'Baru saja';
}

const ALL_CHANNELS: ActivityChannel[] = [
  'order',
  'payment',
  'tracker',
  'testimonial',
  'feedback',
  'catalog',
  'vault',
  'email',
];

// ============================================================================
// 1. FULL-SITE PATHWAY MONITOR (Pantau Seluruh Jalur Website)
// ============================================================================

interface AdminPathwayMonitorProps {
  firestoreLogs: ActivityLogRecord[];
  serverLogs: ActivityLogRecord[];
  countsSummary: {
    orders: number;
    readyPayments: number;
    totalPayments: number;
    products: number;
    testimonials: number;
    feedbacks: number;
    vaultItems: number;
    emails: number;
  };
  onJumpTab: (tab: 'orders' | 'payments' | 'catalog' | 'vault' | 'moderation' | 'emails') => void;
}

export function AdminPathwayMonitor({
  firestoreLogs,
  serverLogs,
  countsSummary,
  onJumpTab,
}: AdminPathwayMonitorProps) {
  const [channelFilter, setChannelFilter] = useState<'all' | ActivityChannel>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const mergedLogs = useMemo(() => {
    const map = new Map<string, ActivityLogRecord & { source: 'Firestore' | 'Server Live' }>();
    for (const item of serverLogs) {
      map.set(`srv-${item.id}`, { ...item, source: 'Server Live' });
    }
    for (const item of firestoreLogs) {
      map.set(`fs-${item.id}`, { ...item, source: 'Firestore' });
    }
    return Array.from(map.values());
  }, [firestoreLogs, serverLogs]);

  const filteredLogs = useMemo(() => {
    return mergedLogs.filter((item) => {
      if (channelFilter !== 'all' && item.channel !== channelFilter) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.trim().toLowerCase();
      return (
        item.action.toLowerCase().includes(q) ||
        item.detail.toLowerCase().includes(q) ||
        item.channel.toLowerCase().includes(q)
      );
    });
  }, [mergedLogs, channelFilter, searchQuery]);

  const channelEventCounts = useMemo(() => {
    const counts: Record<ActivityChannel, number> = {
      order: 0,
      payment: 0,
      tracker: 0,
      testimonial: 0,
      feedback: 0,
      catalog: 0,
      vault: 0,
      email: 0,
    };
    for (const log of mergedLogs) {
      if (counts[log.channel] !== undefined) counts[log.channel] += 1;
    }
    return counts;
  }, [mergedLogs]);

  const pathwayCards: Array<{
    channel: ActivityChannel;
    metric: string;
    hint: string;
    jump?: 'orders' | 'payments' | 'catalog' | 'vault' | 'moderation' | 'emails';
  }> = [
    { channel: 'order', metric: `${countsSummary.orders} Pesanan`, hint: 'Checkout & invoice', jump: 'orders' },
    {
      channel: 'payment',
      metric: `${countsSummary.readyPayments}/${countsSummary.totalPayments} Ready`,
      hint: 'QRIS, Bank & E-Wallet',
      jump: 'payments',
    },
    {
      channel: 'tracker',
      metric: `${channelEventCounts.tracker} Cek`,
      hint: 'Pencarian kode invoice',
    },
    {
      channel: 'catalog',
      metric: `${countsSummary.products} Produk`,
      hint: 'Etalase layanan aktif',
      jump: 'catalog',
    },
    {
      channel: 'testimonial',
      metric: `${countsSummary.testimonials} Ulasan`,
      hint: 'Moderasi testimoni',
      jump: 'moderation',
    },
    {
      channel: 'feedback',
      metric: `${countsSummary.feedbacks} Pesan`,
      hint: 'Saran & laporan user',
      jump: 'moderation',
    },
    {
      channel: 'vault',
      metric: `${countsSummary.vaultItems} Arsip`,
      hint: 'Brankas penyimpanan',
      jump: 'vault',
    },
    {
      channel: 'email',
      metric: `${countsSummary.emails} Email`,
      hint: 'Notifikasi otomatis',
      jump: 'emails',
    },
  ];

  return (
    <div className="space-y-6">
      {/* 8-Pathway Live Radar Grid */}
      <div className="bg-white border border-[#DDDCEB] rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
              <Activity className="w-5 h-5 text-[#5B21B6]" aria-hidden="true" />
              Pantau Seluruh Jalur Website AVE STORE
            </h2>
            <p className="text-xs text-[#475569] mt-1">
              Semua jalur pengunjung, transaksi, pengecekan invoice, moderasi, brankas, dan email dipantau dalam satu pusat kendali.
            </p>
          </div>
          <span className="font-mono text-xs font-semibold text-[#1D4ED8] bg-[#EFF6FF] border border-[#BFDBFE] rounded-lg px-3 py-1.5 self-start sm:self-auto">
            {mergedLogs.length} Aktivitas Tercatat
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {pathwayCards.map((card) => {
            const isActiveFilter = channelFilter === card.channel;
            return (
              <motion.div
                key={card.channel}
                whileHover={{ y: -2 }}
                className={`p-4 rounded-xl border transition-colors ${
                  isActiveFilter
                    ? 'bg-[#F1EFFB] border-[#5B21B6] shadow-[2px_2px_0_0_#5B21B6]'
                    : 'bg-[#F6F7FB] border-[#DDDCEB]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-[#5B21B6]">
                    {getActivityChannelLabel(card.channel)}
                  </span>
                  <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                    {channelEventCounts[card.channel]} log
                  </span>
                </div>
                <div className="font-display text-lg font-bold text-[#0F172A] mt-1.5">
                  {card.metric}
                </div>
                <div className="text-xs text-[#64748B] mt-0.5">{card.hint}</div>

                <div className="mt-3 pt-2.5 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setChannelFilter((prev) => (prev === card.channel ? 'all' : card.channel))
                    }
                    className="text-[11px] font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                  >
                    {isActiveFilter ? 'Tampilkan Semua' : 'Filter Jalur'}
                  </button>
                  {card.jump && (
                    <button
                      type="button"
                      onClick={() => onJumpTab(card.jump!)}
                      className="text-[11px] font-semibold text-[#5B21B6] hover:underline cursor-pointer"
                    >
                      Kelola →
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Unified Activity Stream */}
      <div className="bg-white border border-[#DDDCEB] rounded-2xl p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search
              className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari aktivitas, kode invoice, atau jalur..."
              aria-label="Cari log jalur website"
              className="w-full h-10 pl-9 pr-3 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#5B21B6]"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setChannelFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                channelFilter === 'all'
                  ? 'bg-[#5B21B6] border-[#5B21B6] text-white'
                  : 'bg-white border-[#CBD5E1] text-[#475569]'
              }`}
            >
              Semua Jalur
            </button>
            {ALL_CHANNELS.map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => setChannelFilter(ch)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  channelFilter === ch
                    ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                    : 'bg-white border-[#CBD5E1] text-[#475569]'
                }`}
              >
                {getActivityChannelLabel(ch)}
              </button>
            ))}
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="border-2 border-dashed border-[#CBD5E1] rounded-xl p-8 text-center text-sm text-[#64748B]">
            Belum ada log aktivitas yang cocok dengan filter jalur ini. Setiap pesanan, cek invoice, testimoni, feedback, dan aksi admin akan langsung muncul di sini.
          </div>
        ) : (
          <div className="divide-y divide-[#E2E8F0] border border-[#DDDCEB] rounded-xl overflow-hidden">
            {filteredLogs.slice(0, 60).map((log) => (
              <div
                key={`${log.source}-${log.id}`}
                className="p-4 bg-white hover:bg-[#F6F7FB] transition-colors flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-[#5B21B6]">
                      {getActivityChannelLabel(log.channel)}
                    </span>
                    <span aria-hidden="true" className="text-[#94A3B8]">
                      ·
                    </span>
                    <span className="font-semibold text-[#1D4ED8] uppercase text-[10px]">
                      {log.actor}
                    </span>
                    <span aria-hidden="true" className="text-[#94A3B8]">
                      ·
                    </span>
                    <span className="text-[#64748B] font-mono text-[11px]">
                      {log.source}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-[#0F172A]">{log.action}</div>
                  <div className="text-xs text-[#475569]">{log.detail}</div>
                </div>
                <div className="text-xs font-mono text-[#64748B] shrink-0 tabular-nums">
                  {formatEventTime(log)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 2. MANUAL CATALOG MANAGER (Kelola Produk & Layanan)
// ============================================================================

interface AdminCatalogManagerProps {
  products: ProductItem[];
  onRefresh: () => Promise<void>;
  onBanner: (banner: { type: 'success' | 'error'; text: string }) => void;
}

export function AdminCatalogManager({
  products,
  onRefresh,
  onBanner,
}: AdminCatalogManagerProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Produk Digital');
  const [price, setPrice] = useState(25000);
  const [deliveryEstimate, setDeliveryEstimate] = useState('Otomatis 1–5 menit');
  const [summary, setSummary] = useState('');
  const [available, setAvailable] = useState(true);
  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setCategory('Produk Digital');
    setPrice(25000);
    setDeliveryEstimate('Otomatis 1–5 menit');
    setSummary('');
    setAvailable(true);
  };

  const startEdit = (item: ProductItem) => {
    setEditingId(item.id);
    setName(item.name);
    setCategory(item.category);
    setPrice(item.price);
    setDeliveryEstimate(item.deliveryEstimate);
    setSummary(item.summary);
    setAvailable(item.available ?? true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = editingId || slugifySafeId(name) || `prod-${Date.now()}`;
    const err = validateProductInput({
      id,
      name,
      category,
      price: Number(price),
      deliveryEstimate,
      summary,
    });
    if (err) {
      onBanner({ type: 'error', text: err });
      return;
    }

    setSaving(true);
    try {
      await adminSaveProduct({
        id,
        name: name.trim(),
        category: category.trim(),
        price: Math.round(Number(price)),
        deliveryEstimate: deliveryEstimate.trim(),
        summary: summary.trim(),
        available,
        sortOrder: editingId
          ? products.find((p) => p.id === editingId)?.sortOrder ?? 1
          : products.length + 1,
      });
      onBanner({
        type: 'success',
        text: editingId
          ? `Produk "${name.trim()}" berhasil diperbarui dan langsung tampil di toko.`
          : `Produk baru "${name.trim()}" berhasil ditambahkan ke etalase AVE STORE.`,
      });
      resetForm();
      await onRefresh();
    } catch {
      onBanner({ type: 'error', text: 'Gagal menyimpan produk ke Firestore.' });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAvailable = async (item: ProductItem) => {
    try {
      await adminSaveProduct({
        ...item,
        available: !(item.available ?? true),
      });
      onBanner({
        type: 'success',
        text: `Produk "${item.name}" kini ${!(item.available ?? true) ? 'Ditampilkan (Ready)' : 'Disembunyikan (Nonaktif)'}.`,
      });
      await onRefresh();
    } catch {
      onBanner({ type: 'error', text: 'Gagal mengubah status produk.' });
    }
  };

  const handleDelete = async (item: ProductItem) => {
    try {
      await adminDeleteProduct(item.id);
      onBanner({ type: 'success', text: `Produk "${item.name}" berhasil dihapus.` });
      if (editingId === item.id) resetForm();
      await onRefresh();
    } catch {
      onBanner({ type: 'error', text: 'Gagal menghapus produk.' });
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSave}
        className="bg-white border border-[#DDDCEB] rounded-2xl p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
              <Package className="w-5 h-5 text-[#5B21B6]" aria-hidden="true" />
              {editingId ? 'Edit Layanan / Produk' : 'Tambah Layanan / Produk Baru'}
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              Semua perubahan katalog langsung tersinkronisasi ke halaman utama dan form pemesanan.
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#CBD5E1] text-xs font-semibold text-[#475569] hover:bg-[#F1F5F9] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              Batal Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#334155] mb-1">
              Nama Produk / Layanan
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Canva Pro 1 Tahun"
              className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#5B21B6]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">
              Kategori
            </label>
            <input
              type="text"
              required
              maxLength={60}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Subscription / Top-Up / Jasa"
              className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#5B21B6]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">
              Harga (IDR)
            </label>
            <input
              type="number"
              required
              min={1000}
              max={100000000}
              value={price}
              onChange={(e) => setPrice(Number(e.target.value))}
              className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] font-mono text-sm focus:outline-none focus:border-[#5B21B6]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">
              Estimasi Proses
            </label>
            <input
              type="text"
              required
              maxLength={60}
              value={deliveryEstimate}
              onChange={(e) => setDeliveryEstimate(e.target.value)}
              placeholder="Otomatis 1–5 menit"
              className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#5B21B6]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#334155] mb-1">
              Deskripsi Singkat
            </label>
            <input
              type="text"
              required
              maxLength={300}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Jelaskan garansi, fitur, atau benefit layanan ini..."
              className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#5B21B6]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#334155] cursor-pointer">
            <input
              type="checkbox"
              checked={available}
              onChange={(e) => setAvailable(e.target.checked)}
            />
            Tampilkan produk ini di halaman depan toko
          </label>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#5B21B6] hover:bg-[#4C1D95] text-white text-xs font-semibold shadow-[2px_2px_0_0_#1E1B4B] cursor-pointer disabled:opacity-60"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan Produk' : 'Tambah ke Katalog'}
          </button>
        </div>
      </form>

      <div className="bg-white border border-[#DDDCEB] rounded-2xl p-6 space-y-4">
        <h3 className="font-display text-base font-bold text-[#0F172A]">
          Daftar Produk Etalase ({products.length})
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {products.map((item) => {
            const isAvail = item.available ?? true;
            return (
              <div
                key={item.id}
                className={`border rounded-xl p-4 flex flex-col justify-between gap-3 ${
                  isAvail ? 'border-[#DDDCEB] bg-white' : 'border-[#E2E8F0] bg-[#F8FAFC]'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#1D4ED8]">{item.category}</span>
                    <span
                      className={`font-semibold ${
                        isAvail ? 'text-[#15803D]' : 'text-[#B45309]'
                      }`}
                    >
                      {isAvail ? 'Tampil di Toko' : 'Disembunyikan'}
                    </span>
                  </div>
                  <div className="font-display font-bold text-[#0F172A]">{item.name}</div>
                  <p className="text-xs text-[#475569]">{item.summary}</p>
                  <div className="font-mono text-sm font-bold text-[#5B21B6] pt-1 tabular-nums">
                    {formatIDR(item.price)} · <span className="font-sans font-normal text-xs text-[#64748B]">{item.deliveryEstimate}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#F1F5F9]">
                  <button
                    type="button"
                    onClick={() => startEdit(item)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#1D4ED8] text-[#1D4ED8] text-xs font-semibold hover:bg-[#EFF6FF] cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleAvailable(item)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CBD5E1] text-[#334155] text-xs font-semibold hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    {isAvail ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                        Sembunyikan
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        Tampilkan
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(item)}
                    aria-label={`Hapus produk ${item.name}`}
                    className="ml-auto inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[#FCA5A5] text-[#B91C1C] hover:bg-[#FEE2E2] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. PRIVATE ADMIN VAULT (Brankas Simpan Apapun)
// ============================================================================

interface AdminVaultManagerProps {
  items: AdminVaultItem[];
  onRefresh: () => Promise<void>;
  onBanner: (banner: { type: 'success' | 'error'; text: string }) => void;
}

export function AdminVaultManager({
  items,
  onRefresh,
  onBanner,
}: AdminVaultManagerProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<VaultCategory>('catatan');
  const [content, setContent] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [pinned, setPinned] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [filterCat, setFilterCat] = useState<'all' | VaultCategory>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setCategory('catatan');
    setContent('');
    setAttachmentUrl('');
    setPinned(false);
  };

  const handleUploadAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      setAttachmentUrl(dataUrl);
      onBanner({ type: 'success', text: 'Foto/gambar berhasil dikompresi dan siap disimpan ke Brankas.' });
    } catch (err) {
      onBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memproses gambar.',
      });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateVaultItemInput({ title, category, content, attachmentUrl });
    if (err) {
      onBanner({ type: 'error', text: err });
      return;
    }

    setSaving(true);
    try {
      await adminSaveVaultItem({
        id: editingId || undefined,
        title,
        category,
        content,
        attachmentUrl,
        pinned,
      });
      onBanner({
        type: 'success',
        text: editingId
          ? `Arsip "${title.trim()}" berhasil diperbarui.`
          : `Data "${title.trim()}" aman tersimpan di Brankas Admin Firestore.`,
      });
      resetForm();
      await onRefresh();
    } catch {
      onBanner({ type: 'error', text: 'Gagal menyimpan ke Brankas Admin.' });
    } finally {
      setSaving(false);
    }
  };

  const handleCopyContent = async (item: AdminVaultItem) => {
    try {
      await navigator.clipboard.writeText(item.content);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setCopiedId(null);
    }
  };

  const sortedFiltered = useMemo(() => {
    return [...items]
      .filter((item) => {
        if (filterCat !== 'all' && item.category !== filterCat) return false;
        if (!searchTerm.trim()) return true;
        const q = searchTerm.trim().toLowerCase();
        return (
          item.title.toLowerCase().includes(q) ||
          item.content.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }, [items, filterCat, searchTerm]);

  return (
    <div className="space-y-6">
      {/* Save Anything Form */}
      <form
        onSubmit={handleSave}
        className="bg-white border border-[#DDDCEB] rounded-2xl p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
              <Archive className="w-5 h-5 text-[#5B21B6]" aria-hidden="true" />
              {editingId ? 'Edit Arsip Brankas' : 'Brankas Admin — Simpan Apapun'}
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              Penyimpanan pribadi khusus Admin (terkunci Firestore Rules): simpan catatan toko, stok lisensi, cadangan foto QRIS, link supplier, atau template balasan.
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#CBD5E1] text-xs font-semibold text-[#475569] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              Batal Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#334155] mb-1">
              Judul / Label Penyimpanan
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Stok Lisensi Canva Batch Mei / Backup QRIS Cadangan"
              className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#5B21B6]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">
              Kategori
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as VaultCategory)}
              className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white text-sm"
            >
              <option value="catatan">Catatan Toko</option>
              <option value="stok_akun">Stok &amp; Lisensi</option>
              <option value="asset_media">Asset &amp; Foto QR</option>
              <option value="link_penting">Link Supplier</option>
              <option value="lainnya">Arsip Lainnya</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#334155] mb-1">
            Isi Data / Catatan / Daftar Stok / Tautan (Hingga 4.000 karakter)
          </label>
          <textarea
            rows={4}
            required
            maxLength={4000}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Tempel catatan, daftar voucher, kontak supplier, template chat, atau informasi apapun yang ingin disimpan aman..."
            className="w-full p-3 rounded-lg border border-[#CBD5E1] text-sm font-mono focus:outline-none focus:border-[#5B21B6]"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
          <div className="md:col-span-7">
            <label className="block text-xs font-semibold text-[#334155] mb-1">
              Lampiran Foto / Gambar Opsional (Unggah langsung atau URL https://)
            </label>
            <input
              type="text"
              value={attachmentUrl.startsWith('data:image/') ? '[Foto lokal terunggah & siap disimpan]' : attachmentUrl}
              onChange={(e) => {
                if (!e.target.value.startsWith('[Foto lokal')) {
                  setAttachmentUrl(e.target.value);
                }
              }}
              placeholder="https://... atau klik tombol Unggah Foto di samping"
              className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-xs font-mono focus:outline-none focus:border-[#5B21B6]"
            />
          </div>
          <div className="md:col-span-5 flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-lg border border-[#1D4ED8] text-[#1D4ED8] hover:bg-[#EFF6FF] text-xs font-semibold cursor-pointer">
              <ImagePlus className="w-4 h-4" aria-hidden="true" />
              {uploading ? 'Memproses...' : 'Unggah Foto'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleUploadAttachment(e)}
                className="sr-only"
              />
            </label>
            {attachmentUrl && (
              <button
                type="button"
                onClick={() => setAttachmentUrl('')}
                className="px-3 h-10 rounded-lg border border-[#FCA5A5] text-[#B91C1C] text-xs font-semibold hover:bg-[#FEE2E2] cursor-pointer"
              >
                Hapus Foto
              </button>
            )}
          </div>
        </div>

        {attachmentUrl && (
          <div className="p-3 bg-[#F6F7FB] border border-[#DDDCEB] rounded-xl inline-block">
            <img
              src={attachmentUrl}
              alt="Pratinjau lampiran brankas"
              className="max-h-36 rounded-lg object-contain bg-white border border-[#E2E8F0] p-1"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#334155] cursor-pointer">
            <input
              type="checkbox"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
            />
            Sematkan di bagian paling atas (Pin)
          </label>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#5B21B6] hover:bg-[#4C1D95] text-white text-xs font-semibold shadow-[2px_2px_0_0_#1E1B4B] cursor-pointer disabled:opacity-60"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Simpan ke Brankas'}
          </button>
        </div>
      </form>

      {/* Vault Items List */}
      <div className="bg-white border border-[#DDDCEB] rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cari arsip di Brankas..."
            className="h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm w-full sm:w-72 focus:outline-none focus:border-[#5B21B6]"
          />
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'catatan', 'stok_akun', 'asset_media', 'link_penting', 'lainnya'] as const).map(
              (cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilterCat(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                    filterCat === cat
                      ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                      : 'bg-white border-[#CBD5E1] text-[#475569]'
                  }`}
                >
                  {cat === 'all' ? 'Semua' : getVaultCategoryLabel(cat)}
                </button>
              ),
            )}
          </div>
        </div>

        {sortedFiltered.length === 0 ? (
          <div className="border-2 border-dashed border-[#CBD5E1] rounded-xl p-8 text-center text-sm text-[#64748B]">
            Brankas masih kosong. Mulai simpan catatan, stok, link supplier, atau cadangan foto QRIS Anda di form atas.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {sortedFiltered.map((item) => (
              <div
                key={item.id}
                className={`border rounded-xl p-4 flex flex-col justify-between gap-3 ${
                  item.pinned ? 'border-[#5B21B6] bg-[#F8F6FF]' : 'border-[#DDDCEB] bg-white'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#1D4ED8]">
                      {getVaultCategoryLabel(item.category)}
                    </span>
                    {item.pinned && (
                      <span className="inline-flex items-center gap-1 font-semibold text-[#5B21B6]">
                        <Pin className="w-3 h-3" aria-hidden="true" />
                        Disematkan
                      </span>
                    )}
                  </div>
                  <h4 className="font-display font-bold text-[#0F172A]">{item.title}</h4>
                  <pre className="text-xs font-mono text-[#334155] whitespace-pre-wrap break-words bg-[#F6F7FB] border border-[#E2E8F0] rounded-lg p-3 max-h-40 overflow-y-auto">
                    {item.content}
                  </pre>
                  {item.attachmentUrl && (
                    <img
                      src={item.attachmentUrl}
                      alt={`Lampiran ${item.title}`}
                      className="max-h-40 rounded-lg border border-[#DDDCEB] bg-white p-1 object-contain"
                    />
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E2E8F0]">
                  <button
                    type="button"
                    onClick={() => void handleCopyContent(item)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] text-xs font-semibold text-[#334155] hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    {copiedId === item.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                        Disalin
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        Salin Isi
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(item.id);
                      setTitle(item.title);
                      setCategory(item.category);
                      setContent(item.content);
                      setAttachmentUrl(item.attachmentUrl);
                      setPinned(item.pinned);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#1D4ED8] text-[#1D4ED8] text-xs font-semibold hover:bg-[#EFF6FF] cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await adminDeleteVaultItem(item.id);
                        onBanner({ type: 'success', text: `Arsip "${item.title}" dihapus.` });
                        await onRefresh();
                      } catch {
                        onBanner({ type: 'error', text: 'Gagal menghapus arsip.' });
                      }
                    }}
                    aria-label={`Hapus arsip ${item.title}`}
                    className="ml-auto inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[#FCA5A5] text-[#B91C1C] hover:bg-[#FEE2E2] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
