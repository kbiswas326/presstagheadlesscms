// utils/resendSync.js
// Keeps a site's newsletter subscribers in step with a Resend segment, so the
// editors can write daily emails in Resend Broadcasts to an up-to-date list.
//
// - Each site gets its own segment ("<Site name> newsletter") in the Resend
//   account, and its own webhook (?tenantId=<site>) that tells us when a
//   reader unsubscribes through a Broadcast.
// - Signing up on the site adds the contact to the segment straight away.
//   Unsubscribing on the site takes it out of the segment (and marks it
//   unsubscribed in Resend when no other site's segment still has it).
// - Each subscriber remembers what Resend last heard (resendState), so a
//   failed call is retried later instead of being lost.

const { Resend } = require('resend');

const SUBSCRIBERS = 'newsletterSubscribers';
// Resend allows a few requests a second per account; stay well under it.
const GAP_MS = 550;
const WEBHOOK_EVENTS = ['contact.created', 'contact.updated', 'contact.deleted'];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// One queue for the whole process: every Resend call waits its turn.
let queue = Promise.resolve();
let lastCall = 0;
const throttled = (fn) => {
  const run = queue.then(async () => {
    const wait = lastCall + GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall = Date.now();
    return fn();
  });
  queue = run.catch(() => {});
  return run;
};

class ResendError extends Error {
  constructor(error) {
    super(error?.message || error?.name || 'Resend error');
    this.name = error?.name || 'resend_error';
    this.statusCode = error?.statusCode || 0;
  }
}

const isRateLimit = (e) => e?.statusCode === 429 || /rate_limit/i.test(e?.name || '');
const isNotFound = (e) => e?.statusCode === 404 || /not_found/i.test(e?.name || '');
const isKeyProblem = (e) =>
  e?.statusCode === 401 || e?.statusCode === 403 || /restricted_api_key|invalid_api_key|missing_api_key/i.test(e?.name || '');

// Runs one SDK call, waits its turn, retries once on a rate limit.
const call = async (fn) => {
  for (let attempt = 0; ; attempt += 1) {
    const { data, error } = await throttled(fn);
    if (!error) return data;
    const err = new ResendError(error);
    if (isRateLimit(err) && attempt < 2) {
      await sleep(1500 * (attempt + 1));
      continue;
    }
    throw err;
  }
};

const keyHint = (apiKey) => String(apiKey || '').slice(-6);

// The sync settings saved on the site's email integration, if they belong to
// the API key in use (a new key means a new Resend account: connect again).
const syncConfig = (saved, apiKey) => {
  if (!apiKey || !saved?.resendSegmentId) return null;
  if (saved.resendKeyHint && saved.resendKeyHint !== keyHint(apiKey)) return null;
  return {
    apiKey,
    segmentId: saved.resendSegmentId,
    webhookId: saved.resendWebhookId || '',
    webhookSecret: saved.resendWebhookSecret || '',
  };
};

const listAll = async (fn) => {
  const data = await call(fn);
  return Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
};

// Creates (or finds again) the site's segment and webhook. Returns the values
// to save on the email integration.
const connect = async ({ apiKey, saved, siteName, webhookUrl }) => {
  const resend = new Resend(apiKey);
  const sameAccount = !saved.resendKeyHint || saved.resendKeyHint === keyHint(apiKey);

  let segmentId = sameAccount ? saved.resendSegmentId || '' : '';
  let segmentName = '';
  if (segmentId) {
    try {
      segmentName = (await call(() => resend.segments.get(segmentId)))?.name || '';
    } catch (err) {
      if (!isNotFound(err)) throw err;
      segmentId = '';
    }
  }
  if (!segmentId) {
    const name = `${String(siteName || 'Site').slice(0, 60)} newsletter`;
    const existing = (await listAll(() => resend.segments.list())).find((s) => s.name === name);
    segmentId = existing?.id || (await call(() => resend.segments.create({ name }))).id;
    segmentName = name;
  }

  let webhookId = '';
  let webhookSecret = '';
  if (webhookUrl) {
    const hooks = await listAll(() => resend.webhooks.list());
    // Same address, or this site's earlier webhook at an old address (moved).
    const hook = hooks.find((h) => h.endpoint === webhookUrl) || (sameAccount && hooks.find((h) => h.id === saved.resendWebhookId));
    if (hook) {
      const full = await call(() => resend.webhooks.get(hook.id));
      const events = Array.isArray(full?.events) ? full.events : [];
      if (full?.endpoint !== webhookUrl || WEBHOOK_EVENTS.some((e) => !events.includes(e)) || full?.status === 'disabled') {
        await call(() => resend.webhooks.update(hook.id, { endpoint: webhookUrl, events: WEBHOOK_EVENTS, status: 'enabled' }));
      }
      webhookId = hook.id;
      webhookSecret = full?.signing_secret || '';
    } else {
      const created = await call(() => resend.webhooks.create({ endpoint: webhookUrl, events: WEBHOOK_EVENTS }));
      webhookId = created.id;
      webhookSecret = created.signing_secret || '';
    }
  }

  return {
    resendSegmentId: segmentId,
    resendSegmentName: segmentName,
    resendWebhookId: webhookId,
    resendWebhookSecret: webhookSecret,
    resendWebhookUrl: webhookUrl || '',
    resendKeyHint: keyHint(apiKey),
    resendConnectedAt: new Date(),
    resendLastError: '',
  };
};

// Tells Resend one subscriber's current state. Records the outcome on the
// subscriber. Never throws.
const pushOne = async (db, sync, sub) => {
  const resend = new Resend(sync.apiKey);
  const email = sub.email;
  try {
    if (sub.status === 'subscribed') {
      let created = false;
      try {
        await call(() => resend.contacts.create({ email, unsubscribed: false, segments: [{ id: sync.segmentId }] }));
        created = true;
      } catch (err) {
        if (isKeyProblem(err)) throw err;
      }
      if (!created) {
        // Already a contact (maybe from another site, or unsubscribed earlier):
        // they just signed up again, so they want the emails.
        await call(() => resend.contacts.update({ email, unsubscribed: false }));
      }
      try {
        await call(() => resend.contacts.segments.add({ email, segmentId: sync.segmentId }));
      } catch (err) {
        if (!created) throw err;
      }
    } else {
      try {
        await call(() => resend.contacts.segments.remove({ email, segmentId: sync.segmentId }));
      } catch (err) {
        if (!isNotFound(err)) throw err;
      }
      // Only mark them unsubscribed in Resend when no other list still has them.
      let others = [];
      try {
        others = await listAll(() => resend.contacts.segments.list({ email }));
      } catch (err) {
        if (!isNotFound(err)) throw err;
        others = null; // no such contact: nothing more to do
      }
      if (others && others.length === 0) {
        await call(() => resend.contacts.update({ email, unsubscribed: true }));
      }
    }
    if (sub._id) {
      await db.collection(SUBSCRIBERS).updateOne(
        { _id: sub._id, status: sub.status },
        { $set: { resendState: sub.status, resendSyncedAt: new Date() }, $unset: { resendError: '' } }
      );
    }
    return { ok: true };
  } catch (err) {
    const message = `${err.name}: ${err.message}`.slice(0, 300);
    if (sub._id) {
      await db.collection(SUBSCRIBERS).updateOne({ _id: sub._id }, { $set: { resendError: message, resendTriedAt: new Date() } }).catch(() => {});
    }
    return { ok: false, error: message, keyProblem: isKeyProblem(err) };
  }
};

// Subscribers whose state Resend hasn't heard yet.
const pendingFilter = () => ({
  $or: [
    { status: 'subscribed', resendState: { $ne: 'subscribed' } },
    { status: 'unsubscribed', resendState: 'subscribed' },
  ],
});

// Sends every pending subscriber to Resend, oldest first. One run per site at
// a time; a second call while one runs just returns.
const running = new Map();
const pushPending = (db, tenantId, sync, { limit = 0 } = {}) => {
  if (running.has(tenantId)) return running.get(tenantId);
  const job = (async () => {
    let done = 0;
    let failed = 0;
    let lastError = '';
    const cursor = db.collection(SUBSCRIBERS).find(pendingFilter()).project({ email: 1, status: 1 }).sort({ _id: 1 });
    if (limit) cursor.limit(limit);
    for await (const sub of cursor) {
      const r = await pushOne(db, sync, sub);
      if (r.ok) done += 1;
      else {
        failed += 1;
        lastError = r.error;
        if (r.keyProblem) break; // every other call would fail the same way
      }
    }
    return { done, failed, lastError };
  })().finally(() => running.delete(tenantId));
  running.set(tenantId, job);
  return job;
};

const isSyncing = (tenantId) => running.has(tenantId);

// Checks a webhook's signature (Resend signs with svix) and returns the event,
// or null if it doesn't check out.
const verifyWebhook = ({ apiKey, secret, rawBody, headers }) => {
  if (!secret || !rawBody) return null;
  try {
    return new Resend(apiKey || 're_unused').webhooks.verify({
      payload: rawBody,
      headers: {
        id: String(headers['svix-id'] || ''),
        timestamp: String(headers['svix-timestamp'] || ''),
        signature: String(headers['svix-signature'] || ''),
      },
      webhookSecret: secret,
    });
  } catch {
    return null;
  }
};

module.exports = {
  syncConfig,
  connect,
  pushOne,
  pushPending,
  pendingFilter,
  isSyncing,
  verifyWebhook,
  WEBHOOK_EVENTS,
};
