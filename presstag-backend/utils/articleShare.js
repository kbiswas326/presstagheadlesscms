// utils/articleShare.js
// Everything push, newsletter and social sharing need to know about a
// published article: its title, summary, picture and full public address.

const { ObjectId } = require('mongodb');
const LayoutConfig = require('../models/LayoutConfig');

const stripHtml = (html) =>
  String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

const clip = (text, max) => {
  const s = String(text || '').trim();
  if (s.length <= max) return s;
  return `${s.slice(0, max - 1).replace(/\s+\S*$/, '')}…`;
};

const toObjectId = (value) => {
  if (!value) return null;
  if (value instanceof ObjectId) return value;
  const raw = typeof value === 'object' ? value._id || value.id : value;
  if (raw instanceof ObjectId) return raw;
  return ObjectId.isValid(String(raw)) ? new ObjectId(String(raw)) : null;
};

const siteOrigin = (config) => {
  const raw = String(config?.branding?.siteUrl || process.env.PUBLIC_SITE_URL || '').trim();
  if (!raw) return '';
  try {
    return new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).origin;
  } catch {
    return '';
  }
};

// Same rules as the website's lib/urlBuilder.js, so links match the site.
const buildPath = (post, categorySlug, urlStructure) => {
  const original = String(post.originalUrl || '').trim();
  if (original) {
    if (/^https?:\/\//i.test(original)) {
      try { return new URL(original).pathname; } catch { /* fall through */ }
    }
    return original.startsWith('/') ? original : `/${original}`;
  }
  const type = String(post.type || '').toLowerCase().trim();
  if (type === 'web story' || type === 'web-story' || type === 'story') {
    return `/web-stories/${post.slug || post._id}`;
  }
  const structure = String(urlStructure || '/{category}/{slug}').trim() || '/{category}/{slug}';
  const date = new Date(post.publishedAt || post.publishDate || post.createdAt || Date.now());
  return (structure.startsWith('/') ? structure : `/${structure}`)
    .replace('{category}', categorySlug || 'general')
    .replace('{slug}', String(post.slug || post._id))
    .replace('{author}', 'author')
    .replace('{year}', String(date.getFullYear()))
    .replace('{month}', String(date.getMonth() + 1).padStart(2, '0'));
};

const imageUrl = (post, origin) => {
  const candidate = post?.featuredImage?.url || post?.featuredImage || post?.banner_image?.url || post?.banner_image || '';
  const value = String(typeof candidate === 'string' ? candidate : '').trim();
  if (!value || value.startsWith('data:')) return '';
  if (/^https?:\/\//i.test(value)) return value;
  if (!origin) return '';
  return `${origin}${value.startsWith('/') ? '' : '/'}${value}`;
};

// Returns null when the post doesn't exist. `published` says if it is live.
const loadArticle = async (db, tenantId, postId) => {
  const id = toObjectId(postId);
  const post = await db.collection('posts').findOne(id ? { _id: id } : { slug: String(postId || '') });
  if (!post) return null;

  const config = (await LayoutConfig.get(tenantId).catch(() => null)) || {};
  const origin = siteOrigin(config);

  const firstCategory = toObjectId((post.primary_category || [])[0]) || toObjectId((post.categories || [])[0]);
  let categorySlug = '';
  if (firstCategory) {
    const cat = await db.collection('categories').findOne({ _id: firstCategory }, { projection: { slug: 1 } });
    categorySlug = cat?.slug || '';
  }
  const path = buildPath(post, categorySlug, config?.seo?.postUrlStructure);
  const summary = clip(post.summary || post.excerpt || stripHtml(post.content), 300);

  return {
    post,
    id: String(post._id),
    published: String(post.status || '').toLowerCase() === 'published',
    title: String(post.title || '').trim(),
    summary,
    image: imageUrl(post, origin),
    path,
    url: origin ? `${origin}${path}` : path,
    siteOrigin: origin,
    siteName: String(config?.branding?.siteTitle || '').trim() || (origin ? new URL(origin).hostname : 'our site'),
    primaryColor: String(config?.branding?.primaryColor || '#111111'),
  };
};

// The site's address, name and colour, for emails that aren't about one post.
const loadSite = async (tenantId) => {
  const config = (await LayoutConfig.get(tenantId).catch(() => null)) || {};
  const origin = siteOrigin(config);
  return {
    siteOrigin: origin,
    siteName: String(config?.branding?.siteTitle || '').trim() || (origin ? new URL(origin).hostname : 'our site'),
    primaryColor: String(config?.branding?.primaryColor || '#111111'),
    logo: String(config?.branding?.logo || '').trim(),
  };
};

module.exports = { loadArticle, loadSite, clip, stripHtml, siteOrigin };
