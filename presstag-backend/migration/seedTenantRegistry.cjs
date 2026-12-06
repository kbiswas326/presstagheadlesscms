
require('dotenv').config();

const {
  connectDB,
  getPlatformDB,
} = require('../config/db');

const {
  ensureTenantIndexes,
} = require('../config/tenantRegistry');

const tenants = [
  {
    tenantId: 'sportzpoint',
    databaseName: 'sportzpoint',
    name: 'SportzPoint',
    status: 'active',
    applications: [
      {
        appId: 'sportzpoint-frontend',
        role: 'public',
        status: 'active',
        domains: [
          {
            hostname: 'sportzpoint.com',
            status: 'pending',
          },
        ],
      },
      {
        appId: 'sportzpoint-admin',
        role: 'admin',
        status: 'active',
        domains: [
          {
            hostname: 'admin.sportzpoint.com',
            status: 'pending',
          },
        ],
      },
    ],
  },
  {
    tenantId: 'presstag',
    databaseName: 'presstag',
    name: 'PressTag',
    status: 'active',
    applications: [
      {
        appId: 'presstag-website',
        role: 'public',
        status: 'active',
        domains: [
          {
            hostname: 'localhost',
            status: 'pending',
          },
        ],
      },
      {
        appId: 'presstagheadlesscms-main',
        role: 'admin',
        status: 'active',
        domains: [
          {
            hostname: 'localhost',
            status: 'pending',
          },
        ],
      },
    ],
  },
];

const seed = async () => {
  if (process.env.ALLOW_PLATFORM_REGISTRY_SEED !== 'true') {
    throw new Error(
      'Seeding blocked. Set ALLOW_PLATFORM_REGISTRY_SEED=true to proceed.'
    );
  }

  if (process.env.PLATFORM_DB_NAME !== 'presstag_platform') {
    throw new Error(
      'Set PLATFORM_DB_NAME=presstag_platform before seeding.'
    );
  }

  await connectDB();

  const db = getPlatformDB();

  if (!db) {
    throw new Error('Platform database connection is unavailable.');
  }

  await ensureTenantIndexes();

  const collection = db.collection('tenants');

  for (const tenant of tenants) {
    await collection.updateOne(
      { tenantId: tenant.tenantId },
      {
        $setOnInsert: {
          ...tenant,
          createdAt: new Date(),
        },
      },
      { upsert: true }
    );

    console.log(`Checked registry record: ${tenant.tenantId}`);
  }

  console.log('Tenant registry seed completed.');
};

seed()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Tenant registry seed failed:', error.message);
    process.exit(1);
  });
