// scripts/restorePosts.cjs
//
// Puts archived posts back on the site from a backup made by
// archiveBettingPosts.cjs: status and publishedAt / updatedAt go back to their
// saved values, and the post is marked sponsored with rel="sponsored" links
// (a client who came back is a paying client). Only posts that are still
// "archived" are touched.
//
// Dry run by default. Add --apply to write.
//   All posts in a backup:
//     node scripts/restorePosts.cjs --tenant sportzpoint --backup backups/archive-sportzpoint-<time>.json
//   One client's posts (ids from the backup or the CSV):
//     node scripts/restorePosts.cjs --tenant sportzpoint --backup backups/archive-sportzpoint-<time>.json --ids 6b0f...,6b08... --apply
//   Without --backup, posts are published again with their current publishedAt
//   (archiving never changes it).

const fs = require('fs');
const path = require('path');
const { MongoClient, ObjectId, BSON } = require('mongodb');
const { readIdList, argValue } = require('./lib/postIdList.cjs');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

async function run() {
  const tenantId = String(argValue('tenant') || '').trim();
  const backupArg = argValue('backup');
  const idsArg = argValue('ids');
  const apply = process.argv.includes('--apply');
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(tenantId)) throw new Error('--tenant <tenantId> is required');
  if (!backupArg && !idsArg) throw new Error('Give --backup <file> and/or --ids <ids>');
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not set (presstag-backend/.env)');

  let entries;
  if (backupArg) {
    const backup = BSON.EJSON.parse(fs.readFileSync(path.resolve(backupArg), 'utf8'), { relaxed: false });
    if (backup.tenantId !== tenantId) throw new Error(`Backup is for tenant ${backup.tenantId}, not ${tenantId}`);
    entries = backup.posts;
    if (idsArg) {
      const wanted = new Set(readIdList(idsArg));
      entries = entries.filter((e) => wanted.has(String(e._id)));
      const missing = [...wanted].filter((id) => !entries.some((e) => String(e._id) === id));
      if (missing.length) console.warn(`Not in this backup: ${missing.join(', ')}`);
    }
  } else {
    entries = readIdList(idsArg).map((id) => ({ _id: new ObjectId(id), status: 'published' }));
  }

  const client = new MongoClient(process.env.MONGO_URI, { tls: true, family: 4, tlsAllowInvalidCertificates: true });
  await client.connect();
  try {
    const posts = client.db(tenantId).collection('posts');
    const current = await posts.find({ _id: { $in: entries.map((e) => e._id) } }, { projection: { status: 1, title: 1 } }).toArray();
    const archived = new Map(current.filter((p) => p.status === 'archived').map((p) => [String(p._id), p]));
    const todo = entries.filter((e) => archived.has(String(e._id)));
    const skipped = entries.length - todo.length;

    if (!apply) {
      console.log(JSON.stringify({ tenantId, mode: 'dry run', toRestore: todo.length, skippedNotArchived: skipped, titles: todo.slice(0, 20).map((e) => archived.get(String(e._id)).title) }, null, 2));
      console.log('Dry run: nothing written. Add --apply to restore.');
      return;
    }

    let restored = 0;
    for (const e of todo) {
      const set = { status: e.status || 'published', sponsored: true, sponsoredLinkRel: 'sponsored' };
      if ('publishedAt' in e) set.publishedAt = e.publishedAt;
      if ('updatedAt' in e) set.updatedAt = e.updatedAt;
      const r = await posts.updateOne(
        { _id: e._id, status: 'archived' },
        { $set: set, $unset: { archivedAt: '', archivedBy: '', archivedFrom: '' } }
      );
      restored += r.modifiedCount;
    }
    console.log(JSON.stringify({ tenantId, mode: 'APPLY', restored, skippedNotArchived: skipped }, null, 2));
  } finally {
    await client.close();
  }
}

run().catch((err) => { console.error(err.message || err); process.exitCode = 1; });
