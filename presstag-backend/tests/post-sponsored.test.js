const test = require('node:test');
const assert = require('node:assert/strict');
const { ObjectId } = require('mongodb');

const dbPath = require.resolve('../config/db');
const savedPosts = [];
const updates = [];

const mockDb = {
  collection: (name) => {
    if (name !== 'posts') return { findOne: async () => null };
    return {
      findOne: async (query) => (query && query._id ? { _id: query._id, status: 'published', slug: 's' } : null),
      insertOne: async (post) => {
        savedPosts.push(post);
        return { insertedId: new ObjectId() };
      },
      findOneAndUpdate: async (filter, update) => {
        updates.push(update.$set);
        return { _id: filter._id, ...update.$set };
      },
    };
  },
};

require.cache[dbPath] = {
  id: dbPath,
  filename: dbPath,
  loaded: true,
  exports: { getDB: () => mockDb },
};

const Post = require('../models/Post');

test('create defaults sponsored to false and the link setting to rel=sponsored', async () => {
  savedPosts.length = 0;
  await Post.create({ title: 'Normal', slug: 'normal', status: 'draft' });
  await Post.create({ title: 'Paid', slug: 'paid', status: 'draft', sponsored: true });
  await Post.create({ title: 'Paid, plain links', slug: 'paid-plain', status: 'draft', sponsored: true, sponsoredLinkRel: 'none' });
  await Post.create({ title: 'Bad value', slug: 'bad', status: 'draft', sponsored: 'yes', sponsoredLinkRel: 'dofollow' });

  assert.deepEqual(savedPosts.map((p) => [p.sponsored, p.sponsoredLinkRel]), [
    [false, 'sponsored'],
    [true, 'sponsored'],
    [true, 'none'],
    [false, 'sponsored'],
  ]);
});

test('update only touches the sponsored fields when they are sent', async () => {
  updates.length = 0;
  const id = new ObjectId().toString();
  await Post.update(id, { title: 'Edited' });
  await Post.update(id, { sponsored: true, sponsoredLinkRel: 'none' });

  assert.equal('sponsored' in updates[0], false);
  assert.equal('sponsoredLinkRel' in updates[0], false);
  assert.equal(updates[1].sponsored, true);
  assert.equal(updates[1].sponsoredLinkRel, 'none');
});
