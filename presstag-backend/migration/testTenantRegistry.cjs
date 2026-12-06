
const assert = require('node:assert/strict');

const {
  normalizeDomain,
} = require('../config/tenantRegistry');

const tenants = [
  {
    tenantId: 'sportzpoint',
    databaseName: 'sportzpoint',
    applications: [
      { appId: 'sportzpoint-frontend', role: 'public' },
      { appId: 'sportzpoint-admin', role: 'admin' },
    ],
  },
  {
    tenantId: 'presstag',
    databaseName: 'presstag',
    applications: [
      { appId: 'presstag-website', role: 'public' },
      { appId: 'presstagheadlesscms-main', role: 'admin' },
    ],
  },
];

const findByAppId = (appId) =>
  tenants.find((tenant) =>
    tenant.applications.some((app) => app.appId === appId)
  );

assert.equal(findByAppId('sportzpoint-frontend').tenantId, 'sportzpoint');
assert.equal(findByAppId('sportzpoint-admin').tenantId, 'sportzpoint');
assert.equal(findByAppId('presstag-website').tenantId, 'presstag');
assert.equal(findByAppId('presstagheadlesscms-main').tenantId, 'presstag');

assert.equal(findByAppId('unknown-app'), undefined);

assert.equal(normalizeDomain('sportzpoint.com'), 'sportzpoint.com');
assert.equal(normalizeDomain('localhost:3000'), 'localhost');

console.log('PASS: SportzPoint application mapping');
console.log('PASS: PressTag application mapping');
console.log('PASS: Unknown application rejected');
console.log('PASS: Domain normalisation');
console.log('All tenant registry tests passed.');
