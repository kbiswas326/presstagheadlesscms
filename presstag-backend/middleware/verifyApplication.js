
const crypto = require('node:crypto');
const { getTenantByAppId } = require('../config/tenantRegistry');

const MAX_CLOCK_SKEW_SECONDS = 60;
const usedNonces = new Map();

const getSigningSecrets = () => {
  try {
    const parsed = JSON.parse(
      process.env.APP_SIGNING_SECRETS_JSON || '{}'
    );

    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed
      : {};
  } catch {
    return {};
  }
};

const buildSignaturePayload = ({
  appId,
  timestamp,
  nonce,
  method,
  originalUrl,
}) => [
  'v1',
  appId,
  timestamp,
  nonce,
  String(method || 'GET').toUpperCase(),
  originalUrl || '/',
].join('\n');

const verifyApplication = async (req, res, next) => {
  try {
    const appId = String(req.get('x-presstag-app-id') || '').trim();
    const timestamp = String(req.get('x-presstag-timestamp') || '').trim();
    const nonce = String(req.get('x-presstag-nonce') || '').trim();
    const signature = String(req.get('x-presstag-signature') || '').trim();

    if (!appId || !timestamp || !nonce || !signature) {
      return res.status(401).json({
        error: 'Trusted application identity required',
      });
    }

    if (!/^\d{10}$/.test(timestamp) || !/^[a-f0-9]{32,64}$/i.test(nonce)) {
      return res.status(401).json({
        error: 'Invalid application request metadata',
      });
    }

    const now = Math.floor(Date.now() / 1000);
    const requestTime = Number(timestamp);

    if (Math.abs(now - requestTime) > MAX_CLOCK_SKEW_SECONDS) {
      return res.status(401).json({
        error: 'Application request expired',
      });
    }

    const secret = getSigningSecrets()[appId];

    if (typeof secret !== 'string' || secret.length < 32) {
      return res.status(401).json({
        error: 'Unrecognised application identity',
      });
    }

    const payload = buildSignaturePayload({
      appId,
      timestamp,
      nonce,
      method: req.method,
      originalUrl: req.originalUrl,
    });

    const expected = crypto
      .createHmac('sha256', secret)
      .update(payload)
      .digest();

    let supplied;

    try {
      supplied = Buffer.from(signature, 'hex');
    } catch {
      return res.status(401).json({
        error: 'Invalid application signature',
      });
    }

    if (
      supplied.length !== expected.length ||
      !crypto.timingSafeEqual(supplied, expected)
    ) {
      return res.status(401).json({
        error: 'Invalid application signature',
      });
    }

    // Reject reuse of a signed request nonce.
    const nonceKey = `${appId}:${nonce}`;

    for (const [key, expiry] of usedNonces) {
      if (expiry <= now) usedNonces.delete(key);
    }

    if (usedNonces.has(nonceKey)) {
      return res.status(401).json({
        error: 'Application request already used',
      });
    }

    const tenant = await getTenantByAppId(appId);

    if (!tenant || tenant.status !== 'active') {
      return res.status(403).json({
        error: 'Application is not registered or active',
      });
    }

    const application = tenant.applications?.find(
      (item) => item.appId === appId && item.status === 'active'
    );

    if (!application) {
      return res.status(403).json({
        error: 'Application is not active',
      });
    }

    const tenantHint = String(
      req.get('x-tenant-id') || req.query.tenantId || ''
    ).trim();

    if (tenantHint && tenantHint !== tenant.tenantId) {
      return res.status(403).json({
        error: 'Tenant does not match application identity',
      });
    }

    usedNonces.set(nonceKey, requestTime + MAX_CLOCK_SKEW_SECONDS);

    req.tenantId = tenant.tenantId;
    req.tenantDatabaseName = tenant.databaseName || tenant.tenantId;
    req.applicationId = appId;
    req.applicationRole = application.role || 'public';
    req.tenant = tenant;

    return next();
  } catch (error) {
    console.error('[ApplicationAuth] Verification failed:', error.message);

    return res.status(500).json({
      error: 'Unable to verify application identity',
    });
  }
};

module.exports = {
  verifyApplication,
  buildSignaturePayload,
};
