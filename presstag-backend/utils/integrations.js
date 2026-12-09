// utils/integrations.js
// Per-site settings for outside services (email sending, push keys, social
// accounts). They live in the site's own database, in the "integrations"
// collection, one document per service. Secrets never leave the backend:
// the admin only ever gets masked copies.

const COLLECTION = 'integrations';

const getIntegration = async (db, key) => {
  if (!db) return {};
  const doc = await db.collection(COLLECTION).findOne({ _id: key });
  if (!doc) return {};
  const { _id, ...rest } = doc;
  return rest;
};

const saveIntegration = async (db, key, values) => {
  await db.collection(COLLECTION).updateOne(
    { _id: key },
    { $set: { ...values, updatedAt: new Date() } },
    { upsert: true }
  );
  return getIntegration(db, key);
};

// "sk_live_abcd1234" -> "••••1234". Empty stays empty.
const maskSecret = (value) => {
  const s = String(value || '');
  if (!s) return '';
  return `••••${s.slice(-4)}`;
};

// Copies `incoming` over `current` for the given fields. A secret field left
// empty, or still showing its mask, keeps the stored value, so the admin can
// save a form without retyping every key.
const mergeFields = (current, incoming, fields, secretFields = []) => {
  const out = { ...current };
  for (const field of fields) {
    if (!(field in (incoming || {}))) continue;
    const raw = incoming[field];
    if (typeof raw === 'boolean') {
      out[field] = raw;
      continue;
    }
    const value = String(raw ?? '').trim();
    if (secretFields.includes(field)) {
      if (!value || value.startsWith('••••')) continue;
    }
    out[field] = value;
  }
  return out;
};

module.exports = { getIntegration, saveIntegration, maskSecret, mergeFields };
