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
const { loadArticle } = require('../utils/articleShare');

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

const EMAIL_FIELDS = ['apiKey', 'fromEmail', 'fromName', 'replyTo'];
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
  };
};

const fromHeader = (s, siteName) => {
  const name = (s.fromName || siteName || '').replace(/["<>]/g, '').trim();
  return name ? `${name} <${s.fromEmail}>` : s.fromEmail;
};

/* ---------- the email ---------- */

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
<tr><td style="background:${color};padding:16px 20px;font-size:18px;font-weight:bold;color:#ffffff">${escapeHtml(article.siteName)}</td></tr>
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
    await db.collection(SUBSCRIBERS).updateOne(
      { email },
      {
        $set: { status: 'subscribed', updatedAt: now, source: source || existing?.source || '' },
        $unset: { unsubscribedAt: '' },
        $setOnInsert: { email, token: crypto.randomBytes(24).toString('hex'), createdAt: now },
      },
      { upsert: true }
    );
    res.json({ ok: true });
  } catch (error) {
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
    await db.collection(SUBSCRIBERS).updateOne({ _id: new ObjectId(req.params.id) }, update);
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/subscribers/:id', authMiddleware, canSend, async (req, res) => {
  try {
    if (!ObjectId.isValid(req.params.id)) return res.status(400).json({ error: 'Bad id' });
    const db = dbOf(req, res);
    if (!db) return;
    await db.collection(SUBSCRIBERS).deleteOne({ _id: new ObjectId(req.params.id) });
    res.json({ ok: true });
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
});

router.get('/settings', authMiddleware, canSend, async (req, res) => {
  try {
    const db = dbOf(req, res);
    if (!db) return;
    res.json(publicSettings(await emailSettings(db)));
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
    await saveIntegration(db, 'email', next);
    domainCache.clear();
    res.json(publicSettings(await emailSettings(db)));
  } catch (error) {
    res.status(500).json({ error: error.message });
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
