// Archived posts: list, restore with the original date, and publishing an
// archived post again keeps its date. Runs the real router on a fake database.
const test = require('node:test');
const assert = require('node:assert/strict');
const { ObjectId } = require('mongodb');

const ORIGINAL_DATE = new Date('2023-03-17T10:00:00Z');
let docs = [];
let role = 'admin';

const matches = (doc, q) => Object.entries(q).every(([k, v]) => {
  if (k === '$or') return v.some((part) => matches(doc, part));
  if (k === '_id') return String(doc._id) === String(v);
  if (v && typeof v === 'object' && '$regex' in v) return new RegExp(v.$regex, v.$options).test(String(doc[k] || ''));
  return doc[k] === v;
});
const applyUpdate = (doc, u) => {
  Object.assign(doc, u.$set || {});
  for (const k of Object.keys(u.$unset || {})) delete doc[k];
  return doc;
};
const posts = {
  findOne: async (q) => docs.find((d) => matches(d, q)) || null,
  countDocuments: async (q) => docs.filter((d) => matches(d, q)).length,
  find: (q) => {
    let list = docs.filter((d) => matches(d, q));
    const cur = { sort: () => cur, skip: (n) => { list = list.slice(n); return cur; }, limit: (n) => { list = list.slice(0, n); return cur; }, toArray: async () => list };
    return cur;
  },
  findOneAndUpdate: async (q, u) => {
    const d = docs.find((x) => matches(x, q));
    return d ? applyUpdate(d, u) : null;
  },
};
const db = { collection: (name) => (name === 'posts' ? posts : { find: () => ({ toArray: async () => [] }), findOne: async () => null }) };

const stub = (rel, exports) => {
  const p = require.resolve(rel);
  require.cache[p] = { id: p, filename: p, loaded: true, exports };
};
stub('../config/db', { getDB: () => db });
stub('../middleware/auth', (req, res, next) => { req.user = { _id: new ObjectId(), role }; next(); });

const express = require('express');
const app = express();
app.use(express.json());
app.use('/posts', require('../routes/posts'));

let base;
let server;
test.before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/posts`;
});
test.after(() => server.close());

const archivedPost = (extra = {}) => ({
  _id: new ObjectId(), title: '4Rabet Review', slug: '4rabet-review', type: 'article',
  status: 'archived', publishedAt: ORIGINAL_DATE, archivedAt: new Date(), archivedBy: 'archiveBettingPosts',
  archivedFrom: { status: 'published', publishedAt: ORIGINAL_DATE, updatedAt: ORIGINAL_DATE }, ...extra,
});

test('archived list needs an admin or editor and searches by title, slug or id', async () => {
  const a = archivedPost();
  docs = [a, { _id: new ObjectId(), title: 'Live news', slug: 'live', status: 'published' }];
  role = 'writer';
  assert.equal((await fetch(`${base}/archived`)).status, 403);
  role = 'editor';
  const all = await (await fetch(`${base}/archived`)).json();
  assert.equal(all.pagination.total, 1);
  assert.equal((await (await fetch(`${base}/archived?search=4RABET`)).json()).posts.length, 1);
  assert.equal((await (await fetch(`${base}/archived?search=${a._id}`)).json()).posts.length, 1);
  assert.equal((await (await fetch(`${base}/archived?search=nothing`)).json()).posts.length, 0);
});

test('restore puts back the original status and date and marks it sponsored', async () => {
  const a = archivedPost();
  docs = [a];
  role = 'admin';
  const res = await fetch(`${base}/${a._id}/restore`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  assert.equal(res.status, 200);
  assert.equal(a.status, 'published');
  assert.equal(a.publishedAt.getTime(), ORIGINAL_DATE.getTime());
  assert.equal(a.sponsored, true);
  assert.equal(a.sponsoredLinkRel, 'sponsored');
  assert.equal('archivedFrom' in a || 'archivedAt' in a, false);
  // A second restore is refused: it is no longer archived.
  assert.equal((await fetch(`${base}/${a._id}/restore`, { method: 'POST' })).status, 409);
});

test('restore can leave the sponsored setting alone', async () => {
  const a = archivedPost();
  docs = [a];
  await fetch(`${base}/${a._id}/restore`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"sponsored":false}' });
  assert.equal(a.status, 'published');
  assert.equal('sponsored' in a, false);
});

test('a post archived before archivedFrom existed keeps its publishedAt', async () => {
  const a = archivedPost();
  delete a.archivedFrom;
  docs = [a];
  await fetch(`${base}/${a._id}/restore`, { method: 'POST' });
  assert.equal(a.status, 'published');
  assert.equal(a.publishedAt.getTime(), ORIGINAL_DATE.getTime());
});

test('publishing an archived post from the posts list keeps its original date', async () => {
  const a = archivedPost();
  docs = [a];
  role = 'admin';
  const res = await fetch(`${base}/${a._id}/status`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: '{"status":"published"}' });
  assert.equal(res.status, 200);
  assert.equal(a.status, 'published');
  assert.equal(new Date(a.publishedAt).getTime(), ORIGINAL_DATE.getTime());
});

test('publishing a draft from the posts list still dates it now', async () => {
  const d = { _id: new ObjectId(), title: 'Draft', slug: 'draft', status: 'draft', publishedAt: null };
  docs = [d];
  const before = Date.now();
  await fetch(`${base}/${d._id}/status`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: '{"status":"published"}' });
  assert.equal(d.status, 'published');
  assert.ok(new Date(d.publishedAt).getTime() >= before);
});
