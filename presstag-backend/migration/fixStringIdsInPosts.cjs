// Fix posts whose author/authors/editor/categories/primary_category/tags were
// saved as text instead of ObjectId (caused by publishing an edited copy of a
// post before the Post.update fix). Text ids don't match users/categories/tags,
// so the site shows the wrong author (e.g. "SportzPoint").
//
// Dry run (default, no writes):  node migration/fixStringIdsInPosts.cjs sportzpoint
// Apply the changes:             node migration/fixStringIdsInPosts.cjs sportzpoint --execute
require('dotenv').config();
const { MongoClient, ObjectId } = require('mongodb');

const ID_FIELDS = ['author', 'authors', 'editor', 'categories', 'primary_category', 'tags'];

const toId = (v) =>
  typeof v === 'string' && /^[a-f0-9]{24}$/i.test(v) ? new ObjectId(v) : v;

const fixValue = (v) => (Array.isArray(v) ? v.map(toId) : toId(v));

const hasTextId = (v) =>
  Array.isArray(v) ? v.some((x) => toId(x) !== x) : toId(v) !== v;

async function main() {
  const dbName = process.argv[2];
  const execute = process.argv.includes('--execute');
  if (!dbName) throw new Error('Usage: node migration/fixStringIdsInPosts.cjs <database> [--execute]');

  const client = new MongoClient(process.env.MONGO_URI, { family: 4 });
  await client.connect();

  try {
    const db = client.db(dbName);
    const query = {
      $or: ID_FIELDS.map((f) => ({
        $or: [{ [f]: { $type: 'string' } }, { [f]: { $elemMatch: { $type: 'string' } } }],
      })),
    };
    const posts = await db.collection('posts').find(query).toArray();
    console.log(`${execute ? 'EXECUTE' : 'DRY RUN'}: ${posts.length} posts with text ids in ${dbName}`);

    let changed = 0;
    for (const post of posts) {
      const $set = {};
      for (const f of ID_FIELDS) {
        if (post[f] !== undefined && hasTextId(post[f])) $set[f] = fixValue(post[f]);
      }
      const authorId = $set.author || post.author;
      if (authorId instanceof ObjectId) {
        const user = await db.collection('users').findOne({ _id: authorId }, { projection: { name: 1 } });
        if (user && user.name !== post.authorName) $set.authorName = user.name;
      }
      const editorId = $set.editor || post.editor;
      if (editorId instanceof ObjectId) {
        const user = await db.collection('users').findOne({ _id: editorId }, { projection: { name: 1 } });
        if (user && user.name !== post.editorName) $set.editorName = user.name;
      }
      if (!Object.keys($set).length) continue;

      console.log(`- ${post.slug}: ${Object.keys($set).join(', ')}${$set.authorName ? ` (author: ${$set.authorName})` : ''}`);
      if (execute) {
        // Only update if the post hasn't changed since we read it.
        const res = await db.collection('posts').updateOne(
          { _id: post._id, updatedAt: post.updatedAt },
          { $set }
        );
        if (res.modifiedCount !== 1) console.log('  skipped: post changed while running');
        else changed++;
      } else {
        changed++;
      }
    }
    console.log(`${execute ? 'Updated' : 'Would update'} ${changed} posts.`);
  } finally {
    await client.close();
  }
}

main().catch((e) => {
  console.error('ERROR:', e.message);
  process.exit(1);
});
