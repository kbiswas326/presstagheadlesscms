import { fetchWithTenant } from '@/lib/fetchWithTenant';
import { buildPostUrl, buildPostUrlByStructure } from '@/lib/urlBuilder';

// RSS feed of the latest articles. The old site had one at /feed (and /rss),
// which readers, aggregators and Google still request; worker.js sends the
// other old feed addresses here.

const LIMIT = 50;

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

function rfc822(value) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toUTCString();
}

export async function GET(request) {
  const [config, data] = await Promise.all([
    fetchJson('/layout-config'),
    fetchJson(`/posts?status=published&excludeType=custompage&page=1&limit=${LIMIT}&lite=1&excludeSponsored=1`),
  ]);
  const baseUrl = resolveBaseUrl(config, request.url);
  const siteTitle = config?.branding?.siteTitle || 'PressTag';
  const siteDescription = config?.seo?.homeMetaDescription || config?.footer?.companyDescription || siteTitle;
  const preservePostUrls = Boolean(config?.seo?.preservePostUrls);
  const urlStructure = config?.seo?.postUrlStructure || '/{category}/{slug}';
  const posts = Array.isArray(data?.posts) ? data.posts : [];

  const items = posts
    .map((post) => {
      const path = preservePostUrls ? buildPostUrl(post, urlStructure) : buildPostUrlByStructure(post, urlStructure);
      if (!path || !post?.title) return '';
      const link = new URL(path, baseUrl).toString();
      const date = rfc822(post.publishedAt || post.createdAt);
      const category = Array.isArray(post.categories) ? post.categories[0] : null;
      const categoryName = typeof category === 'string' ? '' : (category?.name || category?.title || '');
      return [
        '<item>',
        `<title>${xmlEscape(post.title)}</title>`,
        `<link>${xmlEscape(link)}</link>`,
        `<guid isPermaLink="true">${xmlEscape(link)}</guid>`,
        date ? `<pubDate>${date}</pubDate>` : '',
        categoryName ? `<category>${xmlEscape(categoryName)}</category>` : '',
        post.summary ? `<description>${xmlEscape(post.summary)}</description>` : '',
        '</item>',
      ].join('');
    })
    .filter(Boolean);

  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '<channel>',
    `<title>${xmlEscape(siteTitle)}</title>`,
    `<link>${xmlEscape(`${baseUrl}/`)}</link>`,
    `<description>${xmlEscape(siteDescription)}</description>`,
    `<atom:link href="${xmlEscape(`${baseUrl}/feed`)}" rel="self" type="application/rss+xml"/>`,
    ...items,
    '</channel>',
    '</rss>',
  ].join('');

  return new Response(body, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=3600',
    },
  });
}
