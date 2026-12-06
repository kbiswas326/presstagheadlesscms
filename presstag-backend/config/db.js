// config/db.js | Multi-tenant MongoDB connection setup

const { MongoClient } = require('mongodb');
require('dotenv').config();

let client;
const dbCache = {};

const connectDB = async () => {
  try {
    client = new MongoClient(process.env.MONGO_URI, {
      tls: true,
      family: 4,
      tlsAllowInvalidCertificates: true,
    });

    await client.connect();

    dbCache['presstag'] = client.db('presstag');

    console.log('MongoDB connected');
    return dbCache['presstag'];
  } catch (error) {
    console.error('MongoDB connection failed:', error.message);
    console.warn('Server entering FAILSAFE MODE.');
  }
};

// Tenants the registry has confirmed: tenantId -> database name.
const allowedTenants = new Map();
let registryEnforced = false;

// Called once by server.js. Scripts and migrations don't call it,
// so they keep the old behaviour.
const enforceTenantRegistry = () => {
  registryEnforced = true;
};

const allowTenantDatabase = (tenantId, databaseName) => {
  if (tenantId && databaseName) allowedTenants.set(tenantId, databaseName);
};

const getDB = (tenantId = null) => {
  if (!client) return null;

  if (!tenantId) return dbCache['presstag'];

  let databaseName = tenantId;

  if (registryEnforced) {
    databaseName = allowedTenants.get(tenantId);

    if (!databaseName) {
      console.warn(
        `[DB] Refused unregistered tenant: ${String(tenantId).slice(0, 64)}`
      );
      return null;
    }
  }

  if (!dbCache[databaseName]) {
    dbCache[databaseName] = client.db(databaseName);
    console.log(`Connected to tenant DB: ${databaseName}`);
  }

  return dbCache[databaseName];
};

// Central platform database — separate from customer databases.
const getPlatformDB = () => {
  if (!client) return null;

  const platformDbName =
    process.env.PLATFORM_DB_NAME || 'presstag_platform';

  if (!dbCache[platformDbName]) {
    dbCache[platformDbName] = client.db(platformDbName);
  }

  return dbCache[platformDbName];
};

module.exports = {
  connectDB,
  getDB,
  getPlatformDB,
  enforceTenantRegistry,
  allowTenantDatabase,
};
