import { fetchWithTenant } from '@/lib/fetchWithTenant';
import { buildPostUrl, buildPostUrlByStructure } from '@/lib/urlBuilder';
import { resolveSiteAssetUrl } from '@/lib/seo';
import { discoverImage } from '@/lib/discoverImage';

// Full-text RSS feed of the latest articles: the whole article body, its
// picture and its author, for feed readers, aggregators and Google. Sponsored
// posts stay out. The old site had one at /feed (and /rss), which readers still
// request; worker.js sends the other old feed addresses here.

const LIMIT = 30;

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

// Article body for <content:encoded>: no scripts, links and pictures made
// absolute, and safe inside CDATA.
function fullText(post, baseUrl) {
  let html = String(post?.content || '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/\s(href|src)=(["'])\/(?!\/)/gi, (_, attr, q) => ` ${attr}=${q}${baseUrl}/`);
  const video = String(post?.videoUrl || '').trim();
  if (/^https?:\/\//i.test(video)) {
    html += `<p><a href="${xmlEscape(video)}">Watch the video</a></p>`;
  }
  return html.replace(/]]>/g, ']]]]><![CDATA[>');
}

function authorNames(post) {
  const list = Array.isArray(post?.authors) && post.authors.length ? post.authors : [post?.author];
  return list
    .map((a) => String((a && typeof a === 'object' ? a.name : '') || '').trim())
    .filter(Boolean);
}

function imageOf(post, baseUrl) {
  const source = post?.featuredImage?.url || post?.featuredImage || post?.banner_image || '';
  const sized = discoverImage(source, '16x9', baseUrl);
  if (sized) return sized;
  const raw = resolveSiteAssetUrl(source);
  if (!raw) return null;
  try {
    const url = new URL(raw, baseUrl).toString();
    const ext = url.split('?')[0].split('.').pop().toLowerCase();
    const type = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif' }[ext] || 'image/jpeg';
    return { url, type };
  } catch {
    return null;
  }
}

function rfc822(value) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toUTCString();
}

export async function GET(request) {
  const [config, data] = await Promise.all([
    fetchJson('/layout-config'),
    fetchJson(`/posts?status=published&excludeType=custompage&page=1&limit=${LIMIT}&excludeSponsored=1`),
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
      if (!path || !post?.title || post?.sponsored === true) return '';
      const link = new URL(path, baseUrl).toString();
      const date = rfc822(post.publishedAt || post.createdAt);
      const category = Array.isArray(post.categories) ? post.categories[0] : null;
      const categoryName = typeof category === 'string' ? '' : (category?.name || category?.title || '');
      const image = imageOf(post, baseUrl);
      return [
        '<item>',
        `<title>${xmlEscape(post.title)}</title>`,
        `<link>${xmlEscape(link)}</link>`,
        `<guid isPermaLink="true">${xmlEscape(link)}</guid>`,
        date ? `<pubDate>${date}</pubDate>` : '',
        categoryName ? `<category>${xmlEscape(categoryName)}</category>` : '',
        ...authorNames(post).map((name) => `<dc:creator>${xmlEscape(name)}</dc:creator>`),
        post.summary ? `<description>${xmlEscape(post.summary)}</description>` : '',
        post.content ? `<content:encoded><![CDATA[${fullText(post, baseUrl)}]]></content:encoded>` : '',
        image ? `<enclosure url="${xmlEscape(image.url)}" length="0" type="${image.type}"/>` : '',
        image ? `<media:content url="${xmlEscape(image.url)}" medium="image" type="${image.type}"${image.width ? ` width="${image.width}" height="${image.height}"` : ''}/>` : '',
        '</item>',
      ].join('');
    })
    .filter(Boolean);

  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:media="http://search.yahoo.com/mrss/">',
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
