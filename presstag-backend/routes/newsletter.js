// routes/newsletter.js — /api/newsletter
// Public: signup and unsubscribe from the website.
// Admin: subscriber list, CSV export, email settings, sending an article
// to every subscriber, and the history of what was sent.

const express = require('express');
const crypto = require('crypto');
const { ObjectId } = require('mongodb');
const { Resend } = require('resend');
const { getDB } = require('../config/db');
const authMiddleware = require('../middleware/auth');
const { requireRole } = require('../middleware/requireRole');
const { rateLimit } = require('../utils/rateLimit');
const { getIntegration, saveIntegration, maskSecret, mergeFields } = require('../utils/integrations');
const { loadArticle, loadSite } = require('../utils/articleShare');
const resendSync = require('../utils/resendSync');
const { trimPng } = require('../utils/pngTrim');

const router = express.Router();

const SUBSCRIBERS = 'newsletterSubscribers';
const CAMPAIGNS = 'newsletterCampaigns';
const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[a-z]{2,}$/i;
const BATCH_SIZE = 100; // Resend's batch limit
const BATCH_PAUSE_MS = 600; // stays under Resend's default 2 requests a second

const canSend = requireRole(['admin', 'editor']);
const adminOnly = requireRole(['admin']);

const dbOf = (req, res) => {
  const db = getDB(req.tenantId);
  if (!db) res.status(503).json({ error: 'Database unavailable' });
  return db;
};

const escapeHtml = (s) =>
  String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const normalizeEmail = (raw) => String(raw || '').trim().toLowerCase().slice(0, 254);

let indexesReady = new Set();
const ensureIndexes = async (db, tenantId) => {
  if (indexesReady.has(tenantId)) return;
  try {
    await db.collection(SUBSCRIBERS).createIndex({ email: 1 }, { unique: true });
    await db.collection(SUBSCRIBERS).createIndex({ token: 1 });
    await db.collection(SUBSCRIBERS).createIndex({ status: 1, createdAt: -1 });
    indexesReady.add(tenantId);
  } catch (err) {
    console.warn('[Newsletter] index setup:', err.message);
  }
};

/* ---------- email settings ---------- */

const EMAIL_FIELDS = [
  'apiKey', 'fromEmail', 'fromName', 'replyTo',
  'welcomeEnabled', 'welcomeSubject', 'welcomeMessage',
  'popupEnabled', 'popupTitle', 'popupText',
  'emailLogoUrl',
];
const DEFAULT_WELCOME_MESSAGE = "You're on the list. We'll send our best stories straight to your inbox, so you never miss what matters.";
const DEFAULT_POPUP_TITLE = 'Get our top stories by email';
const DEFAULT_POPUP_TEXT = 'Join our free newsletter. No spam, unsubscribe any time.';
// Each site sends from its own address (fromEmail, e.g. newsletter@sportzpoint.com)
// once that domain is verified in Resend. Until then, or with no address set,
// it sends from the platform's verified domain with the site's name as sender.
const PLATFORM_FROM_EMAIL = () => String(process.env.NEWSLETTER_FROM_EMAIL || 'newsletter@getpresstag.com').trim();

// Resend's verified domains, asked at most every 5 minutes per API key.
const domainCache = new Map();
const verifiedDomains = async (apiKey) => {
  if (!apiKey) return null;
  const hit = domainCache.get(apiKey);
  if (hit && hit.expires > Date.now()) return hit.value;
  let value = null;
  try {
    const { data, error } = await new Resend(apiKey).domains.list();
    if (!error) {
      const list = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
      value = list.map((d) => ({ name: String(d.name || '').toLowerCase(), status: String(d.status || '') }));
    }
  } catch { value = null; }
  domainCache.set(apiKey, { value, expires: Date.now() + 5 * 60 * 1000 });
  return value;
};

// 'verified' | 'not_verified' | 'unknown' (Resend could not be asked).
const domainStatus = (domains, email) => {
  if (!domains) return 'unknown';
  const host = String(email || '').split('@')[1]?.toLowerCase() || '';
  const match = domains.find((d) => d.name === host);
  return match?.status === 'verified' ? 'verified' : 'not_verified';
};

const emailSettings = async (db) => {
  const saved = await getIntegration(db, 'email');
  const apiKey = saved.apiKey || String(process.env.RESEND_API_KEY || '').trim();
  const siteFrom = saved.fromEmail || '';
  const siteFromStatus = siteFrom ? domainStatus(await verifiedDomains(apiKey), siteFrom) : '';
  // Only fall back when Resend says the domain isn't verified; if Resend
  // can't be asked, trust the admin's address.
  const useSite = siteFrom && siteFromStatus !== 'not_verified';
  const fromEmail = useSite ? siteFrom : PLATFORM_FROM_EMAIL();
  return {
    apiKey,
    fromEmail,
    siteFromEmail: siteFrom,
    siteFromStatus,
    fromEmailSource: useSite ? 'site' : 'platform',
    platformFromEmail: PLATFORM_FROM_EMAIL(),
    fromName: saved.fromName || '',
    replyTo: saved.replyTo || '',
    apiKeySource: saved.apiKey ? 'admin' : apiKey ? 'server' : '',
    emailLogoUrl: saved.emailLogoUrl || '',
    // On unless an admin turned them off.
    welcomeEnabled: saved.welcomeEnabled !== false,
    welcomeSubject: saved.welcomeSubject || '',
    welcomeMessage: saved.welcomeMessage || '',
    popupEnabled: saved.popupEnabled !== false,
    popupTitle: saved.popupTitle || '',
    popupText: saved.popupText || '',
    sync: resendSync.syncConfig(saved, apiKey),
    saved,
  };
};

const fromHeader = (s, siteName) => {
  const name = (s.fromName || siteName || '').replace(/["<>]/g, '').trim();
  return name ? `${name} <${s.fromEmail}>` : s.fromEmail;
};

/* ---------- the email ---------- */

// This backend's public address, for the logo in emails and for Resend's
// webhook. PUBLIC_API_URL wins; otherwise the address the request came in on
// (RAILWAY_PUBLIC_DOMAIN can name an old domain that no longer answers).
const publicApiBase = (req) => {
  const env = String(process.env.PUBLIC_API_URL || '').trim().replace(/\/+$/, '');
  if (env) return env;
  // Host only: x-forwarded-host can carry the admin's own address, because
  // the admin proxy passes the browser's headers along.
  const host = String(req?.get?.('host') || '').trim();
  if (host) {
    const local = /^(localhost|127\.0\.0\.1)(:|$)/.test(host);
    return `${local ? req.protocol : 'https'}://${host}`;
  }
  return process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : '';
};

// The logo from Customization > Branding, as a file email clients can show.
// Branding keeps it as a data: URL, which Gmail and Outlook block, so this
// backend serves it (with its empty border trimmed).
const logoCache = new Map();
const siteLogoFile = (tenantId, raw) => {
  const m = String(raw || '').match(/^data:(image\/(?:png|jpeg|jpg));base64,([A-Za-z0-9+/=\s]+)$/);
  if (!m) return null;
  const key = crypto.createHash('sha1').update(m[2]).digest('hex').slice(0, 12);
  const hit = logoCache.get(tenantId);
  if (hit && hit.key === key) return hit;
  const type = m[1] === 'image/jpg' ? 'image/jpeg' : m[1];
  let buffer = Buffer.from(m[2], 'base64');
  if (type === 'image/png') buffer = trimPng(buffer);
  const png = type === 'image/png' && buffer.length > 24;
  const value = { key, buffer, type, width: png ? buffer.readUInt32BE(16) : 0, height: png ? buffer.readUInt32BE(20) : 0 };
  logoCache.set(tenantId, value);
  return value;
};

const LOGO_HEIGHT = 36;
const LOGO_MAX_WIDTH = 260;
// { url, width, height } for the email header, or null (then the name shows).
const emailLogo = ({ settings, site, tenantId, apiBase }) => {
  if (/^https:\/\//i.test(settings?.emailLogoUrl || '')) return { url: settings.emailLogoUrl, width: 0, height: LOGO_HEIGHT };
  const file = siteLogoFile(tenantId, site?.logo);
  if (file && apiBase) {
    let height = LOGO_HEIGHT;
    let width = file.width && file.height ? Math.round((file.width / file.height) * height) : 0;
    if (width > LOGO_MAX_WIDTH) {
      height = Math.round((LOGO_MAX_WIDTH / width) * height);
      width = LOGO_MAX_WIDTH;
    }
    return { url: `${apiBase}/api/newsletter/email-logo?tenantId=${encodeURIComponent(tenantId)}&v=${file.key}`, width, height };
  }
  const url = String(site?.logo || '');
  if (/^https:\/\/\S+\.(png|jpe?g|gif)(\?\S*)?$/i.test(url)) return { url, width: 0, height: LOGO_HEIGHT };
  return null;
};

// The band at the top in the site's colour: its logo, or its name.
const headerRow = (site, color) => {
  const name = escapeHtml(site.siteName);
  const home = escapeHtml(site.siteOrigin || '#');
  const logo = site.emailLogo;
  const inner = logo
    ? `<a href="${home}" style="text-decoration:none"><img src="${escapeHtml(logo.url)}" alt="${name}"${logo.width ? ` width="${logo.width}"` : ''} height="${logo.height}" style="display:block;height:${logo.height}px;width:${logo.width ? `${logo.width}px` : 'auto'};max-width:${LOGO_MAX_WIDTH}px;border:0;outline:none;color:#ffffff;font-size:20px;font-weight:bold"></a>`
    : `<a href="${home}" style="color:#ffffff;text-decoration:none">${name}</a>`;
  return `<tr><td style="background:${color};padding:18px 20px;font-size:20px;font-weight:bold;color:#ffffff">${inner}</td></tr>`;
};

const unsubscribeUrl = (article, token, tenantId) => {
  const base = article.siteOrigin || '';
  return `${base}/newsletter/unsubscribe?token=${encodeURIComponent(token)}${tenantId ? `&site=${encodeURIComponent(tenantId)}` : ''}`;
};

const buildEmailHtml = ({ article, intro, unsubscribeLink }) => {
  const color = /^#[0-9a-f]{3,8}$/i.test(article.primaryColor) ? article.primaryColor : '#111111';
  const img = article.image
    ? `<tr><td style="padding:0 0 20px"><a href="${escapeHtml(article.url)}"><img src="${escapeHtml(article.image)}" alt="" width="560" style="display:block;width:100%;max-width:560px;height:auto;border-radius:6px;border:0"></a></td></tr>`
    : '';
  const introBlock = intro
    ? `<tr><td style="padding:0 0 18px;font-size:15px;line-height:1.6;color:#333">${escapeHtml(intro).replace(/\n/g, '<br>')}</td></tr>`
    : '';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(article.title)}</title></head>
<body style="margin:0;padding:0;background:#f4f4f4;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f4"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:8px;overflow:hidden">
${headerRow(article, color)}
<tr><td style="padding:24px 20px 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${introBlock}
${img}
<tr><td style="padding:0 0 12px;font-size:22px;line-height:1.3;font-weight:bold;color:#111"><a href="${escapeHtml(article.url)}" style="color:#111;text-decoration:none">${escapeHtml(article.title)}</a></td></tr>
<tr><td style="padding:0 0 20px;font-size:15px;line-height:1.6;color:#444">${escapeHtml(article.summary)}</td></tr>
<tr><td style="padding:0 0 24px"><a href="${escapeHtml(article.url)}" style="display:inline-block;background:${color};color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 22px;border-radius:6px">Read the full story</a></td></tr>
</table></td></tr>
<tr><td style="padding:16px 20px;border-top:1px solid #eee;font-size:12px;line-height:1.5;color:#888">You are receiving this because you subscribed to the ${escapeHtml(article.siteName)} newsletter.<br><a href="${escapeHtml(unsubscribeLink)}" style="color:#888">Unsubscribe</a></td></tr>
</table></td></tr></table></body></html>`;
};

const buildEmailText = ({ article, intro, unsubscribeLink }) =>
  [intro, article.title, article.summary, `Read the full story: ${article.url}`, '', `Unsubscribe: ${unsubscribeLink}`]
    .filter((x) => x != null && x !== '')
    .join('\n\n');

const messageFor = ({ settings, article, subject, intro, to, token, tenantId }) => {
  const link = unsubscribeUrl(article, token, tenantId);
  const msg = {
    from: fromHeader(settings, article.siteName),
    to: [to],
    subject,
    html: buildEmailHtml({ article, intro, unsubscribeLink: link }),
    text: buildEmailText({ article, intro, unsubscribeLink: link }),
    headers: { 'List-Unsubscribe': `<${link}>` },
  };
  if (settings.replyTo) msg.replyTo = settings.replyTo;
  return msg;
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- thank-you email ---------- */

const buildWelcomeHtml = ({ site, message, unsubscribeLink }) => {
  const color = /^#[0-9a-f]{3,8}$/i.test(site.primaryColor) ? site.primaryColor : '#111111';
  const visit = site.siteOrigin
    ? `<tr><td style="padding:0 0 24px"><a href="${escapeHtml(site.siteOrigin)}" style="display:inline-block;background:${color};color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 22px;border-radius:6px">Read the latest stories</a></td></tr>`
    : '';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(site.siteName)}</title></head>
<body style="margin:0;padding:0;background:#f4f4f4;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f4"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:8px;overflow:hidden">
${headerRow(site, color)}
<tr><td style="padding:28px 20px 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td style="padding:0 0 14px;font-size:22px;line-height:1.3;font-weight:bold;color:#111">Thanks for subscribing!</td></tr>
<tr><td style="padding:0 0 22px;font-size:15px;line-height:1.6;color:#444">${escapeHtml(message).replace(/\n/g, '<br>')}</td></tr>
${visit}
</table></td></tr>
<tr><td style="padding:16px 20px;border-top:1px solid #eee;font-size:12px;line-height:1.5;color:#888">You are receiving this because this address was signed up for the ${escapeHtml(site.siteName)} newsletter. If that wasn't you, <a href="${escapeHtml(unsubscribeLink)}" style="color:#888">unsubscribe here</a>.</td></tr>
</table></td></tr></table></body></html>`;
};

// Sends the thank-you email to someone who just signed up. Never throws.
const sendWelcome = async ({ db, tenantId, settings, sub, apiBase }) => {
  try {
    if (!settings.welcomeEnabled || !settings.apiKey || !settings.fromEmail || !sub?.token) return;
    const site = await loadSite(tenantId);
    site.emailLogo = emailLogo({ settings, site, tenantId, apiBase });
    if (!site.siteOrigin) return; // no working unsubscribe link without the site's address
    const link = unsubscribeUrl(site, sub.token, tenantId);
    const message = settings.welcomeMessage || DEFAULT_WELCOME_MESSAGE;
    const msg = {
      from: fromHeader(settings, site.siteName),
      to: [sub.email],
      subject: settings.welcomeSubject || `Welcome to the ${site.siteName} newsletter`,
      html: buildWelcomeHtml({ site, message, unsubscribeLink: link }),
      text: ['Thanks for subscribing!', message, site.siteOrigin, '', `Unsubscribe: ${link}`].join('\n\n'),
      headers: { 'List-Unsubscribe': `<${link}>` },
    };
    if (settings.replyTo) msg.replyTo = settings.replyTo;
    const { error } = await new Resend(settings.apiKey).emails.send(msg);
    if (error) throw new Error(error.message || error.name);
    await db.collection(SUBSCRIBERS).updateOne({ _id: sub._id }, { $set: { welcomeSentAt: new Date() }, $unset: { welcomeError: '' } });
  } catch (err) {
    console.warn('[Newsletter] thank-you email:', err.message);
    await db.collection(SUBSCRIBERS).updateOne({ _id: sub._id }, { $set: { welcomeError: String(err.message).slice(0, 300) } }).catch(() => {});
  }
};

/* ---------- Resend sync ---------- */

// Tells Resend about one subscriber (by email) in the background, then picks
// up anything left over from earlier failures. Never throws.
const syncInBackground = (db, tenantId, settings, email) => {
  if (!settings?.sync) return;
  (async () => {
    const sub = await db.collection(SUBSCRIBERS).findOne({ email }, { projection: { email: 1, status: 1 } });
    if (sub) await resendSync.pushOne(db, settings.sync, sub);
    await resendSync.pushPending(db, tenantId, settings.sync, { limit: 50 });
  })().catch((err) => console.warn('[Newsletter] Resend sync:', err.message));
};

// For a subscriber about to be deleted: take them out of the segment first.
const syncRemoval = async (db, settings, sub) => {
  if (!settings?.sync || !sub) return;
  await resendSync.pushOne(db, settings.sync, { email: sub.email, status: 'unsubscribed' });
};

/* ---------- public ---------- */

router.post('/subscribe', rateLimit({ windowMs: 60 * 1000, max: 8 }), async (req, res) => {
  try {
    // Hidden field real people leave empty; bots fill it in.
    if (String(req.body?.website || '').trim()) return res.json({ ok: true });

    const email = normalizeEmail(req.body?.email);
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });

    const db = dbOf(req, res);
    if (!db) return;
    await ensureIndexes(db, req.tenantId);

    const now = new Date();
    const existing = await db.collection(SUBSCRIBERS).findOne({ email });
    if (existing?.status === 'subscribed') {
      return res.json({ ok: true, already: true });
    }
    const source = String(req.body?.source || '').slice(0, 120);
    const result = await db.collection(SUBSCRIBERS).findOneAndUpdate(
      { email },
      {
        $set: { status: 'subscribed', updatedAt: now, source: source || existing?.source || '' },
        $unset: { unsubscribedAt: '' },
        $setOnInsert: { email, token: crypto.randomBytes(24).toString('hex'), createdAt: now },
      },
      { upsert: true, returnDocument: 'after' }
    );
    res.json({ ok: true });

    // After the answer: thank-you email and Resend.
    const sub = result?.value !== undefined ? result.value : result;
    const settings = await emailSettings(db).catch(() => null);
    if (settings && sub) {
      sendWelcome({ db, tenantId: req.tenantId, settings, sub, apiBase: publicApiBase(req) });
      syncInBackground(db, req.tenantId, settings, email);
    }
  } catch (error) {
    if (res.headersSent) return console.warn('[Newsletter] after subscribe:', error.message);
    if (error?.code === 11000) return res.json({ ok: true });
    console.error('[Newsletter] subscribe:', error.message);
    res.status(500).json({ error: 'Could not subscribe right now. Please try again.' });
  }
});

router.post('/unsubscribe', rateLimit({ windowMs: 60 * 1000, max: 20 }), async (req, res) => {
  try {
    const token = String(req.body?.token || req.query?.token || '').trim();
    if (!/^[a-f0-9]{20,100}$/i.test(token)) return res.status(400).json({ error: 'This unsubscribe link is not valid.' });
    const db = dbOf(req, res);
    if (!db) return;
    const sub = await db.collection(SUBSCRIBERS).findOne({ token });
    if (!sub) return res.status(404).json({ error: 'This unsubscribe link is not valid.' });
    if (sub.status !== 'unsubscribed') {
      await db.collection(SUBSCRIBERS).updateOne(
        { _id: sub._id },
        { $set: { status: 'unsubscribed', unsubscribedAt: new Date(), updatedAt: new Date() } }
      );
      emailSettings(db).then((settings) => syncInBackground(db, req.tenantId, settings, sub.email)).catch(() => {});
    }
    res.json({ ok: true, email: sub.email.replace(/^(.).*(@.*)$/, '$1•••$2') });
  } catch (error) {
    res.status(500).json({ error: 'Could not unsubscribe right now. Please try again.' });
  }
});

/* ---------- admin: subscribers ---------- */

const subscriberFilter = (req) => {
  const filter = {};
  const status = String(req.query?.status || '').trim();
  if (status === 'subscribed' || status === 'unsubscribed') filter.status = status;
  const search = String(req.query?.search || '').trim().toLowerCase();
  if (search) filter.email = { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') };
  return filter;
};

router.get('/subscribers', authMiddleware, canSend, async (req, res) => {
  try {
    const db = dbOf(req, res);
    if (!db) return;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const filter = subscriberFilter(req);
    const col = db.collection(SUBSCRIBERS);
    const [items, total, subscribed, unsubscribed] = await Promise.all([
      col.find(filter).project({ token: 0 }).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).toArray(),
      col.countDocuments(filter),
      col.countDocuments({ status: 'subscribed' }),
      col.countDocuments({ status: 'unsubscribed' }),
    ]);
    res.json({ items, total, page, limit, counts: { subscribed, unsubscribed } });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/subscribers/export', authMiddleware, canSend, async (req, res) => {
  try {
    const db = dbOf(req, res);
    if (!db) return;
    const rows = await db.collection(SUBSCRIBERS).find(subscriberFilter(req)).project({ token: 0 }).sort({ createdAt: -1 }).toArray();
    const cell = (v) => {
      const s = v instanceof Date ? v.toISOString() : String(v ?? '');
      return /[",\n]/.test(s) || /^[=+\-@]/.test(s) ? `"${s.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"` : s;
    };
    const lines = ['email,status,source,subscribed_at,unsubscribed_at'];
    for (const r of rows) lines.push([r.email, r.status, r.source, r.createdAt, r.unsubscribedAt].map(cell).join(','));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="newsletter-subscribers-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(lines.join('\n'));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/subscribers', authMiddleware, canSend, async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Not a valid email address' });
    const db = dbOf(req, res);
    if (!db) return;
    await ensureIndexes(db, req.tenantId);
    const now = new Date();
    await db.collection(SUBSCRIBERS).updateOne(
      { email },
      {
        $set: { status: 'subscribed', updatedAt: now },
        $unset: { unsubscribedAt: '' },
        $setOnInsert: { email, token: crypto.randomBytes(24).toString('hex'), createdAt: now, source: 'admin' },
      },
      { upsert: true }
    );
    res.json({ ok: true });
    emailSettings(db).then((settings) => syncInBackground(db, req.tenantId, settings, email)).catch(() => {});
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.patch('/subscribers/:id', authMiddleware, canSend, async (req, res) => {
  try {
    const status = String(req.body?.status || '');
    if (status !== 'subscribed' && status !== 'unsubscribed') return res.status(400).json({ error: 'Bad status' });
    if (!ObjectId.isValid(req.params.id)) return res.status(400).json({ error: 'Bad id' });
    const db = dbOf(req, res);
    if (!db) return;
    const set = { status, updatedAt: new Date() };
    const update = status === 'unsubscribed' ? { $set: { ...set, unsubscribedAt: new Date() } } : { $set: set, $unset: { unsubscribedAt: '' } };
    const sub = await db.collection(SUBSCRIBERS).findOneAndUpdate({ _id: new ObjectId(req.params.id) }, update, { returnDocument: 'after' });
    res.json({ ok: true });
    const email = (sub?.value !== undefined ? sub.value : sub)?.email;
    if (email) emailSettings(db).then((settings) => syncInBackground(db, req.tenantId, settings, email)).catch(() => {});
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/subscribers/:id', authMiddleware, canSend, async (req, res) => {
  try {
    if (!ObjectId.isValid(req.params.id)) return res.status(400).json({ error: 'Bad id' });
    const db = dbOf(req, res);
    if (!db) return;
    const _id = new ObjectId(req.params.id);
    const sub = await db.collection(SUBSCRIBERS).findOne({ _id });
    await db.collection(SUBSCRIBERS).deleteOne({ _id });
    res.json({ ok: true });
    if (sub) emailSettings(db).then((settings) => syncRemoval(db, settings, sub)).catch(() => {});
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/* ---------- admin: settings ---------- */

const publicSettings = (s) => ({
  apiKey: maskSecret(s.apiKey),
  apiKeySource: s.apiKeySource,
  fromEmail: s.siteFromEmail,
  fromEmailStatus: s.siteFromStatus,
  sendingFrom: s.fromEmail,
  sendingFromSource: s.fromEmailSource,
  platformFromEmail: s.platformFromEmail,
  fromName: s.fromName,
  replyTo: s.replyTo,
  ready: Boolean(s.apiKey && s.fromEmail),
  welcomeEnabled: s.welcomeEnabled,
  welcomeSubject: s.welcomeSubject,
  welcomeMessage: s.welcomeMessage,
  defaultWelcomeMessage: DEFAULT_WELCOME_MESSAGE,
  emailLogoUrl: s.emailLogoUrl,
  popupEnabled: s.popupEnabled,
  popupTitle: s.popupTitle,
  popupText: s.popupText,
  defaultPopupTitle: DEFAULT_POPUP_TITLE,
  defaultPopupText: DEFAULT_POPUP_TEXT,
});

// What the admin sees about the Resend sync.
const syncStatus = async (db, tenantId, s) => {
  const saved = s.saved || {};
  const [pending, failing] = await Promise.all([
    db.collection(SUBSCRIBERS).countDocuments(resendSync.pendingFilter()),
    db.collection(SUBSCRIBERS).countDocuments({ ...resendSync.pendingFilter(), resendError: { $exists: true } }),
  ]);
  const lastFailure = failing
    ? await db.collection(SUBSCRIBERS).findOne(
        { ...resendSync.pendingFilter(), resendError: { $exists: true } },
        { sort: { resendTriedAt: -1 }, projection: { resendError: 1 } }
      )
    : null;
  return {
    connected: Boolean(s.sync),
    segmentId: s.sync?.segmentId || '',
    segmentName: s.sync ? saved.resendSegmentName || '' : '',
    webhook: Boolean(s.sync?.webhookSecret),
    connectedAt: s.sync ? saved.resendConnectedAt || null : null,
    lastError: saved.resendLastError || '',
    pending,
    failing,
    lastFailure: lastFailure?.resendError || '',
    running: resendSync.isSyncing(tenantId),
  };
};

const settingsResponse = async (db, tenantId, s, req) => {
  const site = await loadSite(tenantId).catch(() => ({}));
  const logo = emailLogo({ settings: s, site, tenantId, apiBase: publicApiBase(req) });
  return {
    ...publicSettings(s),
    emailLogoPreview: logo?.url || '',
    emailLogoFromBranding: Boolean(logo) && !s.emailLogoUrl,
    siteName: site.siteName || '',
    primaryColor: site.primaryColor || '',
    resendSync: await syncStatus(db, tenantId, s),
  };
};

// The webhook Resend calls must point at this backend's current address.
// If it moved (a new Railway domain), quietly point it at the new one.
const webhookUrlFor = (req) => `${publicApiBase(req)}/api/newsletter/resend-webhook?tenantId=${encodeURIComponent(req.tenantId)}`;
const repairing = new Set();
const repairWebhook = (db, req, s) => {
  const want = webhookUrlFor(req);
  if (!s.sync || !s.saved?.resendWebhookUrl || s.saved.resendWebhookUrl === want || repairing.has(req.tenantId)) return;
  if (/localhost|127\.0\.0\.1/.test(want) && !/localhost|127\.0\.0\.1/.test(s.saved.resendWebhookUrl)) return;
  repairing.add(req.tenantId);
  (async () => {
    const site = await loadSite(req.tenantId);
    const values = await resendSync.connect({ apiKey: s.apiKey, saved: s.saved, siteName: site.siteName, webhookUrl: want });
    await saveIntegration(db, 'email', values);
    console.log('[Newsletter] Resend webhook moved to', want);
  })()
    .catch((err) => console.warn('[Newsletter] webhook repair:', err.message))
    .finally(() => repairing.delete(req.tenantId));
};

router.get('/settings', authMiddleware, canSend, async (req, res) => {
  try {
    const db = dbOf(req, res);
    if (!db) return;
    const s = await emailSettings(db);
    repairWebhook(db, req, s);
    res.json(await settingsResponse(db, req.tenantId, s, req));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/settings', authMiddleware, adminOnly, async (req, res) => {
  try {
    const db = dbOf(req, res);
    if (!db) return;
    const current = await getIntegration(db, 'email');
    const next = mergeFields(current, req.body || {}, EMAIL_FIELDS, ['apiKey']);
    if (next.fromEmail && !EMAIL_RE.test(next.fromEmail)) return res.status(400).json({ error: '"From" must be an email address' });
    if (next.replyTo && !EMAIL_RE.test(next.replyTo)) return res.status(400).json({ error: '"Reply-to" must be an email address' });
    if (next.emailLogoUrl && !/^https:\/\/\S+$/i.test(next.emailLogoUrl)) return res.status(400).json({ error: 'The email logo must be an https:// address of a PNG or JPG image.' });
    for (const f of ['welcomeSubject', 'popupTitle']) if (next[f]) next[f] = next[f].slice(0, 150);
    for (const f of ['welcomeMessage', 'popupText']) if (next[f]) next[f] = next[f].slice(0, 1000);
    await saveIntegration(db, 'email', next);
    domainCache.clear();
    res.json(await settingsResponse(db, req.tenantId, await emailSettings(db), req));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/* ---------- public: pop-up settings ---------- */

router.get('/config', async (req, res) => {
  try {
    const db = dbOf(req, res);
    if (!db) return;
    const s = await emailSettings(db);
    res.set('Cache-Control', 'public, max-age=300');
    res.json({
      popupEnabled: s.popupEnabled,
      popupTitle: s.popupTitle || DEFAULT_POPUP_TITLE,
      popupText: s.popupText || DEFAULT_POPUP_TEXT,
    });
  } catch (error) {
    res.status(500).json({ error: 'Unavailable' });
  }
});

/* ---------- public: the logo used in emails ---------- */

router.get('/email-logo', async (req, res) => {
  try {
    const site = await loadSite(req.tenantId);
    const file = siteLogoFile(req.tenantId, site.logo);
    if (!file) return res.status(404).end();
    res.set('Content-Type', file.type);
    res.set('Cache-Control', 'public, max-age=86400');
    res.send(file.buffer);
  } catch {
    res.status(404).end();
  }
});

/* ---------- Resend sync: connect, retry, webhook ---------- */

const explainResendError = (err) => {
  if (/restricted_api_key/i.test(err.name) || err.statusCode === 401 || err.statusCode === 403) {
    return 'This Resend API key can only send emails. In Resend, create a key with "Full access" and save it here (or in RESEND_API_KEY on the server), then connect again.';
  }
  return `Resend said: ${err.message}`;
};

// Creates the site's segment and webhook in Resend, then copies every
// subscriber across in the background.
router.post('/resend/connect', authMiddleware, adminOnly, async (req, res) => {
  const db = dbOf(req, res);
  if (!db) return;
  try {
    const s = await emailSettings(db);
    if (!s.apiKey) return res.status(400).json({ error: 'Add a Resend API key first.' });
    const site = await loadSite(req.tenantId);
    const webhookUrl = webhookUrlFor(req);
    const values = await resendSync.connect({ apiKey: s.apiKey, saved: s.saved, siteName: site.siteName, webhookUrl });
    // A new segment knows nobody yet: send everyone who's subscribed.
    if (values.resendSegmentId !== s.saved.resendSegmentId) {
      await db.collection(SUBSCRIBERS).updateMany({}, { $unset: { resendState: '', resendError: '' } });
    }
    await saveIntegration(db, 'email', values);
    const fresh = await emailSettings(db);
    if (fresh.sync) resendSync.pushPending(db, req.tenantId, fresh.sync).catch(() => {});
    res.json(await settingsResponse(db, req.tenantId, fresh, req));
  } catch (err) {
    const message = explainResendError(err);
    await saveIntegration(db, 'email', { resendLastError: message }).catch(() => {});
    res.status(502).json({ error: message });
  }
});

// Retries everything Resend hasn't heard yet.
router.post('/resend/sync', authMiddleware, canSend, async (req, res) => {
  try {
    const db = dbOf(req, res);
    if (!db) return;
    const s = await emailSettings(db);
    if (!s.sync) return res.status(400).json({ error: 'Connect to Resend first.' });
    await db.collection(SUBSCRIBERS).updateMany({ resendError: { $exists: true } }, { $unset: { resendError: '' } });
    resendSync.pushPending(db, req.tenantId, s.sync).catch(() => {});
    res.status(202).json(await settingsResponse(db, req.tenantId, s, req));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Resend tells us about contacts changed on its side, mostly readers who
// clicked "unsubscribe" in a Broadcast. Signed by Resend; anything else is
// refused.
router.post('/resend-webhook', async (req, res) => {
  try {
    const db = dbOf(req, res);
    if (!db) return;
    const s = await emailSettings(db);
    if (!s.sync?.webhookSecret) return res.status(404).json({ error: 'Not connected' });
    const event = resendSync.verifyWebhook({ apiKey: s.apiKey, secret: s.sync.webhookSecret, rawBody: req.rawBody, headers: req.headers });
    if (!event) return res.status(401).json({ error: 'Bad signature' });

    const data = event.data || {};
    const email = normalizeEmail(data.email);
    const inOurList = Array.isArray(data.segment_ids) && data.segment_ids.includes(s.sync.segmentId);
    if (!EMAIL_RE.test(email)) return res.json({ ok: true, ignored: 'no email' });
    const col = db.collection(SUBSCRIBERS);
    const local = await col.findOne({ email });
    const now = new Date();

    if (event.type === 'contact.deleted' || (event.type === 'contact.updated' && data.unsubscribed && (inOurList || local))) {
      // Unsubscribed (or deleted) in Resend: stop emailing them from here too.
      if (local && local.status === 'subscribed' && (inOurList || event.type === 'contact.deleted' || local.resendState === 'subscribed')) {
        await col.updateOne(
          { _id: local._id },
          { $set: { status: 'unsubscribed', unsubscribedAt: now, updatedAt: now, resendState: 'unsubscribed', unsubscribedVia: 'resend' } }
        );
        return res.json({ ok: true, action: 'unsubscribed' });
      }
      return res.json({ ok: true, action: 'none' });
    }

    if ((event.type === 'contact.created' || event.type === 'contact.updated') && inOurList && !data.unsubscribed) {
      // Added to this site's list in Resend (by hand or by import): add here too.
      if (!local) {
        await col.updateOne(
          { email },
          {
            $setOnInsert: { email, token: crypto.randomBytes(24).toString('hex'), createdAt: now, source: 'resend' },
            $set: { status: 'subscribed', updatedAt: now, resendState: 'subscribed' },
          },
          { upsert: true }
        );
        return res.json({ ok: true, action: 'added' });
      }
      if (local.status !== 'subscribed' && local.resendState !== 'subscribed') {
        await col.updateOne(
          { _id: local._id },
          { $set: { status: 'subscribed', updatedAt: now, resendState: 'subscribed' }, $unset: { unsubscribedAt: '' } }
        );
        return res.json({ ok: true, action: 'resubscribed' });
      }
    }
    res.json({ ok: true, action: 'none' });
  } catch (error) {
    if (error?.code === 11000) return res.json({ ok: true });
    console.error('[Newsletter] Resend webhook:', error.message);
    res.status(500).json({ error: 'Webhook failed' });
  }
});

/* ---------- admin: sending ---------- */

const runCampaign = async ({ db, tenantId, campaignId, settings, article, subject, intro }) => {
  const resend = new Resend(settings.apiKey);
  const col = db.collection(CAMPAIGNS);
  let sent = 0;
  let failed = 0;
  let lastError = '';
  try {
    const cursor = db.collection(SUBSCRIBERS).find({ status: 'subscribed' }).project({ email: 1, token: 1 }).sort({ _id: 1 });
    let batch = [];
    const flush = async () => {
      if (!batch.length) return;
      const messages = batch.map((s) => messageFor({ settings, article, subject, intro, to: s.email, token: s.token, tenantId }));
      try {
        const { error } = await resend.batch.send(messages);
        if (error) throw new Error(error.message || String(error));
        sent += batch.length;
      } catch (err) {
        failed += batch.length;
        lastError = String(err?.message || err).slice(0, 300);
      }
      batch = [];
      await col.updateOne({ _id: campaignId }, { $set: { sent, failed, lastError, updatedAt: new Date() } });
      await sleep(BATCH_PAUSE_MS);
    };
    for await (const sub of cursor) {
      batch.push(sub);
      if (batch.length >= BATCH_SIZE) await flush();
    }
    await flush();
    await col.updateOne(
      { _id: campaignId },
      { $set: { status: failed && !sent ? 'failed' : 'sent', sent, failed, lastError, finishedAt: new Date(), updatedAt: new Date() } }
    );
  } catch (err) {
    await col.updateOne(
      { _id: campaignId },
      { $set: { status: 'failed', sent, failed, lastError: String(err?.message || err).slice(0, 300), finishedAt: new Date() } }
    ).catch(() => {});
  }
};

router.post('/send', authMiddleware, canSend, async (req, res) => {
  try {
    const db = dbOf(req, res);
    if (!db) return;
    const settings = await emailSettings(db);
    if (!settings.apiKey || !settings.fromEmail) {
      return res.status(400).json({ error: 'Email sending is not set up yet. Add the Resend API key and the "From" address in Newsletter settings.' });
    }

    const article = await loadArticle(db, req.tenantId, req.body?.postId);
    if (!article) return res.status(404).json({ error: 'Post not found' });
    if (!article.published) return res.status(400).json({ error: 'Only published posts can be sent.' });
    if (!article.siteOrigin) return res.status(400).json({ error: 'Set the site URL in Customization > Branding first, so links in the email work.' });
    article.emailLogo = emailLogo({ settings, site: await loadSite(req.tenantId), tenantId: req.tenantId, apiBase: publicApiBase(req) });

    const subject = String(req.body?.subject || article.title).trim().slice(0, 200) || article.title;
    const intro = String(req.body?.intro || '').trim().slice(0, 2000);

    // A test goes to one address and is not recorded.
    const testEmail = normalizeEmail(req.body?.testEmail);
    if (req.body?.testEmail !== undefined) {
      if (!EMAIL_RE.test(testEmail)) return res.status(400).json({ error: 'Not a valid test address' });
      const resend = new Resend(settings.apiKey);
      const { data, error } = await resend.emails.send(
        messageFor({ settings, article, subject: `[Test] ${subject}`, intro, to: testEmail, token: 'test'.padEnd(24, '0'), tenantId: req.tenantId })
      );
      if (error) return res.status(502).json({ error: `Resend refused the email: ${error.message || error.name || 'unknown error'}` });
      return res.json({ ok: true, test: true, id: data?.id || null });
    }

    const recent = await db.collection(CAMPAIGNS).findOne({ postId: article.id, status: { $in: ['sending', 'sent'] } }, { sort: { createdAt: -1 } });
    if (recent && req.body?.force !== true) {
      return res.status(409).json({ error: 'This post was already sent to subscribers.', campaign: recent });
    }

    const recipients = await db.collection(SUBSCRIBERS).countDocuments({ status: 'subscribed' });
    if (!recipients) return res.status(400).json({ error: 'There are no subscribers yet.' });

    const campaign = {
      postId: article.id,
      postTitle: article.title,
      url: article.url,
      subject,
      intro,
      recipients,
      sent: 0,
      failed: 0,
      status: 'sending',
      sentBy: req.user?.name || '',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const { insertedId } = await db.collection(CAMPAIGNS).insertOne(campaign);
    // Sending continues after the answer; the admin follows it in the history.
    runCampaign({ db, tenantId: req.tenantId, campaignId: insertedId, settings, article, subject, intro });
    res.status(202).json({ ok: true, campaign: { ...campaign, _id: insertedId } });
  } catch (error) {
    console.error('[Newsletter] send:', error.message);
    res.status(500).json({ error: error.message });
  }
});

router.get('/campaigns', authMiddleware, canSend, async (req, res) => {
  try {
    const db = dbOf(req, res);
    if (!db) return;
    const filter = req.query.postId ? { postId: String(req.query.postId) } : {};
    const items = await db.collection(CAMPAIGNS).find(filter).sort({ createdAt: -1 }).limit(50).toArray();
    res.json({ items });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// For previewing the email outside a send.
router.buildEmailHtml = buildEmailHtml;

module.exports = router;
