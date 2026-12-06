
const { getPlatformDB } = require('./db');

const COLLECTION = 'tenants';

// Short memory cache so the registry isn't queried on every request.
// Missing tenants are cached too; the size cap stops junk names filling memory.
const CACHE_TTL_MS = 60 * 1000;
const MAX_CACHE_ENTRIES = 500;
const registryCache = new Map();

const cached = async (key, load) => {
  const hit = registryCache.get(key);
  if (hit && hit.expires > Date.now()) return hit.value;

  const value = await load();

  if (registryCache.size >= MAX_CACHE_ENTRIES) registryCache.clear();
  registryCache.set(key, { value, expires: Date.now() + CACHE_TTL_MS });

  return value;
};


const normalizeDomain = (value) => {
  if (!value || typeof value !== 'string') return null;

  try {
    const input = value.trim();
    const url = /^[a-z][a-z0-9+.-]*:\/\//i.test(input)
      ? new URL(input)
      : new URL(`http://${input}`);

    return url.hostname.toLowerCase();
  } catch {
    return null;
  }
};


const getTenantById = async (tenantId) => {
  const db = getPlatformDB();
  if (!db || !tenantId) return null;

  return cached(`id:${tenantId}`, () =>
    db.collection(COLLECTION).findOne({
      tenantId,
      status: 'active',
    })
  );
};

const getTenantByDomain = async (domain) => {
  const db = getPlatformDB();
  const hostname = normalizeDomain(domain);

  if (!db || !hostname) return null;

  return db.collection(COLLECTION).findOne({
    status: 'active',
    applications: {
      $elemMatch: {
        domains: {
          $elemMatch: {
            hostname,
            status: 'verified',
          },
        },
      },
    },
  });
};

const getTenantByAppId = async (appId) => {
  const db = getPlatformDB();
  if (!db || !appId) return null;

  return cached(`app:${appId}`, () =>
    db.collection(COLLECTION).findOne({
      status: 'active',
      applications: {
        $elemMatch: {
          appId,
          status: 'active',
        },
      },
    })
  );
};

const ensureTenantIndexes = async () => {
  const db = getPlatformDB();
  if (!db) throw new Error('Platform database is not connected');

  const tenants = db.collection(COLLECTION);

  await tenants.createIndex(
    { tenantId: 1 },
    { unique: true }
  );

  await tenants.createIndex({
    'applications.domains.hostname': 1,
  });

  await tenants.createIndex({
    'applications.appId': 1,
  });
};

module.exports = {
  normalizeDomain,
  getTenantById,
  getTenantByDomain,
  getTenantByAppId,
  ensureTenantIndexes,
};
