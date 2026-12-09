// routes/social.js — /api/social
// Admin only. Keeps each social account's keys (never sent back in full),
// shares a published article to the chosen accounts, and keeps a history.

const express = require('express');
const { getDB } = require('../config/db');
const authMiddleware = require('../middleware/auth');
const { requireRole } = require('../middleware/requireRole');
const { getIntegration, saveIntegration, maskSecret, mergeFields } = require('../utils/integrations');
const { loadArticle } = require('../utils/articleShare');
const { PROVIDERS } = require('../utils/socialProviders');

const router = express.Router();
const SHARES = 'socialShares';
const canSend = requireRole(['admin', 'editor']);
const adminOnly = requireRole(['admin']);

router.use(authMiddleware);

const dbOf = (req, res) => {
  const db = getDB(req.tenantId);
  if (!db) res.status(503).json({ error: 'Database unavailable' });
  return db;
};

const isReady = (provider, cfg) => provider.fields.filter((f) => f !== 'version').every((f) => String(cfg?.[f] || '').trim());

const publicView = (saved) => {
  const out = {};
  for (const [key, provider] of Object.entries(PROVIDERS)) {
    const cfg = saved?.[key] || {};
    const view = { label: provider.label, enabled: Boolean(cfg.enabled), ready: isReady(provider, cfg) };
    for (const f of provider.fields) view[f] = provider.secrets.includes(f) ? maskSecret(cfg[f]) : cfg[f] || '';
    out[key] = view;
  }
  return out;
};

router.get('/settings', canSend, async (req, res) => {
  try {
    const db = dbOf(req, res);
    if (!db) return;
    res.json({ channels: publicView(await getIntegration(db, 'social')) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/settings', adminOnly, async (req, res) => {
  try {
    const db = dbOf(req, res);
    if (!db) return;
    const saved = await getIntegration(db, 'social');
    const incoming = req.body?.channels || {};
    const next = {};
    for (const [key, provider] of Object.entries(PROVIDERS)) {
      const current = saved[key] || {};
      const inc = incoming[key];
      if (!inc) { next[key] = current; continue; }
      const merged = mergeFields(current, inc, [...provider.fields, 'enabled'], provider.secrets);
      // "Remove" in the admin clears every key for that channel.
      if (inc.clear === true) {
        next[key] = { enabled: false };
        continue;
      }
      next[key] = merged;
    }
    await saveIntegration(db, 'social', next);
    res.json({ channels: publicView(next) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/share', canSend, async (req, res) => {
  try {
    const db = dbOf(req, res);
    if (!db) return;
    const article = await loadArticle(db, req.tenantId, req.body?.postId);
    if (!article) return res.status(404).json({ error: 'Post not found' });
    if (!article.published) return res.status(400).json({ error: 'Only published posts can be shared.' });
    if (!article.siteOrigin) return res.status(400).json({ error: 'Set the site URL in Customization > Branding first, so the shared link works.' });

    const saved = await getIntegration(db, 'social');
    const wanted = Array.isArray(req.body?.channels) ? req.body.channels.map(String) : [];
    const channels = wanted.filter((c) => PROVIDERS[c] && saved[c]?.enabled && isReady(PROVIDERS[c], saved[c]));
    if (!channels.length) return res.status(400).json({ error: 'Pick at least one connected channel.' });

    const message = String(req.body?.message || '').trim().slice(0, 2000) || article.title;
    const share = { message, title: String(req.body?.title || article.title).trim() || article.title, url: article.url, summary: article.summary };

    const results = {};
    await Promise.all(channels.map(async (c) => {
      try {
        const out = await PROVIDERS[c].send(saved[c], share);
        results[c] = { ok: true, id: out.id || '', url: out.url || '' };
      } catch (err) {
        results[c] = { ok: false, error: String(err?.message || err).slice(0, 400) };
      }
    }));

    const record = {
      postId: article.id,
      postTitle: article.title,
      url: article.url,
      message,
      results,
      sentBy: req.user?.name || '',
      createdAt: new Date(),
    };
    await db.collection(SHARES).insertOne(record);
    res.json({ ok: Object.values(results).some((r) => r.ok), share: record });
  } catch (error) {
    console.error('[Social] share:', error.message);
    res.status(500).json({ error: error.message });
  }
});

router.get('/history', canSend, async (req, res) => {
  try {
    const db = dbOf(req, res);
    if (!db) return;
    const filter = req.query.postId ? { postId: String(req.query.postId) } : {};
    const items = await db.collection(SHARES).find(filter).sort({ createdAt: -1 }).limit(50).toArray();
    res.json({ items });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
