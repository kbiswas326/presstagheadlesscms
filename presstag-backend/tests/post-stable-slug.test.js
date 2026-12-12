const test = require('node:test');
const assert = require('node:assert/strict');
const { ObjectId } = require('mongodb');

const { resolveLiveSlug, nextPreviousSlugs } = require('../utils/postSlug');

// Small in-memory "posts" collection: enough for Post.create / Post.update.
const store = new Map();
const matches = (doc, query) => Object.entries(query).every(([k, v]) => String(doc[k]) === String(v));
const postsCollection = {
  findOne: async (query) => [...store.values()].find((d) => matches(d, query)) || null,
  insertOne: async (doc) => { const _id = new ObjectId(); store.set(String(_id), { ...doc, _id }); return { insertedId: _id }; },
  findOneAndUpdate: async (filter, update) => {
    const doc = store.get(String(filter._id));
    if (!doc) return null;
    const next = { ...doc, ...update.$set };
    store.set(String(filter._id), next);
    return next;
  },
  deleteOne: async (filter) => { store.delete(String(filter._id)); return { deletedCount: 1 }; },
};
const mockDb = {
  collection: (name) => (name === 'posts'
    ? postsCollection
    : { findOne: async () => null, find: () => ({ toArray: async () => [] }) }),
};
const dbPath = require.resolve('../config/db');
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: { getDB: () => mockDb } };
const Post = require('../models/Post');

function seed(doc) {
  const _id = new ObjectId();
  store.set(String(_id), { _id, previousSlugs: [], ...doc });
  return _id;
}

test('resolveLiveSlug keeps the live slug when it was regenerated from the title', () => {
  assert.equal(resolveLiveSlug({ liveSlug: 'old-title', incomingSlug: 'new-title', title: 'New Title' }), 'old-title');
  assert.equal(resolveLiveSlug({ liveSlug: 'old-title', incomingSlug: 'new-title', title: 'New Title', manual: true }), 'new-title');
  assert.equal(resolveLiveSlug({ liveSlug: 'old-title', incomingSlug: 'hand-typed', title: 'New Title' }), 'hand-typed');
  assert.equal(resolveLiveSlug({ liveSlug: 'old-title', incomingSlug: '', title: 'x' }), 'old-title');
  assert.equal(resolveLiveSlug({ liveSlug: null, incomingSlug: 'new-title', title: 'New Title' }), 'new-title');
});

test('nextPreviousSlugs adds the old slug and never keeps the new one', () => {
  assert.deepEqual(nextPreviousSlugs([], 'a', 'b'), ['a']);
  assert.deepEqual(nextPreviousSlugs(['a'], 'b', 'c'), ['a', 'b']);
  assert.deepEqual(nextPreviousSlugs(['a'], 'b', 'a'), ['b']);
});

test('retitling a published post keeps its URL', async () => {
  const id = seed({ status: 'published', title: 'Old Title', slug: 'old-title' });
  const out = await Post.update(String(id), { title: 'New Title', slug: 'new-title' });
  assert.equal(out.slug, 'old-title');
  assert.deepEqual(out.previousSlugs, []);
});

test('a hand-edited slug on a published post moves the URL and records the old one', async () => {
  const id = seed({ status: 'published', title: 'Old Title', slug: 'old-title' });
  const out = await Post.update(String(id), { title: 'New Title', slug: 'new-title', slugManuallyEdited: true });
  assert.equal(out.slug, 'new-title');
  assert.deepEqual(out.previousSlugs, ['old-title']);
  assert.equal('slugManuallyEdited' in out, false);
  const back = await Post.update(String(id), { slug: 'old-title', slugManuallyEdited: true });
  assert.equal(back.slug, 'old-title');
  assert.deepEqual(back.previousSlugs, ['new-title']);
});

test('drafts still follow the title and record no redirect', async () => {
  const id = seed({ status: 'draft', title: 'Old Title', slug: 'old-title' });
  const out = await Post.update(String(id), { title: 'New Title', slug: 'new-title' });
  assert.equal(out.slug, 'new-title');
  assert.deepEqual(out.previousSlugs, []);
});

test('publishing a draft copy keeps the live slug unless it was edited by hand', async () => {
  const liveId = seed({ status: 'published', title: 'Old Title', slug: 'old-title' });
  const copy = await Post.create({ status: 'draft', oldId: String(liveId), title: 'New Title', slug: 'new-title', type: 'article' });
  assert.equal(copy.slug, 'old-title');
  const published = await Post.update(String(copy._id), { status: 'published', title: 'New Title', slug: 'new-title' });
  assert.equal(published.slug, 'old-title');
  assert.equal(published.title, 'New Title');

  const copy2 = await Post.create({ status: 'draft', oldId: String(liveId), title: 'New Title', slug: 'brand-new-url', slugManuallyEdited: true, type: 'article' });
  assert.equal(copy2.slug, 'brand-new-url');
  const published2 = await Post.update(String(copy2._id), { status: 'published', slug: 'brand-new-url', slugManuallyEdited: true });
  assert.equal(published2.slug, 'brand-new-url');
  assert.deepEqual(published2.previousSlugs, ['old-title']);
});
