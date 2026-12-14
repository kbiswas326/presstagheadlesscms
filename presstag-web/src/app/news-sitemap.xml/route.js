import { fetchWithTenant } from '@/lib/fetchWithTenant';
import { buildPostUrl, buildPostUrlByStructure } from '@/lib/urlBuilder';

// Google News sitemap: articles published in the last 48 hours (Google reads
// no older ones from a news sitemap). Sponsored posts and web stories stay out.
// robots.txt points to it.

const WINDOW_MS = 48 * 60 * 60 * 1000;
const LIMIT = 200;
const MAX_URLS = 1000;

const xmlEscape = (value) =>
  String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

async function fetchJson(path) {
  try {
    const res = await fetchWithTenant(path, { next: { revalidate: 300 } });
    if (res.ok) return res.json();
  } catch {}
  return null;
}

function resolveBaseUrl(config, requestUrl) {
  const raw = String(config?.branding?.siteUrl || process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL || '').trim();
  try {
    if (raw) return new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).origin;
  } catch {}
  return new URL(requestUrl).origin;
}

const isWebStory = (post) => /web[\s_-]?story|^story$/i.test(String(post?.type || '').trim());

export async function GET(request) {
  const [config, data] = await Promise.all([
    fetchJson('/layout-config'),
    fetchJson(`/posts?status=published&excludeType=custompage&page=1&limit=${LIMIT}&lite=1&excludeSponsored=1`),
  ]);
  const baseUrl = resolveBaseUrl(config, request.url);
  const publication = String(config?.branding?.siteTitle || '').trim() || new URL(baseUrl).hostname;
  const preservePostUrls = Boolean(config?.seo?.preservePostUrls);
  const urlStructure = config?.seo?.postUrlStructure || '/{category}/{slug}';
  const since = Date.now() - WINDOW_MS;

  const seen = new Set();
  const entries = [];
  for (const post of Array.isArray(data?.posts) ? data.posts : []) {
    if (entries.length >= MAX_URLS) break;
    if (!post?.title || post?.sponsored === true || isWebStory(post)) continue;
    const published = new Date(post.publishedAt || post.createdAt);
    if (Number.isNaN(published.getTime()) || published.getTime() < since || published.getTime() > Date.now() + 5 * 60 * 1000) continue;
    const path = preservePostUrls ? buildPostUrl(post, urlStructure) : buildPostUrlByStructure(post, urlStructure);
    if (!path) continue;
    const loc = new URL(path, baseUrl).toString();
    if (seen.has(loc)) continue;
    seen.add(loc);
    entries.push([
      '<url>',
      `<loc>${xmlEscape(loc)}</loc>`,
      '<news:news>',
      '<news:publication>',
      `<news:name>${xmlEscape(publication)}</news:name>`,
      '<news:language>en</news:language>',
      '</news:publication>',
      `<news:publication_date>${published.toISOString()}</news:publication_date>`,
      `<news:title>${xmlEscape(String(post.title).trim())}</news:title>`,
      '</news:news>',
      '</url>',
    ].join(''));
  }

  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">',
    ...entries,
    '</urlset>',
  ].join('');

  return new Response(body, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=600',
    },
  });
}
