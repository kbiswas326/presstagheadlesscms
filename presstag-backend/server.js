///backend > server.js | Main Express server setup for the PressTag CMS backend, including middleware configuration, route definitions, and database connection.///
const express = require('express');
const cors = require('cors');
require('dotenv').config();

const { connectDB, enforceTenantRegistry } = require('./config/db');
const { resolveTenant, requireVerifiedApp } = require('./middleware/resolveTenant');

const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const categoryRoutes = require('./routes/categories');
const tagRoutes = require('./routes/tags');
const postRoutes = require('./routes/posts');
const mediaRoutes = require('./routes/media');
const layoutConfigRoutes = require('./routes/layoutConfig');
const adBlockRoutes = require('./routes/adBlocks');
const adsTxtRoutes = require('./routes/adsTxt');
const htmlInjectionsRoutes = require('./routes/htmlInjections');
const analyticsRoutes = require('./routes/analytics');
const newsletterRoutes = require('./routes/newsletter');
const pushRoutes = require('./routes/push');
const socialRoutes = require('./routes/social');

const app = express();

// CORS first, so error answers (e.g. unknown tenant) still reach the browser.
app.use(cors({
  origin: '*',
  credentials: false,
}));

app.use(express.json({
  limit: '50mb',
  // Resend's webhook is checked against the exact bytes it sent.
  verify: (req, res, buf) => {
    if (req.originalUrl && req.originalUrl.startsWith('/api/newsletter/resend-webhook')) {
      req.rawBody = buf.toString('utf8');
    }
  },
}));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

connectDB();

// getDB only opens databases the tenant registry has approved.
enforceTenantRegistry();

app.use('/uploads', express.static('uploads'));

app.get('/api/test', (req, res) => {
  res.json({ message: 'Backend is working! 🎉' });
});

// Every API route below needs a tenant confirmed by the registry.
app.use('/api', resolveTenant);

app.use('/api/auth', requireVerifiedApp, authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/tags', tagRoutes);
app.use('/api/posts', postRoutes);
app.use('/api/media', mediaRoutes);
app.use('/api/layout-config', layoutConfigRoutes);
app.use('/api/ad-blocks', adBlockRoutes);
app.use('/api/ads-txt', adsTxtRoutes);
app.use('/api/html-injections', htmlInjectionsRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/newsletter', newsletterRoutes);
app.use('/api/push', pushRoutes);
app.use('/api/social', socialRoutes);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});
