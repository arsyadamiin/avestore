import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import nodemailer from 'nodemailer';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const ADMIN_EMAIL = 'cormunid@gmail.com';
const EMAIL_REGEX = /^[^\s@\r\n]+@[^\s@\r\n]+\.[^\s@\r\n]+$/;
const INVOICE_REGEX = /^AVE-[A-Z0-9]{6,12}$/;

interface FirebaseWebConfig {
  apiKey: string;
  projectId: string;
}

function loadFirebaseWebConfig(): FirebaseWebConfig | null {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    if (typeof parsed.apiKey === 'string' && typeof parsed.projectId === 'string') {
      return { apiKey: parsed.apiKey, projectId: parsed.projectId };
    }
    return null;
  } catch {
    return null;
  }
}

const firebaseWebConfig = loadFirebaseWebConfig();

interface EmailLogEntry {
  id: string;
  eventType: 'order_created' | 'order_status' | 'testimonial_new' | 'feedback_new' | 'test_email';
  recipient: string;
  subject: string;
  deliveryMode: 'smtp' | 'sandbox';
  status: 'sent' | 'queued' | 'failed';
  previewText: string;
  createdAtIso: string;
}

const emailLogHistory: EmailLogEntry[] = [];
const MAX_EMAIL_LOGS = 100;

type ActivityChannel =
  | 'order'
  | 'payment'
  | 'tracker'
  | 'testimonial'
  | 'feedback'
  | 'catalog'
  | 'vault'
  | 'email';

const ALLOWED_CHANNELS = new Set<ActivityChannel>([
  'order',
  'payment',
  'tracker',
  'testimonial',
  'feedback',
  'catalog',
  'vault',
  'email',
]);

interface ServerActivityEntry {
  id: string;
  channel: ActivityChannel;
  action: string;
  detail: string;
  actor: 'visitor' | 'customer' | 'admin' | 'system';
  createdAtIso: string;
}

const serverActivityHistory: ServerActivityEntry[] = [
  {
    id: `act_${crypto.randomBytes(5).toString('hex')}`,
    channel: 'email',
    action: 'Server AVE STORE aktif',
    detail: `Gateway notifikasi siap (${process.env.SMTP_HOST?.trim() ? 'SMTP Live' : 'Sandbox Preview'}) pada domain avestore.lol`,
    actor: 'system',
    createdAtIso: new Date().toISOString(),
  },
];
const MAX_ACTIVITY_LOGS = 150;

function recordServerActivity(params: {
  channel: ActivityChannel;
  action: string;
  detail: string;
  actor: ServerActivityEntry['actor'];
}): ServerActivityEntry {
  const entry: ServerActivityEntry = {
    id: `srv_${crypto.randomBytes(5).toString('hex')}`,
    channel: params.channel,
    action: cleanHeaderText(params.action, 100),
    detail: cleanHeaderText(params.detail, 240),
    actor: params.actor,
    createdAtIso: new Date().toISOString(),
  };
  serverActivityHistory.unshift(entry);
  if (serverActivityHistory.length > MAX_ACTIVITY_LOGS) {
    serverActivityHistory.pop();
  }
  return entry;
}

interface PendingWhatsAppSyncCommand {
  id: string;
  invoiceCode: string;
  targetStatus: 'processing' | 'completed' | 'cancelled';
  note: string;
  sender: string;
  rawMessage: string;
  receivedAtIso: string;
}

const pendingWaCommands: PendingWhatsAppSyncCommand[] = [];
const MAX_WA_COMMANDS = 50;

function isWhatsAppWebhookConfigured(): boolean {
  return Boolean(process.env.WHATSAPP_WEBHOOK_SECRET?.trim());
}

function verifyWebhookSecret(req: express.Request): { configured: boolean; ok: boolean } {
  const expected = process.env.WHATSAPP_WEBHOOK_SECRET?.trim() || '';
  if (!expected) {
    return { configured: false, ok: false };
  }
  const headerSecret =
    typeof req.headers['x-webhook-secret'] === 'string'
      ? req.headers['x-webhook-secret'].trim()
      : req.headers.authorization?.startsWith('Bearer ')
        ? req.headers.authorization.slice(7).trim()
        : '';
  if (!headerSecret) {
    return { configured: true, ok: false };
  }
  const expectedBuf = Buffer.from(expected, 'utf-8');
  const providedBuf = Buffer.from(headerSecret, 'utf-8');
  if (expectedBuf.length !== providedBuf.length) {
    return { configured: true, ok: false };
  }
  return { configured: true, ok: crypto.timingSafeEqual(expectedBuf, providedBuf) };
}

function parseWaBotCommand(rawMessage: string): {
  invoiceCode: string;
  targetStatus: 'processing' | 'completed' | 'cancelled';
  note: string;
} | null {
  const cleaned = cleanHeaderText(rawMessage, 320);
  if (!cleaned) return null;
  const match = cleaned.match(
    /^(?:#)?(SELESAI|DONE|LUNAS|COMPLETED|PROSES|PROCESS|BATAL|CANCEL)\s+(AVE-[A-Z0-9]{6,12})(?:\s+(.+))?$/i,
  );
  if (!match) return null;
  const verb = match[1].toUpperCase();
  const invoiceCode = match[2].toUpperCase();
  const note = cleanHeaderText(match[3] || '', 240);
  if (verb === 'PROSES' || verb === 'PROCESS') {
    return { invoiceCode, targetStatus: 'processing', note };
  }
  if (verb === 'BATAL' || verb === 'CANCEL') {
    return { invoiceCode, targetStatus: 'cancelled', note };
  }
  return { invoiceCode, targetStatus: 'completed', note };
}

function resolveSafeSiteOrigin(candidate?: string): string {
  const raw = (candidate || process.env.APP_URL || '').trim();
  if (/^https?:\/\/[a-zA-Z0-9.-]+(?::\d{1,5})?$/.test(raw)) {
    return raw.replace(/\/$/, '');
  }
  return 'https://avestore.lol';
}

// In-memory sliding-window rate limiter per IP
const rateBuckets = new Map<string, number[]>();
function isRateLimited(ip: string, limitCount = 20, windowMs = 5 * 60 * 1000): boolean {
  const now = Date.now();
  const entries = (rateBuckets.get(ip) || []).filter((ts) => now - ts < windowMs);
  if (entries.length >= limitCount) {
    rateBuckets.set(ip, entries);
    return true;
  }
  entries.push(now);
  rateBuckets.set(ip, entries);
  return false;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function cleanHeaderText(raw: string, maxLen: number): string {
  return raw.replace(/[\r\n]+/g, ' ').trim().slice(0, maxLen);
}

function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
    process.env.SMTP_USER?.trim() &&
    process.env.SMTP_PASS?.trim(),
  );
}

function getAdminNotifyRecipient(): string {
  const configured = process.env.ADMIN_NOTIFY_EMAIL?.trim() || '';
  return EMAIL_REGEX.test(configured) ? configured : ADMIN_EMAIL;
}

function buildBrandedHtmlEmail(title: string, badgeLabel: string, rows: Array<[string, string]>, footerNote: string): string {
  const safeTitle = escapeHtml(title);
  const safeBadge = escapeHtml(badgeLabel);
  const safeFooter = escapeHtml(footerNote);
  const rowHtml = rows
    .map(
      ([label, value]) => `
        <tr>
          <td style="padding:10px 0;border-bottom:1px solid #E2E8F0;color:#475569;font-size:13px;width:40%;">${escapeHtml(label)}</td>
          <td style="padding:10px 0;border-bottom:1px solid #E2E8F0;color:#0F172A;font-size:13px;font-weight:600;text-align:right;">${escapeHtml(value)}</td>
        </tr>`,
    )
    .join('');

  return `<!doctype html>
<html lang="id">
<body style="margin:0;padding:24px;background:#F7F8FC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #DDDCEB;">
    <tr>
      <td style="background:#5B21B6;padding:20px 24px;color:#FFFFFF;">
        <div style="font-size:18px;font-weight:700;letter-spacing:-0.02em;">AVE STORE</div>
        <div style="font-size:12px;color:#E9D5FF;margin-top:4px;">avestore.lol · avestore.com</div>
      </td>
    </tr>
    <tr>
      <td style="padding:24px;">
        <div style="font-size:12px;font-weight:700;color:#1D4ED8;margin-bottom:8px;">${safeBadge}</div>
        <h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;color:#0F172A;">${safeTitle}</h1>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
          ${rowHtml}
        </table>
        <p style="margin:20px 0 0;font-size:13px;line-height:1.6;color:#475569;">${safeFooter}</p>
      </td>
    </tr>
    <tr>
      <td style="background:#1E1B4B;padding:14px 24px;color:#CBD5E1;font-size:12px;">
        Notifikasi otomatis AVE STORE. Jangan membalas email ini secara langsung.
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function dispatchAutomatedEmail(params: {
  eventType: EmailLogEntry['eventType'];
  recipient: string;
  subject: string;
  text: string;
  html: string;
}): Promise<EmailLogEntry> {
  const safeRecipient = cleanHeaderText(params.recipient, 120);
  const safeSubject = cleanHeaderText(params.subject, 160);
  const previewText = params.text.replace(/\s+/g, ' ').trim().slice(0, 560);
  const id = `eml_${crypto.randomBytes(6).toString('hex')}`;
  const createdAtIso = new Date().toISOString();

  if (!EMAIL_REGEX.test(safeRecipient)) {
    const failedEntry: EmailLogEntry = {
      id,
      eventType: params.eventType,
      recipient: safeRecipient || 'invalid',
      subject: safeSubject,
      deliveryMode: isSmtpConfigured() ? 'smtp' : 'sandbox',
      status: 'failed',
      previewText: 'Alamat email penerima tidak valid.',
      createdAtIso,
    };
    emailLogHistory.unshift(failedEntry);
    if (emailLogHistory.length > MAX_EMAIL_LOGS) emailLogHistory.pop();
    return failedEntry;
  }

  if (isSmtpConfigured()) {
    try {
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: process.env.SMTP_SECURE === 'true',
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      });
      await transporter.sendMail({
        from: process.env.SMTP_FROM || `AVE STORE <${process.env.SMTP_USER}>`,
        to: safeRecipient,
        subject: safeSubject,
        text: params.text,
        html: params.html,
      });

      const entry: EmailLogEntry = {
        id,
        eventType: params.eventType,
        recipient: safeRecipient,
        subject: safeSubject,
        deliveryMode: 'smtp',
        status: 'sent',
        previewText,
        createdAtIso,
      };
      emailLogHistory.unshift(entry);
      if (emailLogHistory.length > MAX_EMAIL_LOGS) emailLogHistory.pop();
      return entry;
    } catch (err) {
      const reason = err instanceof Error ? err.message.slice(0, 140) : 'SMTP error';
      const failedEntry: EmailLogEntry = {
        id,
        eventType: params.eventType,
        recipient: safeRecipient,
        subject: safeSubject,
        deliveryMode: 'smtp',
        status: 'failed',
        previewText: `Gagal kirim SMTP (${reason}). ${previewText}`.slice(0, 560),
        createdAtIso,
      };
      emailLogHistory.unshift(failedEntry);
      if (emailLogHistory.length > MAX_EMAIL_LOGS) emailLogHistory.pop();
      return failedEntry;
    }
  }

  // Sandbox dispatch when SMTP env vars are not yet configured
  const sandboxEntry: EmailLogEntry = {
    id,
    eventType: params.eventType,
    recipient: safeRecipient,
    subject: safeSubject,
    deliveryMode: 'sandbox',
    status: 'sent',
    previewText,
    createdAtIso,
  };
  emailLogHistory.unshift(sandboxEntry);
  if (emailLogHistory.length > MAX_EMAIL_LOGS) emailLogHistory.pop();
  return sandboxEntry;
}

async function verifyAdminBearerToken(req: express.Request): Promise<{ ok: boolean; email?: string; reason?: string }> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, reason: 'Missing Bearer token' };
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) {
    return { ok: false, reason: 'Invalid token format' };
  }
  if (!firebaseWebConfig?.apiKey) {
    return { ok: false, reason: 'Firebase config unavailable' };
  }
  try {
    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseWebConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!response.ok) {
      return { ok: false, reason: 'Token verification failed' };
    }
    const data = (await response.json()) as {
      users?: Array<{ email?: string; emailVerified?: boolean }>;
    };
    const user = data.users?.[0];
    if (!user?.email || user.emailVerified !== true) {
      return { ok: false, reason: 'Email not verified' };
    }
    if (user.email.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
      return { ok: false, reason: 'Forbidden: admin access required' };
    }
    return { ok: true, email: user.email };
  } catch {
    return { ok: false, reason: 'Auth verification request failed' };
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'AVE STORE Notification Server',
      smtpConfigured: isSmtpConfigured(),
      whatsappWebhookConfigured: isWhatsAppWebhookConfigured(),
      domains: ['avestore.lol', 'avestore.com'],
    });
  });

  // Public lightweight zero-PII activity beacon for live Admin pathway monitor
  app.post('/api/activity', (req, res) => {
    const ip = req.ip || 'unknown';
    if (isRateLimited(`act:${ip}`, 40, 5 * 60 * 1000)) {
      res.status(429).json({ error: 'Terlalu banyak aktivitas tercatat.' });
      return;
    }
    const body = req.body ?? {};
    const channel = String(body.channel || '') as ActivityChannel;
    const action = cleanHeaderText(String(body.action || ''), 100);
    const detail = cleanHeaderText(String(body.detail || ''), 240);
    const rawActor = String(body.actor || 'visitor');
    const actor: ServerActivityEntry['actor'] =
      rawActor === 'customer' ? 'customer' : 'visitor';

    if (!ALLOWED_CHANNELS.has(channel) || action.length < 2 || detail.length < 2) {
      res.status(400).json({ error: 'Format aktivitas tidak valid.' });
      return;
    }

    const entry = recordServerActivity({ channel, action, detail, actor });
    res.json({ ok: true, id: entry.id });
  });

  // Public automated email trigger for new customer order
  app.post('/api/notify/order', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (isRateLimited(ip)) {
      res.status(429).json({ error: 'Terlalu banyak permintaan notifikasi. Coba lagi beberapa menit lagi.' });
      return;
    }

    const body = req.body ?? {};
    const invoiceCode = cleanHeaderText(String(body.invoiceCode || ''), 32);
    const customerName = cleanHeaderText(String(body.customerName || ''), 60);
    const customerEmail = cleanHeaderText(String(body.customerEmail || ''), 120);
    const productName = cleanHeaderText(String(body.productName || ''), 100);
    const paymentMethodName = cleanHeaderText(String(body.paymentMethodName || ''), 60);
    const amount = Number(body.amount);

    if (
      !INVOICE_REGEX.test(invoiceCode) ||
      customerName.length < 2 ||
      !EMAIL_REGEX.test(customerEmail) ||
      productName.length < 2 ||
      paymentMethodName.length < 2 ||
      !Number.isFinite(amount) ||
      amount < 1000
    ) {
      res.status(400).json({ error: 'Data pesanan tidak valid untuk pengiriman notifikasi email.' });
      return;
    }

    const formattedAmount = `Rp ${Math.round(amount).toLocaleString('id-ID')}`;
    const safeOrigin = resolveSafeSiteOrigin(typeof body.siteOrigin === 'string' ? body.siteOrigin : undefined);
    const adminQuickCompleteUrl = `${safeOrigin}/?wa_done=${encodeURIComponent(invoiceCode)}`;

    const customerEmailResult = await dispatchAutomatedEmail({
      eventType: 'order_created',
      recipient: customerEmail,
      subject: `[AVE STORE] Konfirmasi Pesanan ${invoiceCode}`,
      text: `Halo ${customerName}, pesanan ${productName} (${formattedAmount}) via ${paymentMethodName} berhasil dibuat dengan kode invoice ${invoiceCode}. Lacak status pesanan kapan saja di ${safeOrigin}.`,
      html: buildBrandedHtmlEmail(
        `Pesanan ${invoiceCode} Berhasil Dibuat`,
        'KONFIRMASI PESANAN OTOMATIS',
        [
          ['Kode Invoice', invoiceCode],
          ['Nama Pembeli', customerName],
          ['Layanan / Produk', productName],
          ['Metode Pembayaran', paymentMethodName],
          ['Total Tagihan', formattedAmount],
          ['Status Saat Ini', 'Menunggu Pembayaran'],
        ],
        'Gunakan kode invoice di atas pada menu Cek Pesanan di AVE STORE untuk memantau progres secara otomatis.',
      ),
    });

    const adminEmailResult = await dispatchAutomatedEmail({
      eventType: 'order_created',
      recipient: getAdminNotifyRecipient(),
      subject: `[Admin AVE STORE] Pesanan Baru ${invoiceCode} — ${formattedAmount}`,
      text: `Pesanan baru masuk dari ${customerName} (${customerEmail}) untuk ${productName} senilai ${formattedAmount} melalui ${paymentMethodName}. Kode Invoice: ${invoiceCode}. Selesaikan 1-klik setelah transaksi WA beres: ${adminQuickCompleteUrl}`,
      html: buildBrandedHtmlEmail(
        `Pesanan Baru Masuk: ${invoiceCode}`,
        'ALERT DASHBOARD ADMIN',
        [
          ['Kode Invoice', invoiceCode],
          ['Pelanggan', customerName],
          ['Email Pelanggan', customerEmail],
          ['Produk', productName],
          ['Pembayaran', paymentMethodName],
          ['Nominal', formattedAmount],
          ['Link Selesai Cepat (WA)', adminQuickCompleteUrl],
        ],
        'Buka Dashboard Admin AVE STORE atau klik link Selesai Cepat di atas setelah transaksi di WhatsApp selesai.',
      ),
    });

    recordServerActivity({
      channel: 'order',
      action: `Pesanan baru ${invoiceCode}`,
      detail: `${productName} via ${paymentMethodName} (${formattedAmount}) — email otomatis terkirim (${customerEmailResult.deliveryMode})`,
      actor: 'customer',
    });

    res.json({
      ok: true,
      deliveryMode: customerEmailResult.deliveryMode,
      dispatched: [customerEmailResult, adminEmailResult],
    });
  });

  // Optional WhatsApp Bot Webhook: accepts commands like "SELESAI AVE-8K4M2P9Q catatan"
  app.post('/api/webhook/whatsapp-sync', (req, res) => {
    const ip = req.ip || 'unknown';
    if (isRateLimited(`wa:${ip}`, 30, 5 * 60 * 1000)) {
      res.status(429).json({ error: 'Terlalu banyak permintaan webhook. Coba lagi beberapa saat.' });
      return;
    }

    const secretCheck = verifyWebhookSecret(req);
    if (!secretCheck.configured) {
      res.status(503).json({
        error: 'WHATSAPP_WEBHOOK_SECRET belum diatur di Secrets server. Gunakan link Selesai Cepat (?wa_done=) atau atur secret terlebih dahulu.',
      });
      return;
    }
    if (!secretCheck.ok) {
      res.status(401).json({ error: 'Header x-webhook-secret tidak valid.' });
      return;
    }

    const body = req.body ?? {};
    const rawMessage = String(body.message ?? body.text ?? body.pesan ?? '').trim();
    const sender = cleanHeaderText(String(body.sender ?? body.from ?? body.phone ?? 'WhatsApp Bot'), 48);
    const parsed = parseWaBotCommand(rawMessage);

    if (!parsed) {
      res.status(400).json({
        error: 'Format perintah tidak valid. Contoh: SELESAI AVE-8K4M2P9Q Akun sudah dikirim via WA',
      });
      return;
    }

    const existingIdx = pendingWaCommands.findIndex((c) => c.invoiceCode === parsed.invoiceCode);
    if (existingIdx >= 0) {
      pendingWaCommands.splice(existingIdx, 1);
    }

    const cmd: PendingWhatsAppSyncCommand = {
      id: `wa_${crypto.randomBytes(6).toString('hex')}`,
      invoiceCode: parsed.invoiceCode,
      targetStatus: parsed.targetStatus,
      note: parsed.note || `Disinkronkan dari WhatsApp (${sender})`,
      sender,
      rawMessage: cleanHeaderText(rawMessage, 240),
      receivedAtIso: new Date().toISOString(),
    };
    pendingWaCommands.unshift(cmd);
    if (pendingWaCommands.length > MAX_WA_COMMANDS) {
      pendingWaCommands.pop();
    }

    recordServerActivity({
      channel: 'order',
      action: `Webhook WA ${cmd.invoiceCode} -> ${cmd.targetStatus}`,
      detail: `Perintah dari ${sender}: ${cmd.note}`,
      actor: 'system',
    });

    res.json({
      ok: true,
      queued: cmd,
      note: 'Perintah masuk antrean sinkronisasi Admin AVE STORE.',
    });
  });

  // Public automated email trigger for new customer feedback
  app.post('/api/notify/feedback', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (isRateLimited(ip)) {
      res.status(429).json({ error: 'Terlalu banyak permintaan. Coba beberapa menit lagi.' });
      return;
    }

    const body = req.body ?? {};
    const customerName = cleanHeaderText(String(body.customerName || ''), 60);
    const customerEmail = cleanHeaderText(String(body.customerEmail || ''), 120);
    const category = cleanHeaderText(String(body.category || ''), 32);
    const message = String(body.message || '').trim().slice(0, 1000);

    if (customerName.length < 2 || !EMAIL_REGEX.test(customerEmail) || message.length < 10) {
      res.status(400).json({ error: 'Data feedback tidak valid.' });
      return;
    }

    const customerAck = await dispatchAutomatedEmail({
      eventType: 'feedback_new',
      recipient: customerEmail,
      subject: '[AVE STORE] Terima Kasih Atas Feedback Anda',
      text: `Halo ${customerName}, feedback Anda pada kategori ${category} telah diterima oleh tim AVE STORE.`,
      html: buildBrandedHtmlEmail(
        'Feedback Anda Sudah Kami Terima',
        'KONFIRMASI FEEDBACK',
        [
          ['Pengirim', customerName],
          ['Kategori', category],
          ['Ringkasan Pesan', message.slice(0, 180)],
        ],
        'Tim AVE STORE meninjau setiap masukan untuk meningkatkan kecepatan layanan dan stabilitas metode pembayaran kami.',
      ),
    });

    const adminAlert = await dispatchAutomatedEmail({
      eventType: 'feedback_new',
      recipient: getAdminNotifyRecipient(),
      subject: `[Admin AVE STORE] Feedback Baru (${category}) dari ${customerName}`,
      text: `Feedback baru dari ${customerName} (${customerEmail}) [${category}]: ${message}`,
      html: buildBrandedHtmlEmail(
        `Feedback Baru: ${category}`,
        'NOTIFIKASI FEEDBACK ADMIN',
        [
          ['Pengirim', customerName],
          ['Email', customerEmail],
          ['Kategori', category],
          ['Isi Feedback', message.slice(0, 260)],
        ],
        'Kelola dan balas feedback ini langsung melalui tab Testimoni & Feedback di Dashboard Admin.',
      ),
    });

    recordServerActivity({
      channel: 'feedback',
      action: `Feedback masuk (${category})`,
      detail: `Dikirim oleh ${customerName} — notifikasi email otomatis tercatat`,
      actor: 'customer',
    });

    res.json({
      ok: true,
      deliveryMode: customerAck.deliveryMode,
      dispatched: [customerAck, adminAlert],
    });
  });

  // Public automated email trigger for new testimonial moderation alert
  app.post('/api/notify/testimonial', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (isRateLimited(ip)) {
      res.status(429).json({ error: 'Terlalu banyak permintaan. Coba beberapa menit lagi.' });
      return;
    }

    const body = req.body ?? {};
    const customerName = cleanHeaderText(String(body.customerName || ''), 60);
    const productName = cleanHeaderText(String(body.productName || ''), 100);
    const rating = Number(body.rating);
    const message = String(body.message || '').trim().slice(0, 600);

    if (customerName.length < 2 || productName.length < 2 || !Number.isInteger(rating) || rating < 1 || rating > 5 || message.length < 10) {
      res.status(400).json({ error: 'Data testimoni tidak valid.' });
      return;
    }

    const adminAlert = await dispatchAutomatedEmail({
      eventType: 'testimonial_new',
      recipient: getAdminNotifyRecipient(),
      subject: `[Admin AVE STORE] Testimoni Baru (${rating}/5) dari ${customerName}`,
      text: `${customerName} mengirim testimoni bintang ${rating} untuk ${productName}: "${message}"`,
      html: buildBrandedHtmlEmail(
        'Testimoni Baru Menunggu Moderasi',
        'MODERASI TESTIMONI',
        [
          ['Pelanggan', customerName],
          ['Produk', productName],
          ['Rating', `${rating} / 5 Bintang`],
          ['Ulasan', message.slice(0, 240)],
        ],
        'Setujui testimoni di Dashboard Admin AVE STORE agar tampil secara otomatis di halaman utama.',
      ),
    });

    recordServerActivity({
      channel: 'testimonial',
      action: `Testimoni baru (${rating}/5)`,
      detail: `${customerName} mengulas ${productName} — menunggu moderasi admin`,
      actor: 'customer',
    });

    res.json({
      ok: true,
      deliveryMode: adminAlert.deliveryMode,
      dispatched: [adminAlert],
    });
  });

  // Protected Admin Endpoint: Live full-site pathway monitor feed
  app.get('/api/admin/activity', async (req, res) => {
    const authCheck = await verifyAdminBearerToken(req);
    if (!authCheck.ok) {
      res.status(403).json({ error: authCheck.reason || 'Unauthorized' });
      return;
    }
    const countsByChannel: Record<ActivityChannel, number> = {
      order: 0,
      payment: 0,
      tracker: 0,
      testimonial: 0,
      feedback: 0,
      catalog: 0,
      vault: 0,
      email: 0,
    };
    for (const item of serverActivityHistory) {
      countsByChannel[item.channel] += 1;
    }
    res.json({
      ok: true,
      totalEvents: serverActivityHistory.length,
      countsByChannel,
      events: serverActivityHistory,
    });
  });

  // Protected Admin Endpoint: Email logs & SMTP readiness status
  app.get('/api/admin/email-logs', async (req, res) => {
    const authCheck = await verifyAdminBearerToken(req);
    if (!authCheck.ok) {
      res.status(403).json({ error: authCheck.reason || 'Unauthorized' });
      return;
    }
    res.json({
      ok: true,
      smtpConfigured: isSmtpConfigured(),
      adminNotifyEmail: getAdminNotifyRecipient(),
      logs: emailLogHistory,
    });
  });

  // Protected Admin Endpoint: Queued WhatsApp bot sync commands
  app.get('/api/admin/wa-sync-queue', async (req, res) => {
    const authCheck = await verifyAdminBearerToken(req);
    if (!authCheck.ok) {
      res.status(403).json({ error: authCheck.reason || 'Unauthorized' });
      return;
    }
    res.json({
      ok: true,
      webhookConfigured: isWhatsAppWebhookConfigured(),
      commands: pendingWaCommands,
    });
  });

  // Protected Admin Endpoint: Acknowledge / dismiss applied WhatsApp sync command
  app.post('/api/admin/wa-sync-ack', async (req, res) => {
    const authCheck = await verifyAdminBearerToken(req);
    if (!authCheck.ok) {
      res.status(403).json({ error: authCheck.reason || 'Unauthorized' });
      return;
    }
    const commandId = cleanHeaderText(String(req.body?.commandId || ''), 48);
    const idx = pendingWaCommands.findIndex((c) => c.id === commandId);
    if (idx >= 0) {
      pendingWaCommands.splice(idx, 1);
    }
    res.json({ ok: true, remaining: pendingWaCommands.length });
  });

  // Protected Admin Endpoint: Send automated status update or test email
  app.post('/api/admin/notify-status', async (req, res) => {
    const authCheck = await verifyAdminBearerToken(req);
    if (!authCheck.ok) {
      res.status(403).json({ error: authCheck.reason || 'Unauthorized' });
      return;
    }

    const body = req.body ?? {};
    const mode = String(body.mode || 'order_status');

    if (mode === 'test_email') {
      const targetEmail = cleanHeaderText(String(body.recipient || getAdminNotifyRecipient()), 120);
      const entry = await dispatchAutomatedEmail({
        eventType: 'test_email',
        recipient: targetEmail,
        subject: '[AVE STORE] Uji Coba Notifikasi Email Otomatis Berhasil',
        text: 'Konfigurasi notifikasi email otomatis AVE STORE (avestore.lol) berfungsi dengan baik.',
        html: buildBrandedHtmlEmail(
          'Uji Coba Notifikasi Email Berhasil',
          'TEST SISTEM EMAIL',
          [
            ['Domain', 'avestore.lol / avestore.com'],
            ['Mode Pengiriman', isSmtpConfigured() ? 'SMTP Langsung' : 'Sandbox Preview'],
            ['Admin Penerima', targetEmail],
          ],
          isSmtpConfigured()
            ? 'SMTP aktif dan siap mengirim email otomatis untuk setiap pesanan dan pembaruan status.'
            : 'Saat ini berjalan pada mode Sandbox Preview. Tambahkan SMTP_HOST, SMTP_USER, dan SMTP_PASS di Settings -> Secrets untuk pengiriman email live.',
        ),
      });
      recordServerActivity({
        channel: 'email',
        action: 'Uji coba notifikasi email',
        detail: `Mode ${entry.deliveryMode} — status ${entry.status}`,
        actor: 'admin',
      });
      res.json({ ok: true, entry });
      return;
    }

    const invoiceCode = cleanHeaderText(String(body.invoiceCode || ''), 32);
    const customerName = cleanHeaderText(String(body.customerName || ''), 60);
    const customerEmail = cleanHeaderText(String(body.customerEmail || ''), 120);
    const productName = cleanHeaderText(String(body.productName || ''), 100);
    const statusLabel = cleanHeaderText(String(body.statusLabel || ''), 60);
    const adminNote = cleanHeaderText(String(body.adminNote || ''), 240);

    if (!INVOICE_REGEX.test(invoiceCode) || !EMAIL_REGEX.test(customerEmail) || !statusLabel) {
      res.status(400).json({ error: 'Parameter notifikasi status pesanan tidak valid.' });
      return;
    }

    const entry = await dispatchAutomatedEmail({
      eventType: 'order_status',
      recipient: customerEmail,
      subject: `[AVE STORE] Update Pesanan ${invoiceCode}: ${statusLabel}`,
      text: `Halo ${customerName}, status pesanan ${invoiceCode} (${productName}) kini: ${statusLabel}. ${adminNote ? `Catatan Admin: ${adminNote}` : ''}`,
      html: buildBrandedHtmlEmail(
        `Update Status Pesanan ${invoiceCode}`,
        statusLabel.toUpperCase(),
        [
          ['Kode Invoice', invoiceCode],
          ['Pelanggan', customerName || 'Pelanggan AVE STORE'],
          ['Produk', productName || '-'],
          ['Status Terbaru', statusLabel],
          ['Catatan Admin', adminNote || 'Tidak ada catatan tambahan'],
        ],
        'Anda juga dapat memeriksa riwayat pembaruan secara real-time di avestore.lol melalui menu Cek Pesanan.',
      ),
    });

    recordServerActivity({
      channel: 'order',
      action: `Update status ${invoiceCode}`,
      detail: `Admin mengubah status menjadi "${statusLabel}" dan mengirim notifikasi email`,
      actor: 'admin',
    });

    res.json({ ok: true, entry });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AVE STORE server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
