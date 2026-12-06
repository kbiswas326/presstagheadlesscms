// middleware/resolveTenant.js
// Decides which tenant (and so which database) a request belongs to.
//
// - Signed requests (from a registered app such as the admin proxy): the
//   signature is checked and the tenant registry sets the tenant. The caller
//   cannot choose it.
// - Unsigned requests (the public website): the old hint is still read
//   (x-tenant-id header, then ?tenantId=, then host name), but it is only
//   accepted if that tenant is active in the registry.

const { verifyApplication } = require('./verifyApplication');
const { getTenantById } = require('../config/tenantRegistry');
const { getPlatformDB, allowTenantDatabase } = require('../config/db');

const TENANT_ID_PATTERN = /^[a-z0-9][a-z0-9-]{1,62}$/;

const tenantHint = (req) => {
  const header = String(req.get('x-tenant-id') || '').trim().toLowerCase();
  if (header) return header;

  const query = String(req.query?.tenantId || '').trim().toLowerCase();
  if (query) return query;

  const host = String(req.headers.host || '').toLowerCase();
  return host.includes('sportzpoint') ? 'sportzpoint' : 'presstag';
};

const resolveTenant = async (req, res, next) => {
  if (!getPlatformDB()) {
    return res.status(503).json({ error: 'Tenant registry unavailable' });
  }

  // Signed by a registered app: the registry decides the tenant.
  if (req.get('x-presstag-app-id')) {
    return verifyApplication(req, res, () => {
      req.applicationVerified = true;
      allowTenantDatabase(req.tenantId, req.tenantDatabaseName);
      next();
    });
  }

  // Unsigned (public site): accept only tenants that are active in the registry.
  const hint = tenantHint(req);

  if (!TENANT_ID_PATTERN.test(hint)) {
    return res.status(400).json({ error: 'Unknown tenant' });
  }

  try {
    const tenant = await getTenantById(hint);

    if (!tenant) {
      return res.status(404).json({ error: 'Unknown tenant' });
    }

    req.tenantId = tenant.tenantId;
    req.tenantDatabaseName = tenant.databaseName || tenant.tenantId;
    req.applicationVerified = false;
    allowTenantDatabase(req.tenantId, req.tenantDatabaseName);

    return next();
  } catch (error) {
    console.error('[Tenant] Lookup failed:', error.message);
    return res.status(503).json({ error: 'Tenant registry unavailable' });
  }
};

// For admin-only routes. Does nothing until REQUIRE_SIGNED_ADMIN_REQUESTS=true,
// so switching it on is a separate step once the admin proxy is working.
const isSignedAdminRequired = () =>
  process.env.REQUIRE_SIGNED_ADMIN_REQUESTS === 'true';

const requireVerifiedApp = (req, res, next) => {
  if (!isSignedAdminRequired() || req.applicationVerified) return next();

  return res.status(401).json({
    error: 'Requests must come through the admin app',
  });
};

module.exports = {
  resolveTenant,
  requireVerifiedApp,
  isSignedAdminRequired,
};
