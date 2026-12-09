// routes/push.js — /api/push
// Browser push notifications (Web Push with VAPID keys).
// Public: the website reads the public key, then saves or removes a reader's
// subscription. Admin: counts, the opt-in prompt switch, sending one
// published article to every subscriber, and the history.
//
// Keys: VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY on the server win. Without them,
// each site gets its own key pair, made once and kept in its database.

const express = require('express');
const webPush = require('web-push');
const { getDB } = require('../config/db');
const authMiddleware = require('../middleware/auth');
const { requireRole } = require('../middleware/requireRole');
const { rateLimit } = require('../utils/rateLimit');
const { getIntegration, saveIntegration } = require('../utils/integrations');
const { loadArticle, clip } = require('../utils/articleShare');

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
    await db.collection(SUBS).updateOne(
      { endpoint },
      {
        $set: {
          endpoint,
          keys: { p256dh: String(keys.p256dh).slice(0, 200), auth: String(keys.auth).slice(0, 100) },
          allowed: true,
          vapidPublicKey: s.publicKey,
          updatedAt: new Date(),
          userAgent: String(req.headers['user-agent'] || '').slice(0, 300),
        },
        $setOnInsert: { createdAt: new Date() },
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
    await db.collection(SUBS).deleteOne({ endpoint });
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
    const payload = JSON.stringify({
      type: 'post_published',
      title,
      body,
      image: article.image || '',
      url: article.url,
      postId: article.id,
    });

    const subs = await db.collection(SUBS).find({ allowed: { $ne: false } }).toArray();
    if (!subs.length) return res.status(400).json({ error: 'No readers have turned on notifications yet.' });
    let sent = 0;
    let removed = 0;
    let failed = 0;
    const gone = [];
    // A few at a time, so a big list doesn't open thousands of connections.
    for (let i = 0; i < subs.length; i += 50) {
      const chunk = subs.slice(i, i + 50);
      const results = await Promise.allSettled(
        chunk.map((sub) => webPush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, payload, { TTL: 60 * 60 * 24 }))
      );
      results.forEach((r, idx) => {
        if (r.status === 'fulfilled') { sent += 1; return; }
        const code = r.reason?.statusCode;
        // 404/410: the reader turned notifications off. 403: made with old keys.
        if (code === 404 || code === 410 || code === 403) gone.push(chunk[idx].endpoint);
        else failed += 1;
      });
    }
    if (gone.length) {
      const del = await db.collection(SUBS).deleteMany({ endpoint: { $in: gone } });
      removed = del.deletedCount || 0;
    }

    const campaign = {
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
