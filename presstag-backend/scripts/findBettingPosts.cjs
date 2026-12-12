// scripts/findBettingPosts.cjs
//
// READ-ONLY. Lists a tenant's published posts whose title, slug or content
// mention betting / casino / guest-post terms, so an editor can review them
// and tick "Sponsored post" where needed. It only runs find() and writes a
// CSV file on this computer; it never changes the database.
//
// Usage (from presstag-backend, with MONGO_URI in .env):
//   node scripts/findBettingPosts.cjs [tenantId] [output.csv]
//   node scripts/findBettingPosts.cjs sportzpoint ../betting-posts.csv
//
// Defaults: tenant "sportzpoint", output "betting-posts-<tenant>.csv" in the
// current folder.

const fs = require('fs');
const path = require('path');
const { MongoClient } = require('mongodb');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const TERMS = [
  'casino', 'betting', 'bettor', 'bookmaker', 'bet app', 'promo code',
  'melbet', '1win', 'mostbet', '4rabet', 'parimatch', 'dafabet', 'betvisa',
  'linebet', 'satbet', 'rajbet', 'royaljeet', 'jeeto88', 'lotus365',
  'khelo24bet', 'sbobet', 'aviator', 'iccwin', '11ic', 'guest post',
];

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Whole words only ("betting" but not "abetting"); a space in a term also
// matches a hyphen, so slugs like "bet-app" count.
const termSource = (t) => `\\b${escapeRe(t).replace(/ /g, '[\\s_-]+')}\\b`;
const TERM_RES = TERMS.map((t) => ({ term: t, re: new RegExp(termSource(t), 'i') }));
const ANY_SOURCE = TERMS.map(termSource).join('|');

const csvCell = (value) => {
  const s = value == null ? '' : String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

async function run() {
  const tenantId = String(process.argv[2] || 'sportzpoint').trim();
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(tenantId)) throw new Error(`Bad tenant id: ${tenantId}`);
  const outFile = path.resolve(process.argv[3] || `betting-posts-${tenantId}.csv`);
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not set (presstag-backend/.env)');

  const client = new MongoClient(process.env.MONGO_URI, {
    tls: true,
    family: 4,
    tlsAllowInvalidCertificates: true,
    readPreference: 'secondaryPreferred',
  });
  await client.connect();
  try {
    const db = client.db(tenantId);
    const any = { $regex: ANY_SOURCE, $options: 'i' };
    const cursor = db.collection('posts').find(
      { status: 'published', $or: [{ title: any }, { slug: any }, { content: any }] },
      { projection: { title: 1, slug: 1, content: 1, publishedAt: 1, originalUrl: 1, type: 1, categories: 1, primary_category: 1, sponsored: 1 } }
    ).sort({ publishedAt: -1 });

    const rows = [];
    const categoryIds = new Set();
    for await (const post of cursor) {
      const fields = [post.title, post.slug, post.content].map((v) => String(v || ''));
      const matched = TERM_RES.filter(({ re }) => fields.some((f) => re.test(f))).map(({ term }) => term);
      if (matched.length === 0) continue;
      const catId = (Array.isArray(post.primary_category) && post.primary_category[0]) || (Array.isArray(post.categories) && post.categories[0]) || null;
      if (catId) categoryIds.add(String(catId));
      rows.push({ post, catId: catId ? String(catId) : null, matched });
    }

    // Category slugs, only for building the post's address.
    const { ObjectId } = require('mongodb');
    const ids = [...categoryIds].filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id));
    const cats = ids.length
      ? await db.collection('categories').find({ _id: { $in: ids } }, { projection: { slug: 1 } }).toArray()
      : [];
    const slugById = new Map(cats.map((c) => [String(c._id), c.slug]));

    const lines = [['id', 'title', 'url_path', 'publishedAt', 'already_sponsored', 'matched_terms'].join(',')];
    for (const { post, catId, matched } of rows) {
      const urlPath = post.originalUrl || `/${slugById.get(catId) || 'general'}/${post.slug || post._id}`;
      const publishedAt = post.publishedAt ? new Date(post.publishedAt).toISOString() : '';
      lines.push([
        String(post._id), post.title || '', urlPath, publishedAt,
        post.sponsored === true ? 'yes' : 'no', matched.join('; '),
      ].map(csvCell).join(','));
    }
    fs.writeFileSync(outFile, `${lines.join('\n')}\n`, 'utf8');

    const termCounts = Object.fromEntries(TERMS.map((t) => [t, rows.filter((r) => r.matched.includes(t)).length]).filter(([, n]) => n > 0));
    console.log(JSON.stringify({ tenantId, matchedPosts: rows.length, outFile, termCounts }, null, 2));
  } finally {
    await client.close();
  }
}

run().catch((err) => {
  console.error(err.message || err);
  process.exitCode = 1;
});
