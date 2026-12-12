// scripts/archiveBettingPosts.cjs
//
// Takes published posts off the site by setting status "archived" (the site
// only shows "published" posts, so their pages return 404 and they leave the
// sitemap, feed and lists). Nothing is deleted and publishedAt / updatedAt are
// not touched, so scripts/restorePosts.cjs can put them back exactly.
//
// Before writing, it saves every selected post's id, slug, title, status,
// publishedAt and updatedAt to presstag-backend/backups/ (git-ignored).
//
// Dry run by default (shows what it would do). Add --apply to write.
//   node scripts/archiveBettingPosts.cjs --tenant sportzpoint --ids ../betting-archive-selection.csv
//   node scripts/archiveBettingPosts.cjs --tenant sportzpoint --ids ../betting-archive-selection.csv --apply
//
// Only posts that are currently "published" and are not custom pages are touched.

const fs = require('fs');
const path = require('path');
const { MongoClient, ObjectId, BSON } = require('mongodb');
const { readIdList, argValue } = require('./lib/postIdList.cjs');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const CUSTOM_PAGE_TYPES = ['custompage', 'custom-page', 'custom page', 'CustomPage', 'Custom Page', 'customPage'];

async function run() {
  const tenantId = String(argValue('tenant') || '').trim();
  const idsArg = argValue('ids');
  const apply = process.argv.includes('--apply');
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(tenantId)) throw new Error('--tenant <tenantId> is required');
  if (!idsArg) throw new Error('--ids <file.csv | id,id,...> is required');
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not set (presstag-backend/.env)');
  const ids = readIdList(idsArg).map((id) => new ObjectId(id));

  const client = new MongoClient(process.env.MONGO_URI, { tls: true, family: 4, tlsAllowInvalidCertificates: true });
  await client.connect();
  try {
    const posts = client.db(tenantId).collection('posts');
    const found = await posts.find(
      { _id: { $in: ids } },
      { projection: { slug: 1, title: 1, status: 1, type: 1, publishedAt: 1, updatedAt: 1 } }
    ).toArray();
    const targets = found.filter((p) => p.status === 'published' && !CUSTOM_PAGE_TYPES.includes(p.type));
    const skipped = found.filter((p) => !targets.includes(p)).map((p) => ({ id: String(p._id), status: p.status, type: p.type }));
    const missing = ids.length - found.length;

    const summary = { tenantId, mode: apply ? 'APPLY' : 'dry run', requested: ids.length, toArchive: targets.length, skipped: skipped.length, notFound: missing };
    if (!apply) {
      console.log(JSON.stringify({ ...summary, sample: targets.slice(0, 10).map((p) => p.title), skippedPosts: skipped }, null, 2));
      console.log('Dry run: nothing written. Add --apply to archive.');
      return;
    }
    if (targets.length === 0) { console.log(JSON.stringify(summary, null, 2)); return; }

    const backupDir = path.join(__dirname, '..', 'backups');
    fs.mkdirSync(backupDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupFile = path.join(backupDir, `archive-${tenantId}-${stamp}.json`);
    const backup = {
      tenantId,
      archivedAt: new Date(),
      posts: targets.map((p) => ({ _id: p._id, slug: p.slug, title: p.title, status: p.status, publishedAt: p.publishedAt ?? null, updatedAt: p.updatedAt ?? null })),
    };
    // Canonical EJSON keeps dates as dates, so restore puts back the exact values.
    fs.writeFileSync(backupFile, BSON.EJSON.stringify(backup, null, 2, { relaxed: false }));

    // archivedFrom keeps the pre-archive status and dates on the post itself,
    // so the admin's Restore button can put them back without this file.
    const result = await posts.bulkWrite(targets.map((p) => ({
      updateOne: {
        filter: { _id: p._id, status: 'published' },
        update: { $set: {
          status: 'archived', archivedAt: backup.archivedAt, archivedBy: 'archiveBettingPosts',
          archivedFrom: { status: p.status, publishedAt: p.publishedAt ?? null, updatedAt: p.updatedAt ?? null },
        } },
      },
    })));
    console.log(JSON.stringify({ ...summary, archived: result.modifiedCount, backupFile }, null, 2));
  } finally {
    await client.close();
  }
}

run().catch((err) => { console.error(err.message || err); process.exitCode = 1; });
