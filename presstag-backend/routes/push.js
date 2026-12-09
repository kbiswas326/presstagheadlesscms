// routes/push.js — /api/push
// Browser push notifications (Web Push with VAPID keys).
// Public: the website reads the public key, then saves or removes a reader's
// subscription. Admin: the readers who opted in (device, browser, when),
// the opt-in prompt switch, sending one published article to every
// subscriber, and the history with how many readers opened each one.
// Readers who turn notifications off are kept, marked off, so the counts
// over time stay true.
//
// Keys: VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY on the server win. Without them,
// each site gets its own key pair, made once and kept in its database.

const express = require('express');
const { ObjectId } = require('mongodb');
const webPush = require('web-push');
const { getDB } = require('../config/db');
const authMiddleware = require('../middleware/auth');
const { requireRole } = require('../middleware/requireRole');
const { rateLimit } = require('../utils/rateLimit');
const { getIntegration, saveIntegration } = require('../utils/integrations');
const { loadArticle, clip } = require('../utils/articleShare');
const { describeUserAgent } = require('../utils/userAgent');

const router = express.Router();

const SUBS = 'pushSubscriptions';
const CAMPAIGNS = 'pushCampaigns';
const canSend = requireRole(['admin', 'editor']);
const adminOnly = requireRole(['admin']);

const dbOf = (req, res) => {
  const db = getDB(req.tenantId);
  if (!db) res.status(503).json({ error: 'Database unavailable' });
  return db;
};

const pushSettings = async (db) => {
  const envPublic = String(process.env.VAPID_PUBLIC_KEY || '').trim();
  const envPrivate = String(process.env.VAPID_PRIVATE_KEY || '').trim();
  let saved = await getIntegration(db, 'push');
  let publicKey = envPublic;
  let privateKey = envPrivate;
  if (!publicKey || !privateKey) {
    if (!saved.publicKey || !saved.privateKey) {
      const keys = webPush.generateVAPIDKeys();
      // Only the first writer wins, so two requests can't make two key pairs.
      await db.collection('integrations').updateOne(
        { _id: 'push', publicKey: { $exists: false } },
        { $set: { publicKey: keys.publicKey, privateKey: keys.privateKey, createdAt: new Date() } },
        { upsert: true }
      ).catch(() => {});
      saved = await getIntegration(db, 'push');
    }
    publicKey = saved.publicKey;
    privateKey = saved.privateKey;
  }
  return {
    publicKey,
    privateKey,
    subject: String(process.env.VAPID_SUBJECT || saved.subject || 'mailto:admin@presstag.com').trim(),
    promptEnabled: saved.promptEnabled !== false,
    promptText: saved.promptText || '',
  };
};

// This backend's public address (the Host it was reached on).
const apiBaseOf = (req) => {
  const env = String(process.env.PUBLIC_API_URL || '').trim().replace(/\/+$/, '');
  if (env) return env;
  const host = String(req.get('host') || '').trim();
  const local = /^(localhost|127\.0\.0\.1)(:|$)/.test(host);
  return `${local ? req.protocol : 'https'}://${host}`;
};

/* ---------- public ---------- */

// What the website needs: the key, and whether to ask readers at all.
router.get('/config', async (req, res) => {
  try {
    const db = dbOf(req, res);
    if (!db) return;
    const s = await pushSettings(db);
    res.set('Cache-Control', 'public, max-age=300');
    res.json({ publicKey: s.publicKey, promptEnabled: s.promptEnabled, promptText: s.promptText });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Kept for older pages that ask for the key on its own.
router.get('/vapid-public-key', async (req, res) => {
  try {
    const db = dbOf(req, res);
    if (!db) return;
    const s = await pushSettings(db);
    res.json({ publicKey: s.publicKey });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/subscribe', rateLimit({ windowMs: 60 * 1000, max: 10 }), async (req, res) => {
  try {
    const subscription = req.body?.subscription;
    const endpoint = String(subscription?.endpoint || '');
    const keys = subscription?.keys;
    if (!/^https:\/\//.test(endpoint) || endpoint.length > 1000 || !keys?.p256dh || !keys?.auth) {
      return res.status(400).json({ error: 'Invalid subscription' });
    }
    const db = dbOf(req, res);
    if (!db) return;
    const s = await pushSettings(db);
    const userAgent = String(req.headers['user-agent'] || '').slice(0, 300);
    const page = String(req.body?.page || '').slice(0, 200);
    await db.collection(SUBS).updateOne(
      { endpoint },
      {
        $set: {
          endpoint,
          keys: { p256dh: String(keys.p256dh).slice(0, 200), auth: String(keys.auth).slice(0, 100) },
          allowed: true,
          vapidPublicKey: s.publicKey,
          updatedAt: new Date(),
          lastSeenAt: new Date(),
          userAgent,
          ...describeUserAgent(userAgent),
          installed: req.body?.installed === true,
        },
        $unset: { removedAt: '', removedReason: '' },
        $setOnInsert: { createdAt: new Date(), ...(page ? { page } : {}) },
      },
      { upsert: true }
    );
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/unsubscribe', rateLimit({ windowMs: 60 * 1000, max: 20 }), async (req, res) => {
  try {
    const endpoint = String(req.body?.endpoint || '').trim();
    if (!endpoint) return res.status(400).json({ error: 'Missing endpoint' });
    const db = dbOf(req, res);
    if (!db) return;
    await db.collection(SUBS).updateOne(
      { endpoint },
      { $set: { allowed: false, removedAt: new Date(), removedReason: 'reader', updatedAt: new Date() } }
    );
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/* ---------- admin ---------- */

router.get('/stats', authMiddleware, canSend, async (req, res) => {
  try {
    const db = dbOf(req, res);
    if (!db) return;
    const s = await pushSettings(db);
    const [subscribers, staleKey] = await Promise.all([
      db.collection(SUBS).countDocuments({ allowed: { $ne: false } }),
      db.collection(SUBS).countDocuments({ allowed: { $ne: false }, vapidPublicKey: { $ne: s.publicKey } }),
    ]);
    res.json({
      subscribers,
      staleKey,
      promptEnabled: s.promptEnabled,
      promptText: s.promptText,
      keySource: process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY ? 'server' : 'site',
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/settings', authMiddleware, adminOnly, async (req, res) => {
  try {
    const db = dbOf(req, res);
    if (!db) return;
    const patch = {};
    if (typeof req.body?.promptEnabled === 'boolean') patch.promptEnabled = req.body.promptEnabled;
    if (typeof req.body?.promptText === 'string') patch.promptText = req.body.promptText.trim().slice(0, 200);
    await saveIntegration(db, 'push', patch);
    const s = await pushSettings(db);
    res.json({ promptEnabled: s.promptEnabled, promptText: s.promptText });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/send', authMiddleware, canSend, async (req, res) => {
  try {
    const db = dbOf(req, res);
    if (!db) return;
    const article = await loadArticle(db, req.tenantId, req.body?.postId);
    if (!article) return res.status(404).json({ error: 'Post not found' });
    if (!article.published) return res.status(400).json({ error: 'Only published posts can be sent.' });

    const recent = await db.collection(CAMPAIGNS).findOne({ postId: article.id }, { sort: { createdAt: -1 } });
    if (recent && req.body?.force !== true) {
      return res.status(409).json({ error: 'A notification for this post was already sent.', campaign: recent });
    }

    const s = await pushSettings(db);
    webPush.setVapidDetails(s.subject, s.publicKey, s.privateKey);

    const title = clip(String(req.body?.title || article.title).trim() || article.title, 120);
    const body = clip(String(req.body?.body || '').trim() || article.summary, 200);
    const payloadFor = (id) => JSON.stringify({
      type: 'post_published',
      title,
      body,
      image: article.image || '',
      url: article.url,
      postId: article.id,
      campaignId: String(id),
      // Where the reader's browser reports a click (this backend, this site).
      clickUrl: `${apiBaseOf(req)}/api/push/click?tenantId=${encodeURIComponent(req.tenantId)}`,
    });

    const subs = await db.collection(SUBS).find({ allowed: { $ne: false } }).project({ endpoint: 1, keys: 1 }).toArray();
    if (!subs.length) return res.status(400).json({ error: 'No readers have turned on notifications yet.' });
    const campaignId = new ObjectId();
    let sent = 0;
    let removed = 0;
    let failed = 0;
    const gone = [];
    const delivered = [];
    const failedIds = [];
    const payload = payloadFor(campaignId);
    // A few at a time, so a big list doesn't open thousands of connections.
    for (let i = 0; i < subs.length; i += 50) {
      const chunk = subs.slice(i, i + 50);
      const results = await Promise.allSettled(
        chunk.map((sub) => webPush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, payload, { TTL: 60 * 60 * 24 }))
      );
      results.forEach((r, idx) => {
        if (r.status === 'fulfilled') { sent += 1; delivered.push(chunk[idx]._id); return; }
        const code = r.reason?.statusCode;
        // 404/410: the reader turned notifications off. 403: made with old keys.
        if (code === 404 || code === 410 || code === 403) gone.push(chunk[idx].endpoint);
        else { failed += 1; failedIds.push(chunk[idx]._id); }
      });
    }
    const now = new Date();
    if (gone.length) {
      const off = await db.collection(SUBS).updateMany(
        { endpoint: { $in: gone } },
        { $set: { allowed: false, removedAt: now, removedReason: 'expired', updatedAt: now } }
      );
      removed = off.modifiedCount || 0;
    }
    if (delivered.length) {
      await db.collection(SUBS).updateMany({ _id: { $in: delivered } }, { $set: { lastSentAt: now }, $inc: { received: 1 } });
    }
    if (failedIds.length) {
      await db.collection(SUBS).updateMany({ _id: { $in: failedIds } }, { $set: { lastFailedAt: now }, $inc: { failures: 1 } });
    }

    const campaign = {
      _id: campaignId,
      clicks: 0,
      postId: article.id,
      postTitle: article.title,
      title,
      body,
      url: article.url,
      recipients: subs.length,
      sent,
      failed,
      removed,
      sentBy: req.user?.name || '',
      createdAt: new Date(),
    };
    await db.collection(CAMPAIGNS).insertOne(campaign);
    res.json({ ok: true, campaign });
  } catch (error) {
    console.error('[Push] send:', error.message);
    res.status(500).json({ error: error.message });
  }
});

// The service worker reports a click on a notification (no personal data).
router.post('/click', rateLimit({ windowMs: 60 * 1000, max: 30 }), async (req, res) => {
  try {
    const id = String(req.body?.campaignId || '');
    if (!ObjectId.isValid(id)) return res.status(204).end();
    const db = dbOf(req, res);
    if (!db) return;
    await db.collection(CAMPAIGNS).updateOne({ _id: new ObjectId(id) }, { $inc: { clicks: 1 } });
    const endpoint = String(req.body?.endpoint || '');
    if (endpoint) await db.collection(SUBS).updateOne({ endpoint }, { $set: { lastClickAt: new Date() }, $inc: { clicks: 1 } });
    res.status(204).end();
  } catch {
    res.status(204).end();
  }
});

// Everyone who turned notifications on (and off), newest first, with
// totals by device and browser.
router.get('/subscribers', authMiddleware, canSend, async (req, res) => {
  try {
    const db = dbOf(req, res);
    if (!db) return;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const status = String(req.query.status || 'on');
    const filter = status === 'off' ? { allowed: false } : status === 'all' ? {} : { allowed: { $ne: false } };
    const col = db.collection(SUBS);
    // Older rows (from before devices were recorded) get described on the fly.
    const rows = await col
      .find(filter)
      .project({ keys: 0, endpoint: 0, vapidPublicKey: 0 })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray();
    const items = rows.map((r) => ({ ...describeUserAgent(r.userAgent), ...r, userAgent: undefined }));
    const [total, on, off, all] = await Promise.all([
      col.countDocuments(filter),
      col.countDocuments({ allowed: { $ne: false } }),
      col.countDocuments({ allowed: false }),
      col.find({ allowed: { $ne: false } }).project({ userAgent: 1, device: 1, browser: 1, os: 1 }).toArray(),
    ]);
    const tally = (key) => {
      const out = {};
      for (const r of all) {
        const v = r[key] || describeUserAgent(r.userAgent)[key];
        out[v] = (out[v] || 0) + 1;
      }
      return Object.entries(out).sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count }));
    };
    res.json({ items, total, page, limit, counts: { on, off }, byDevice: tally('device'), byBrowser: tally('browser'), byOs: tally('os') });
  } catch (error) {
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

module.exports = router;
