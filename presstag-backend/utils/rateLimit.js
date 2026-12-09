// utils/rateLimit.js
// A small in-memory limiter for public forms (newsletter signup, push opt-in),
// so one address can't flood the database. Per server process, which is
// enough for one Railway instance.

const rateLimit = ({ windowMs = 60 * 1000, max = 10 } = {}) => {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const ip = String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim() || 'unknown';
    const key = `${req.tenantId || ''}:${ip}`;
    const entry = hits.get(key);
    if (!entry || entry.reset < now) {
      if (hits.size > 10000) hits.clear();
      hits.set(key, { count: 1, reset: now + windowMs });
      return next();
    }
    entry.count += 1;
    if (entry.count > max) {
      return res.status(429).json({ error: 'Too many requests. Please try again in a minute.' });
    }
    return next();
  };
};

module.exports = { rateLimit };
