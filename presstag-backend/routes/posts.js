/// routes/posts.js | This file defines the Express router for handling all post-related API endpoints in the PressTag backend. It includes routes for creating, reading, updating, and deleting posts, as well as fetching posts by slug and generating AI content. The router uses a helper function to populate related data (categories, tags, author) for each post. It also includes a stats endpoint to provide accurate counts of posts by status for the admin dashboard. The routes are protected with authentication middleware where necessary.
const express = require('express');
const router = express.Router();
const Post = require('../models/Post');
const LayoutConfig = require('../models/LayoutConfig');
const authMiddleware = require('../middleware/auth');
const { getDB } = require('../config/db');
const { ObjectId } = require('mongodb');
const { normalizeRole } = require('../middleware/requireRole');
const { generateKeyTakeaways, generateImageCaption } = require('../utils/ai');
const indexNow = require('../utils/indexNow');

// Tell IndexNow search engines about a saved post after answering the editor
// (off unless INDEXNOW_KEY is set; never fails the save).
const pingIndexNow = (db, tenantId, postId, options) => {
  if (!indexNow.indexNowKey()) return;
  setImmediate(() => { indexNow.notifyPost(db, tenantId, postId, options).catch(() => {}); });
};

/* =====================================================
   HELPERS
===================================================== */

function stripHtmlToText(input) {
  const html = String(input || '');
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Rejects a malformed sponsored / sponsoredLinkRel in a create or update body.
// Returns an error message, or null when the body is fine.
function validateSponsoredFields(body) {
  if (!body || typeof body !== 'object') return null;
  if (body.sponsored !== undefined && typeof body.sponsored !== 'boolean') {
    return 'sponsored must be true or false';
  }
  if (body.sponsoredLinkRel !== undefined && !Post.SPONSORED_LINK_RELS.includes(body.sponsoredLinkRel)) {
    return `sponsoredLinkRel must be one of: ${Post.SPONSORED_LINK_RELS.join(', ')}`;
  }
  return null;
}

const truthyParam = (value) => ['1', 'true', 'yes'].includes(String(value || '').toLowerCase().trim());

function isPostOwnedByUser(post, userId) {
  const uid = String(userId || '');
  if (!uid) return false;
  const author = post?.author && typeof post.author === 'object' ? (post.author._id || post.author.id) : post?.author;
  const primaryAuthor = post?.primaryAuthor && typeof post.primaryAuthor === 'object' ? (post.primaryAuthor._id || post.primaryAuthor.id) : post?.primaryAuthor;
  const authors = Array.isArray(post?.authors) ? post.authors : [];
  const matches = (value) => value != null && String(value) === uid;
  if (matches(author) || matches(primaryAuthor)) return true;
  for (const a of authors) {
    const id = a && typeof a === 'object' ? (a._id || a.id) : a;
    if (matches(id)) return true;
  }
  return false;
}

function getIstDateParts(date) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return { publishDate: null, publishTime: null };
  try {
    const dateParts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(d);
    const timeParts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(d);

    const y = dateParts.find((p) => p.type === 'year')?.value;
    const m = dateParts.find((p) => p.type === 'month')?.value;
    const day = dateParts.find((p) => p.type === 'day')?.value;
    const h = timeParts.find((p) => p.type === 'hour')?.value;
    const min = timeParts.find((p) => p.type === 'minute')?.value;
    if (!y || !m || !day || h == null || min == null) return { publishDate: null, publishTime: null };
    return { publishDate: `${y}-${m}-${day}`, publishTime: `${h}:${min}` };
  } catch {
    return { publishDate: null, publishTime: null };
  }
}

function buildPostUrlFromStructure(post, urlStructure = '/{category}/{slug}') {
  if (!post) return null;
  const structure = String(urlStructure || '/{category}/{slug}').trim() || '/{category}/{slug}';
  const cleanStructure = structure.startsWith('/') ? structure : `/${structure}`;

  const cleanType = String(post.type || '').toLowerCase().trim();
  const isWebStory = cleanType === 'web story' || cleanType === 'web-story' || cleanType === 'story';
  if (isWebStory) return `/web-stories/${post.slug || post._id}`;

  const category =
    post?.categories?.[0]?.slug ||
    post?.categories?.[0]?.name ||
    post?.primary_category?.[0]?.slug ||
    post?.primary_category?.[0]?.name ||
    'general';

  const slug = post.slug || post._id;
  const author = post?.author?.slug || post?.primaryAuthor?.slug || 'author';
  const date = new Date(post.publishedAt || post.publishDate || post.createdAt || Date.now());
  const year = date.getFullYear().toString();
  const month = String(date.getMonth() + 1).padStart(2, '0');

  return cleanStructure
    .replace('{category}', String(category))
    .replace('{slug}', String(slug))
    .replace('{author}', String(author))
    .replace('{year}', year)
    .replace('{month}', month);
}

// Helper: Populate categories, primary_category, tags, and author
async function populatePost(post, db) {
  if (!post) return null;

  const toObjectId = (value) => {
    if (!value) return null;
    if (value instanceof ObjectId) return value;
    if (typeof value === 'string' && ObjectId.isValid(value)) return new ObjectId(value);
    if (typeof value === 'object') {
      const candidate = value._id || value.id;
      if (candidate instanceof ObjectId) return candidate;
      if (typeof candidate === 'string' && ObjectId.isValid(candidate)) return new ObjectId(candidate);
    }
    return null;
  };

  const primaryCategoryIds = Array.isArray(post.primary_category)
    ? post.primary_category.map((v) => (v ? String(v._id || v) : '')).filter(Boolean)
    : post.primary_category
      ? [String(post.primary_category._id || post.primary_category)]
      : [];

  // categories
  let categories = [];
  const rawCategories = Array.isArray(post.categories) ? post.categories : [];
  if (rawCategories.length > 0) {
    const categoryIds = [];
    const categorySlugs = [];
    const categoryObjects = [];

    for (const c of rawCategories) {
      if (c && typeof c === 'object' && (c.name || c.slug) && !c._id) {
        categoryObjects.push(c);
        continue;
      }
      const oid = toObjectId(c);
      if (oid) {
        categoryIds.push(oid);
        continue;
      }
      if (typeof c === 'string') categorySlugs.push(c);
      else if (c && typeof c === 'object' && typeof c.slug === 'string') categorySlugs.push(c.slug);
    }

    const fetchedById = categoryIds.length > 0
      ? await db.collection('categories').find({ _id: { $in: categoryIds } }).toArray()
      : [];

    const fetchedBySlug = categorySlugs.length > 0
      ? await db.collection('categories').find({ slug: { $in: categorySlugs } }).toArray()
      : [];

    categories = [...fetchedById, ...fetchedBySlug];
    if (categories.length === 0 && categoryObjects.length > 0) categories = categoryObjects;
    if (categories.length === 0 && categorySlugs.length > 0) {
      categories = categorySlugs.map((slug) => ({ slug, name: slug }));
    }
  }

  let primaryCategory = null;
  const rawPrimary = Array.isArray(post.primary_category) ? post.primary_category[0] : post.primary_category;
  const primaryCategoryId = toObjectId(rawPrimary);
  if (primaryCategoryId) {
    primaryCategory = await db.collection('categories').findOne({ _id: primaryCategoryId });
  } else if (typeof rawPrimary === 'string') {
    primaryCategory = await db.collection('categories').findOne({ slug: rawPrimary });
  }

  if ((!categories || categories.length === 0) && primaryCategory) {
    categories = [primaryCategory];
  }

  if ((!categories || categories.length === 0) && post.category) {
    const categoryId = toObjectId(post.category);
    if (categoryId) {
      const c = await db.collection('categories').findOne({ _id: categoryId });
      if (c) categories = [c];
    } else if (typeof post.category === 'string') {
      const c = await db.collection('categories').findOne({ slug: post.category });
      if (c) categories = [c];
    }
  }

  // tags
  let tags = [];
  const rawTags = Array.isArray(post.tags) ? post.tags : [];
  if (rawTags.length > 0) {
    const tagIds = [];
    const tagSlugs = [];

    for (const t of rawTags) {
      const oid = toObjectId(t);
      if (oid) {
        tagIds.push(oid);
        continue;
      }
      if (typeof t === 'string') tagSlugs.push(t);
      else if (t && typeof t === 'object' && typeof t.slug === 'string') tagSlugs.push(t.slug);
    }

    const fetchedById = tagIds.length > 0
      ? await db.collection('tags').find({ _id: { $in: tagIds } }).toArray()
      : [];

    const fetchedBySlug = tagSlugs.length > 0
      ? await db.collection('tags').find({ slug: { $in: tagSlugs } }).toArray()
      : [];

    tags = [...fetchedById, ...fetchedBySlug];
    if (tags.length === 0 && tagSlugs.length > 0) {
      tags = tagSlugs.map((slug) => ({ slug, name: slug }));
    }
  }

  // author
  let author = null;
  const rawAuthor = post.author || post.authorId || post.userId || post.createdBy;
  if (rawAuthor) {
    const authorId = toObjectId(rawAuthor);

    if (authorId) {
      author = await db.collection('users')
        .findOne({ _id: authorId }, { projection: { password: 0 } });
    } else if (typeof rawAuthor === 'string') {
      author = await db.collection('users')
        .findOne({ slug: rawAuthor }, { projection: { password: 0 } });
    }
  }

  const rawAuthors = Array.isArray(post.authors) ? post.authors : [];
  const authorIds = rawAuthors.map((v) => toObjectId(v)).filter(Boolean);
  const authors = authorIds.length > 0
    ? await db.collection('users').find({ _id: { $in: authorIds } }, { projection: { password: 0 } }).toArray()
    : [];

  const primaryAuthorId = author ? String(author._id) : (rawAuthor ? String(rawAuthor._id || rawAuthor) : '');
  const authorById = new Map(authors.map((u) => [String(u._id), u]));
  const orderedAuthors = authorIds
    .map((id) => authorById.get(String(id)))
    .filter(Boolean);

  const mergedAuthors = orderedAuthors.length > 0
    ? (
        primaryAuthorId
          ? [
              ...(authorById.get(primaryAuthorId) ? [authorById.get(primaryAuthorId)] : (author ? [author] : [])),
              ...orderedAuthors.filter((u) => String(u._id) !== String(primaryAuthorId)),
            ]
          : orderedAuthors
      )
    : (author ? [author] : []);

  let editor = null;
  const rawEditor = post.editor || post.editorId;
  const editorId = rawEditor ? toObjectId(rawEditor) : null;
  if (rawEditor) {
    if (editorId) {
      editor = await db.collection('users').findOne({ _id: editorId }, { projection: { password: 0 } });
    }
  }

  if (editor && author && String(editor._id) === String(author._id)) editor = null;
  if (!editor && editorId && post.editorName) {
    editor = { _id: editorId, name: post.editorName };
  }

  if (primaryCategory && Array.isArray(categories) && categories.length > 0) {
    const primaryId = String(primaryCategory._id);
    categories = [
      primaryCategory,
      ...categories.filter((c) => String(c?._id) !== primaryId),
    ];
  }

  return {
    ...post,
    categories,
    tags,
    primary_category: primaryCategoryIds,
    author: author || post.author,
    authors: mergedAuthors,
    editor: editor || post.editor,
  };
}

/* =====================================================
   ROUTES
===================================================== */

router.get('/__debug/raw/:id', async (req, res) => {
  if (process.env.NODE_ENV === 'production') return res.status(404).end();
  try {
    const db = getDB(req.tenantId);
    const post = await db.collection('posts').findOne({ _id: new ObjectId(req.params.id) });
    if (!post) return res.status(404).json({ error: 'Post not found' });
    res.json({
      _id: post._id,
      slug: post.slug,
      categories: post.categories,
      primary_category: post.primary_category,
      category: post.category,
      author: post.author,
      authorName: post.authorName,
      tags: post.tags,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET post by slug
router.get('/slug/:slug', async (req, res) => {
  try {
    const db = getDB(req.tenantId);
    // A few slugs exist twice (old imports). Serve the most recently edited one,
    // the copy the admin edits, not whichever the database happens to return first.
    const post = await db.collection('posts').findOne(
      { slug: req.params.slug, status: 'published' },
      { sort: { updatedAt: -1, _id: -1 } }
    );
    if (!post) return res.status(404).json({ message: 'Post not found' });
    const populated = await populatePost(post, db);
    res.json(populated || post);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET POSTS (LIST) - FIXED WITH FULL COUNTS + PAGINATION
router.get('/', async (req, res) => {
  try {
    const { 
      status, type, author, category, tag, 
      page = 1, limit = 20, sort, search, previousSlug, lite, excludeType, homepage,
      excludeSponsored, includeSponsored
    } = req.query;

    const db = getDB(req.tenantId);
    const pageNum = parseInt(page, 10) || 1;
    const limitNum = parseInt(limit, 10) || 20;
    const skip = (pageNum - 1) * limitNum;
    const liteMode = ['1', 'true', 'yes'].includes(String(lite || '').toLowerCase().trim());

    const query = {};
    const and = [];
    const isHomepageList = truthyParam(homepage);
    if (isHomepageList) {
      query.excludeFromHomepage = { $ne: true };
    }
    // Sponsored posts stay out of the homepage and Trending unless the caller
    // asks for them (includeSponsored=1); any other list can drop them with
    // excludeSponsored=1 (feed, sitemap, sitewide widgets). Plain lists, such
    // as the admin's and category pages, still include them.
    const dropSponsored = truthyParam(excludeSponsored) ||
      ((isHomepageList || sort === 'trending') && !truthyParam(includeSponsored));
    if (dropSponsored) {
      query.sponsored = { $ne: true };
    }
    if (status && status !== 'All') query.status = status;
    if (type && type !== 'All') {
      const rawType = String(type || '');
      const normalizedType = rawType.toLowerCase().trim();
      const typeVariantsByCanonical = {
        article: ['article', 'Article'],
        video: ['video', 'Video'],
        'photo-gallery': ['photo-gallery', 'photo gallery', 'Photo Gallery', 'photoGallery', 'photo_gallery'],
        'web-story': ['web-story', 'web story', 'Web Story', 'webStory', 'WebStory', 'story', 'Story'],
        'live-blog': ['live-blog', 'live blog', 'Live Blog', 'LiveBlog', 'liveblog'],
        custompage: ['custompage', 'custom-page', 'custom page', 'CustomPage', 'Custom Page', 'customPage'],
      };
      const variants = typeVariantsByCanonical[normalizedType];
      query.type = variants ? { $in: variants } : rawType;
    }
    if (excludeType && excludeType !== 'All') {
      const rawExclude = String(excludeType || '');
      const normalizedExclude = rawExclude.toLowerCase().trim();
      const typeVariantsByCanonical = {
        article: ['article', 'Article'],
        video: ['video', 'Video'],
        'photo-gallery': ['photo-gallery', 'photo gallery', 'Photo Gallery', 'photoGallery', 'photo_gallery'],
        'web-story': ['web-story', 'web story', 'Web Story', 'webStory', 'WebStory', 'story', 'Story'],
        'live-blog': ['live-blog', 'live blog', 'Live Blog', 'LiveBlog', 'liveblog'],
        custompage: ['custompage', 'custom-page', 'custom page', 'CustomPage', 'Custom Page', 'customPage'],
      };
      const variants = typeVariantsByCanonical[normalizedExclude] || [rawExclude];
      if (query.type) {
        and.push({ type: { $nin: variants } });
      } else {
        query.type = { $nin: variants };
      }
    }
    if (search) {
      const escapedSearch = String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.title = { $regex: escapedSearch, $options: 'i' };
    }
    if (previousSlug && typeof previousSlug === 'string' && previousSlug.trim()) {
      query.previousSlugs = previousSlug.trim();
    }
    if (author && author !== 'All') {
      const authorRaw = String(author || '').trim();
      const authorValue = authorRaw.replace(/^#/, '').toLowerCase();
      let authorId = null;
      if (ObjectId.isValid(authorValue)) {
        authorId = new ObjectId(authorValue);
      } else if (authorValue) {
        const bySlug =
          await db.collection('users').findOne({ slug: authorValue }, { projection: { _id: 1 } }) ||
          await db.collection('users').findOne({ slug: authorRaw }, { projection: { _id: 1 } });
        if (bySlug?._id) authorId = bySlug._id;
        if (!authorId) {
          const byName = await db.collection('users').findOne(
            { name: { $regex: `^${authorRaw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' } },
            { projection: { _id: 1 } }
          );
          if (byName?._id) authorId = byName._id;
        }
      }
      if (authorId) {
        and.push({ $or: [{ author: authorId }, { authors: authorId }] });
      }
    }

    // Category filter
    if (category && category !== 'All') {
      const categoryValueRaw = String(category).trim();
      const categoryValue = categoryValueRaw.replace(/^#/, '').trim();
      let categoryId = null;
      if (ObjectId.isValid(categoryValue)) {
        categoryId = new ObjectId(categoryValue);
      } else if (categoryValue) {
        const escaped = categoryValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const catObj =
          await db.collection('categories').findOne({ slug: { $regex: `^${escaped}$`, $options: 'i' } }, { projection: { _id: 1 } }) ||
          await db.collection('categories').findOne({ name: { $regex: `^${escaped}$`, $options: 'i' } }, { projection: { _id: 1 } });
        if (catObj?._id) categoryId = catObj._id;
      }
      if (categoryId) {
        and.push({ $or: [{ categories: categoryId }, { primary_category: categoryId }] });
      }
    }

    if (tag && tag !== 'All') {
      const tagValueRaw = String(tag).trim();
      const tagValue = tagValueRaw.replace(/^#/, '').trim();
      let tagId = null;
      if (ObjectId.isValid(tagValue)) {
        tagId = new ObjectId(tagValue);
      } else if (tagValue) {
        const escaped = tagValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const tagObj =
          await db.collection('tags').findOne({ slug: { $regex: `^${escaped}$`, $options: 'i' } }, { projection: { _id: 1 } }) ||
          await db.collection('tags').findOne({ name: { $regex: `^${escaped}$`, $options: 'i' } }, { projection: { _id: 1 } });
        if (tagObj?._id) tagId = tagObj._id;
      }
      if (!tagId) {
        return res.json({
          posts: [],
          pagination: {
            total: 0,
            page: pageNum,
            limit: limitNum,
            totalPages: 0,
            hasNext: false,
            hasPrev: pageNum > 1
          }
        });
      }
      and.push({ tags: tagId });
    }

    if (and.length > 0) query.$and = and;

    // Sort
    let sortConfig = { publishedAt: -1, createdAt: -1 };
    if (sort === 'trending') sortConfig = { views: -1 };

    // ✅ 1. Get accurate total count for the SPECIFIC query (Crucial for 14k+ articles)
    // Started now, awaited together with the list below, so the count and the
    // list run at the same time instead of one after the other.
    const totalPromise = db.collection('posts').countDocuments(query);

    const pipeline = [
      { $match: query },
      { $sort: sortConfig },
      { $skip: skip },
      { $limit: limitNum },
    ];

    // Lite mode drops the heavy fields after paging, so only this page's posts
    // are touched. wordCount is worked out in the database, so lists can show
    // it without downloading the whole article body.
    if (liteMode) {
      pipeline.push(
        {
          $addFields: {
            wordCount: {
              $cond: [
                { $eq: [{ $type: '$content' }, 'string'] },
                { $size: { $split: ['$content', ' '] } },
                null,
              ],
            },
          },
        },
        {
          $project: {
            content: 0,
            excerpt: 0,
            images: 0,
            stories: 0,
            liveUpdates: 0,
            seo: 0,
          },
        }
      );
    }

    pipeline.push(
      { $lookup: { from: 'categories', localField: 'categories', foreignField: '_id', as: 'categoriesPop' } },
      { $lookup: { from: 'categories', localField: 'primary_category', foreignField: '_id', as: 'primaryCategoryPop' } },
      { $lookup: { from: 'tags', localField: 'tags', foreignField: '_id', as: 'tagsPop' } },
      { $lookup: { from: 'users', localField: 'author', foreignField: '_id', as: 'authorPop' } },
      { $lookup: { from: 'users', localField: 'authors', foreignField: '_id', as: 'authorsPop' } },
      { $lookup: { from: 'users', localField: 'editor', foreignField: '_id', as: 'editorPop' } },
      {
        $addFields: {
          categories: {
            $cond: [
              { $gt: [{ $size: '$categoriesPop' }, 0] },
              {
                $filter: {
                  input: {
                    $map: {
                      input: '$categories',
                      as: 'cid',
                      in: {
                        $arrayElemAt: [
                          {
                            $filter: {
                              input: '$categoriesPop',
                              as: 'c',
                              cond: { $eq: ['$$c._id', '$$cid'] },
                            },
                          },
                          0,
                        ],
                      },
                    },
                  },
                  as: 'c',
                  cond: { $ne: ['$$c', null] },
                },
              },
              '$primaryCategoryPop',
            ],
          },
          tags: '$tagsPop',
          author: { $arrayElemAt: ['$authorPop', 0] },
          authors: {
            $cond: [
              { $gt: [{ $size: '$authorsPop' }, 0] },
              {
                $filter: {
                  input: {
                    $map: {
                      input: '$authors',
                      as: 'aid',
                      in: {
                        $arrayElemAt: [
                          {
                            $filter: {
                              input: '$authorsPop',
                              as: 'a',
                              cond: { $eq: ['$$a._id', '$$aid'] },
                            },
                          },
                          0,
                        ],
                      },
                    },
                  },
                  as: 'a',
                  cond: { $ne: ['$$a', null] },
                },
              },
              [],
            ],
          },
          editor: {
            $cond: [
              {
                $and: [
                  { $gt: [{ $size: '$editorPop' }, 0] },
                  { $gt: [{ $size: '$authorPop' }, 0] },
                  { $eq: [{ $arrayElemAt: ['$editorPop._id', 0] }, { $arrayElemAt: ['$authorPop._id', 0] }] },
                ],
              },
              null,
              { $arrayElemAt: ['$editorPop', 0] },
            ],
          },
        },
      },
      { $project: { categoriesPop: 0, primaryCategoryPop: 0, tagsPop: 0, authorPop: 0, authorsPop: 0, editorPop: 0, 'author.password': 0, 'authors.password': 0, 'editor.password': 0 } },
    );

    const [total, postsWithRelations] = await Promise.all([
      totalPromise,
      db.collection('posts').aggregate(pipeline).toArray(),
    ]);

    res.json({
      posts: postsWithRelations.filter(Boolean),
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum),
        hasNext: pageNum * limitNum < total,
        hasPrev: pageNum > 1
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// DASHBOARD STATS - Accurate counts for Admin Dashboard
router.get('/stats', async (req, res) => {
  try {
    const db = getDB(req.tenantId);
    const [total, published, pending, drafts, archived] = await Promise.all([
      db.collection('posts').countDocuments({}),
      db.collection('posts').countDocuments({ status: 'published' }),
      db.collection('posts').countDocuments({ status: 'pending' }),
      db.collection('posts').countDocuments({ status: 'draft' }),
      db.collection('posts').countDocuments({ status: 'archived' })
    ]);

    res.json({
      totalArticles: total, // Correctly shows 14646 for SportzPoint
      published,
      pending,
      drafts,
      archived: archived || 0
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/insights', authMiddleware, async (req, res) => {
  try {
    const daysRaw = Number(req.query.days || 7);
    const days = daysRaw === 30 ? 30 : 7;
    const db = getDB(req.tenantId);

    const now = new Date();
    const start = new Date(now);
    start.setDate(start.getDate() - days);
    const prevStart = new Date(now);
    prevStart.setDate(prevStart.getDate() - days * 2);

    const pipelineBase = [
      { $match: { status: 'published' } },
      {
        $addFields: {
          publishedAtEffective: {
            $ifNull: [
              '$publishedAt',
              {
                $cond: [
                  {
                    $and: [
                      { $ne: ['$publishDate', null] },
                      { $ne: ['$publishDate', ''] },
                    ],
                  },
                  {
                    $dateFromString: {
                      dateString: {
                        $concat: [
                          '$publishDate',
                          'T',
                          { $ifNull: ['$publishTime', '00:00'] },
                          ':00.000Z',
                        ],
                      },
                    },
                  },
                  { $ifNull: ['$updatedAt', '$createdAt'] },
                ],
              },
            ],
          },
        },
      },
    ];

    const [result] = await db.collection('posts').aggregate([
      ...pipelineBase,
      {
        $facet: {
          counts: [
            {
              $group: {
                _id: null,
                current: {
                  $sum: {
                    $cond: [{ $gte: ['$publishedAtEffective', start] }, 1, 0],
                  },
                },
                previous: {
                  $sum: {
                    $cond: [
                      {
                        $and: [
                          { $gte: ['$publishedAtEffective', prevStart] },
                          { $lt: ['$publishedAtEffective', start] },
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
              },
            },
          ],
          topAuthor: [
            { $match: { publishedAtEffective: { $gte: start } } },
            { $group: { _id: '$author', count: { $sum: 1 }, authorName: { $first: '$authorName' } } },
            { $sort: { count: -1 } },
            { $limit: 1 },
            { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'author' } },
            { $addFields: { author: { $arrayElemAt: ['$author', 0] } } },
            {
              $project: {
                _id: 0,
                count: 1,
                id: '$_id',
                name: { $ifNull: ['$author.name', '$authorName'] },
                slug: '$author.slug',
              },
            },
          ],
          topCategory: [
            { $match: { publishedAtEffective: { $gte: start } } },
            {
              $addFields: {
                categoryIds: {
                  $cond: [
                    { $gt: [{ $size: { $ifNull: ['$categories', []] } }, 0] },
                    '$categories',
                    {
                      $cond: [
                        { $isArray: '$primary_category' },
                        '$primary_category',
                        {
                          $cond: [{ $ne: ['$primary_category', null] }, ['$primary_category'], []],
                        },
                      ],
                    },
                  ],
                },
              },
            },
            { $unwind: '$categoryIds' },
            { $group: { _id: '$categoryIds', count: { $sum: 1 } } },
            { $sort: { count: -1 } },
            { $limit: 1 },
            { $lookup: { from: 'categories', localField: '_id', foreignField: '_id', as: 'cat' } },
            { $addFields: { cat: { $arrayElemAt: ['$cat', 0] } } },
            {
              $project: {
                _id: 0,
                count: 1,
                id: '$_id',
                name: { $ifNull: ['$cat.name', { $toString: '$_id' }] },
                slug: '$cat.slug',
              },
            },
          ],
        },
      },
      {
        $project: {
          counts: { $arrayElemAt: ['$counts', 0] },
          topAuthor: { $arrayElemAt: ['$topAuthor', 0] },
          topCategory: { $arrayElemAt: ['$topCategory', 0] },
        },
      },
    ]).toArray();

    const current = Number(result?.counts?.current || 0);
    const previous = Number(result?.counts?.previous || 0);
    const delta = current - previous;
    const deltaPct = previous > 0 ? (delta / previous) * 100 : null;

    res.json({
      days,
      range: { start, end: now },
      published: {
        current,
        previous,
        delta,
        deltaPct,
      },
      topAuthor: result?.topAuthor || null,
      topCategory: result?.topCategory || null,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/* =====================================================
   ARCHIVED POSTS (taken off the site, kept in the database)
   Archiving never changes publishedAt, so a restored post goes back with
   its original date instead of looking like a new story.
===================================================== */

const canManageArchive = (req) => {
  const role = normalizeRole(req.user?.role);
  return role === 'admin' || role === 'editor';
};

// LIST ARCHIVED: ?search= matches title, slug or a post id; ?page= &limit=
router.get('/archived', authMiddleware, async (req, res) => {
  try {
    if (!canManageArchive(req)) return res.status(403).json({ error: 'Only admins and editors can see archived posts' });
    const db = getDB(req.tenantId);
    const pageNum = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const query = { status: 'archived' };
    const search = String(req.query.search || '').trim().slice(0, 200);
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const or = [
        { title: { $regex: escaped, $options: 'i' } },
        { slug: { $regex: escaped, $options: 'i' } },
      ];
      if (ObjectId.isValid(search)) or.push({ _id: new ObjectId(search) });
      query.$or = or;
    }
    const [total, list] = await Promise.all([
      db.collection('posts').countDocuments(query),
      db.collection('posts')
        .find(query, { projection: { title: 1, slug: 1, type: 1, publishedAt: 1, updatedAt: 1, archivedAt: 1, archivedFrom: 1, sponsored: 1, sponsoredLinkRel: 1, originalUrl: 1, authorName: 1, categories: 1 } })
        .sort({ archivedAt: -1, publishedAt: -1, _id: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .toArray(),
    ]);
    const catIds = [...new Set(list.map((p) => (Array.isArray(p.categories) ? p.categories[0] : null)).filter(Boolean).map(String))]
      .filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id));
    const cats = catIds.length
      ? await db.collection('categories').find({ _id: { $in: catIds } }, { projection: { name: 1, slug: 1 } }).toArray()
      : [];
    const catById = new Map(cats.map((c) => [String(c._id), c]));
    res.json({
      posts: list.map((p) => ({ ...p, categories: (Array.isArray(p.categories) ? p.categories : []).map((c) => catById.get(String(c))).filter(Boolean) })),
      pagination: { total, page: pageNum, limit: limitNum, totalPages: Math.ceil(total / limitNum), hasNext: pageNum * limitNum < total, hasPrev: pageNum > 1 },
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// RESTORE ARCHIVED: back to its status before archiving (published) with its
// original publishedAt. Marked sponsored with rel="sponsored" links unless
// the body says { "sponsored": false }.
router.post('/:id/restore', authMiddleware, async (req, res) => {
  try {
    if (!canManageArchive(req)) return res.status(403).json({ error: 'Only admins and editors can restore posts' });
    if (!ObjectId.isValid(req.params.id)) return res.status(400).json({ error: 'Invalid post ID' });
    const markSponsored = req.body?.sponsored !== false;
    const db = getDB(req.tenantId);
    const _id = new ObjectId(req.params.id);
    const post = await db.collection('posts').findOne({ _id }, { projection: { status: 1, publishedAt: 1, archivedFrom: 1 } });
    if (!post) return res.status(404).json({ error: 'Post not found' });
    if (post.status !== 'archived') return res.status(409).json({ error: 'This post is not archived' });

    const from = post.archivedFrom && typeof post.archivedFrom === 'object' ? post.archivedFrom : {};
    const set = { status: typeof from.status === 'string' && from.status !== 'archived' ? from.status : 'published' };
    if (from.publishedAt) set.publishedAt = from.publishedAt;
    else if (!post.publishedAt) set.publishedAt = new Date();
    if (markSponsored) {
      set.sponsored = true;
      set.sponsoredLinkRel = 'sponsored';
    }
    const result = await db.collection('posts').findOneAndUpdate(
      { _id, status: 'archived' },
      { $set: set, $unset: { archivedAt: '', archivedBy: '', archivedFrom: '' } },
      { returnDocument: 'after', projection: { title: 1, slug: 1, status: 1, publishedAt: 1, sponsored: 1, sponsoredLinkRel: 1 } }
    );
    const restored = result && result.value !== undefined ? result.value : result;
    if (!restored) return res.status(409).json({ error: 'This post is not archived' });
    res.json(restored);
    pingIndexNow(db, req.tenantId, _id);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// CREATE POST
router.post('/', authMiddleware, async (req, res) => {
  try {
    const role = normalizeRole(req.user?.role);
    const now = new Date();
    const status = typeof req.body.status === 'string' ? req.body.status.toLowerCase().trim() : 'draft';
    const { notifySubscribers, notifyType, notifyTitle, notifyBody, notifyImage, notifyUrl, ...restBody } = (req.body && typeof req.body === 'object') ? req.body : {};
    if (role === 'writer') {
      if (status === 'published') return res.status(403).json({ error: 'Writers cannot publish posts' });
    }
    const hasExplicitAuthor =
      !!req.body.author ||
      !!req.body.primaryAuthor ||
      (Array.isArray(req.body.authors) && req.body.authors.length > 0);
    const payload = {
      ...restBody,
      ...(hasExplicitAuthor ? {} : { author: req.user._id }),
      status: role === 'writer' ? (status === 'pending' ? 'pending' : 'draft') : status,
      publishedAt: (role !== 'writer' && status === 'published') ? now : null,
    };
    if (role === 'writer') {
      payload.author = req.user._id;
      payload.primaryAuthor = req.user._id;
      delete payload.editor;
      delete payload.editorName;
    }
    const sponsoredError = validateSponsoredFields(payload);
    if (sponsoredError) return res.status(400).json({ error: sponsoredError });
    const post = await Post.create(payload, req.tenantId);
    const db = getDB(req.tenantId);
    let enrichedPost = await populatePost(post, db);
    try {
      const config = await LayoutConfig.get(req.tenantId);
      const preservePostUrls = Boolean(config?.seo?.preservePostUrls);
      if (preservePostUrls && status === 'published' && !enrichedPost?.originalUrl) {
        const urlStructure = config?.seo?.postUrlStructure || '/{category}/{slug}';
        const canonicalPath = buildPostUrlFromStructure(enrichedPost || post, urlStructure);
        if (canonicalPath) {
          await db.collection('posts').updateOne(
            { _id: post._id },
            { $set: { originalUrl: canonicalPath } }
          );
          enrichedPost = enrichedPost ? { ...enrichedPost, originalUrl: canonicalPath } : enrichedPost;
        }
      }
    } catch {}
    res.status(201).json(enrichedPost || post);
    if (String(payload.status || '').toLowerCase() === 'published') pingIndexNow(db, req.tenantId, post._id);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET POST BY ID
router.get('/:id', async (req, res) => {
  try {
    const db = getDB(req.tenantId);
    const query = ObjectId.isValid(req.params.id) ? { _id: new ObjectId(req.params.id) } : { slug: req.params.id };
    const post = await db.collection('posts').findOne(query);
    if (!post) return res.status(404).json({ error: 'Post not found' });
    const populated = await populatePost(post, db);
    res.json(populated || post);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// UPDATE POST
router.put('/:id', authMiddleware, async (req, res) => {
  try {
    const role = normalizeRole(req.user?.role);
    const db = getDB(req.tenantId);
    let targetId = req.params.id;
    if (!ObjectId.isValid(targetId)) {
      const found = await db.collection('posts').findOne({ slug: targetId });
      if (!found) return res.status(404).json({ error: 'Post not found' });
      targetId = found._id.toString();
    }
    const previous = await db.collection('posts').findOne({ _id: new ObjectId(targetId) });
    if (role === 'writer' && !isPostOwnedByUser(previous, req.user?._id)) {
      return res.status(403).json({ error: 'Writers can only edit their own posts' });
    }
    const prevStatus = String(previous?.status || '').toLowerCase();
    const indexNowPreviousUrl = await indexNow.currentUrl(db, req.tenantId, targetId);
    const prevUpdatesCount = Array.isArray(previous?.liveUpdates) ? previous.liveUpdates.length : 0;

    const { notifySubscribers, notifyType, notifyTitle, notifyBody, notifyImage, notifyUrl, ...restBody } = (req.body && typeof req.body === 'object') ? req.body : {};
    const desiredStatus = typeof restBody.status === 'string' ? restBody.status.toLowerCase().trim() : prevStatus;
    if (role === 'writer' && desiredStatus === 'published') {
      return res.status(403).json({ error: 'Writers cannot publish posts' });
    }
    const isExplicitPublishAction =
      desiredStatus === 'published' &&
      notifySubscribers === true &&
      (notifyType === 'post_published' || notifyType === 'live_update');

    const sponsoredError = validateSponsoredFields(restBody);
    if (sponsoredError) return res.status(400).json({ error: sponsoredError });
    const updateBody = { ...restBody };
    const previousPublishParts = previous?.publishedAt
      ? getIstDateParts(previous.publishedAt)
      : { publishDate: previous?.publishDate || null, publishTime: previous?.publishTime || null };
    const publishDateChanged =
      typeof restBody.publishDate === 'string' &&
      restBody.publishDate !== previousPublishParts.publishDate;
    const publishTimeChanged =
      typeof restBody.publishTime === 'string' &&
      restBody.publishTime !== previousPublishParts.publishTime;
    if (publishDateChanged || publishTimeChanged) {
      updateBody.publishDate = restBody.publishDate || previousPublishParts.publishDate;
      updateBody.publishTime = restBody.publishTime || previousPublishParts.publishTime;
      delete updateBody.publishedAt;
    }

    if (role === 'writer') {
      updateBody.status = desiredStatus === 'pending' ? 'pending' : 'draft';
      updateBody.author = req.user._id;
      updateBody.primaryAuthor = req.user._id;
      delete updateBody.editor;
      delete updateBody.editorName;
      delete updateBody.publishedAt;
    }
    // A post coming back from the archive keeps its original date.
    const keepsArchivedDate = prevStatus === 'archived' && Boolean(previous?.publishedAt);
    const shouldBumpPublishedAt =
      desiredStatus === 'published' &&
      isExplicitPublishAction &&
      !keepsArchivedDate;
    if (shouldBumpPublishedAt) {
      const now = new Date();
      const ist = getIstDateParts(now);
      updateBody.publishedAt = now;
      if (ist.publishDate) updateBody.publishDate = ist.publishDate;
      if (ist.publishTime) updateBody.publishTime = ist.publishTime;
    }

    const post = await Post.update(targetId, updateBody, req.tenantId);
    const enrichedPost = await populatePost(post, db);
    let next = enrichedPost || post;
    try {
      const config = await LayoutConfig.get(req.tenantId);
      const preservePostUrls = Boolean(config?.seo?.preservePostUrls);
      const nextStatus = String(next?.status || '').toLowerCase();
      if (preservePostUrls && nextStatus === 'published' && !next?.originalUrl) {
        const urlStructure = config?.seo?.postUrlStructure || '/{category}/{slug}';
        const canonicalPath = buildPostUrlFromStructure(next, urlStructure);
        if (canonicalPath) {
          await db.collection('posts').updateOne(
            { _id: new ObjectId(targetId) },
            { $set: { originalUrl: canonicalPath } }
          );
          next = { ...next, originalUrl: canonicalPath };
        }
      }
    } catch {}

    const nextStatus = String(next?.status || '').toLowerCase();
    const nextUpdatesCount = Array.isArray(next?.liveUpdates) ? next.liveUpdates.length : 0;
    const isLiveUpdatePublish =
      (notifySubscribers === true || isExplicitPublishAction) &&
      notifyType === 'live_update' &&
      nextStatus === 'published' &&
      String(next?.type || '').toLowerCase().includes('live') &&
      nextUpdatesCount > prevUpdatesCount;
    const shouldNotifyLiveUpdateAny =
      (notifySubscribers === true || isExplicitPublishAction) &&
      notifyType === 'live_update' &&
      nextStatus === 'published' &&
      String(next?.type || '').toLowerCase().includes('live');

    res.json(enrichedPost || post);
    pingIndexNow(db, req.tenantId, targetId, { wasPublished: prevStatus === 'published', previousUrl: indexNowPreviousUrl });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// PATCH STATUS
router.patch('/:id/status', authMiddleware, async (req, res) => {
  try {
    const role = normalizeRole(req.user?.role);
    if (role === 'writer') return res.status(403).json({ error: 'Writers cannot change post status directly' });
    const { status } = req.body;
    const db = getDB(req.tenantId);
    let targetId = req.params.id;
    if (!ObjectId.isValid(targetId)) {
      const found = await db.collection('posts').findOne({ slug: targetId });
      if (!found) return res.status(404).json({ error: 'Post not found' });
      targetId = found._id.toString();
    }
    const previous = await db.collection('posts').findOne({ _id: new ObjectId(targetId) });
    const prevStatus = String(previous?.status || '').toLowerCase();
    const nextStatus = typeof status === 'string' ? status.toLowerCase().trim() : prevStatus;
    const isStatusPublishTransition = prevStatus !== 'published' && nextStatus === 'published';

    const updateData = { status: nextStatus, updatedAt: new Date(), publishedAt: nextStatus === 'published' ? new Date() : null };
    // Publishing an archived post again keeps its original date.
    if (nextStatus === 'published' && prevStatus === 'archived' && previous?.publishedAt) {
      updateData.publishedAt = previous.publishedAt;
    }
    const updated = await Post.update(targetId, updateData, req.tenantId);
    res.json(updated);
    pingIndexNow(db, req.tenantId, targetId, { wasPublished: prevStatus === 'published' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE POST
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const role = normalizeRole(req.user?.role);
    if (role === 'writer') return res.status(403).json({ error: 'Writers cannot delete posts' });
    const db = getDB(req.tenantId);
    let targetId = req.params.id;
    if (!ObjectId.isValid(targetId)) {
      const found = await db.collection('posts').findOne({ slug: targetId });
      if (!found) return res.status(404).json({ error: 'Post not found' });
      targetId = found._id.toString();
    }
    const indexNowGoneUrl = await indexNow.currentUrl(db, req.tenantId, targetId);
    await Post.delete(targetId, req.tenantId);
    res.json({ message: 'Post deleted successfully' });
    if (indexNowGoneUrl) setImmediate(() => { indexNow.submitUrls([indexNowGoneUrl]).catch(() => {}); });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// AI GENERATION
router.post('/:id/generate-ai', async (req, res) => {
  try {
    const db = getDB(req.tenantId);
    const query = ObjectId.isValid(req.params.id) ? { _id: new ObjectId(req.params.id) } : { slug: req.params.id };
    const post = await db.collection('posts').findOne(query);
    if (!post) return res.status(404).json({ error: 'Post not found' });
    const pointers = await generateKeyTakeaways(post.content || post.title);
    if (pointers) await db.collection('posts').updateOne({ _id: post._id }, { $set: { ai_pointers: pointers } });
    res.json({ pointers });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
