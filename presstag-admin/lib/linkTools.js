// Helpers for the editor's "Read Also" box and its tag and link suggestions.
// Everything here runs in the browser and uses only this site's own posts and tags.
'use client';

import { useEffect, useState } from 'react';
import { getLayoutConfig, posts as postsAPI } from './api';
import { buildPostUrl } from '../utils/buildPostUrl';

// ---------- site settings the links need ----------

let siteLinksCache = null;

export function useSiteLinks() {
  const [cfg, setCfg] = useState(siteLinksCache || { urlStructure: '/{category}/{slug}', preservePostUrls: false, tagPrefix: 'tag', origin: '' });
  useEffect(() => {
    if (siteLinksCache) return;
    let cancelled = false;
    getLayoutConfig()
      .then((data) => {
        const origin = String(data?.seo?.publicOrigin || data?.seo?.siteUrl || data?.branding?.siteUrl || '').trim().replace(/\/+$/, '');
        siteLinksCache = {
          urlStructure: data?.seo?.postUrlStructure || '/{category}/{slug}',
          preservePostUrls: Boolean(data?.seo?.preservePostUrls),
          tagPrefix: String(data?.seo?.tagPrefix || 'tag').trim() === 'tags' ? 'tags' : 'tag',
          origin,
        };
        if (!cancelled) setCfg(siteLinksCache);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);
  return cfg;
}

// The address of a post on the website, the same way the website builds it.
export function postPath(post, cfg) {
  if (!post) return '';
  const p = cfg?.preservePostUrls ? post : { ...post, originalUrl: '' };
  return buildPostUrl(p, cfg?.urlStructure || '/{category}/{slug}') || '';
}

export function tagPath(tag, cfg) {
  const slug = tag?.slug || '';
  return slug ? `/${cfg?.tagPrefix || 'tag'}/${slug}` : '';
}

export function absoluteUrl(path, cfg) {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  return cfg?.origin ? `${cfg.origin}${path}` : path;
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      return true;
    } catch {
      return false;
    }
  }
}

// ---------- posts ----------

export async function searchPosts({ search = '', tag = '', limit = 8 } = {}) {
  const res = await postsAPI.getByStatus('published', { page: 1, limit, search, tag, lite: true });
  const list = Array.isArray(res?.posts) ? res.posts : (Array.isArray(res?.data) ? res.data : []);
  return list.filter((p) => {
    const t = String(p?.type || '').toLowerCase();
    return p && p.title && t !== 'web story' && t !== 'web-story' && t !== 'story' && t !== 'custom-page' && t !== 'custom page';
  });
}

export function imageOf(post) {
  const img = post?.featuredImage || post?.banner_image || post?.image || null;
  if (!img) return '';
  if (typeof img === 'string') return img;
  return img.url || img.src || '';
}

// The short copy of a post kept in a Read Also link.
export function toReadAlsoItem(post, afterParagraph = 2) {
  const cats = (Array.isArray(post?.categories) ? post.categories : [])
    .filter((c) => c && typeof c === 'object' && c.slug)
    .slice(0, 1)
    .map((c) => ({ slug: c.slug, name: c.name || '' }));
  const image = imageOf(post);
  return {
    afterParagraph,
    post: {
      _id: String(post?._id || ''),
      slug: post?.slug || '',
      title: post?.title || '',
      excerpt: post?.summary || post?.excerpt || '',
      image: image ? { url: image, alt: post?.title || '' } : null,
      type: post?.type || 'article',
      originalUrl: post?.originalUrl || null,
      categories: cats,
      author: post?.author?.slug ? { slug: post.author.slug } : null,
      publishedAt: post?.publishedAt || null,
    },
  };
}

// ---------- text matching ----------

export function stripHtml(html) {
  return String(html || '')
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#39;|&rsquo;|&lsquo;/gi, "'")
    .replace(/&quot;|&ldquo;|&rdquo;/gi, '"');
}

// Lower case, letters and digits only, single spaces.
export function normalizeWords(text) {
  return String(text || '').toLowerCase().replace(/['’]s\b/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

const MAX_WORDS = 6;

// Every run of 1 to 6 words in the text, with how often it appears.
function phraseCounts(text) {
  const words = normalizeWords(text).split(' ').filter(Boolean);
  const counts = new Map();
  for (let i = 0; i < words.length; i += 1) {
    let phrase = '';
    for (let n = 0; n < MAX_WORDS && i + n < words.length; n += 1) {
      phrase = n ? `${phrase} ${words[i + n]}` : words[i];
      counts.set(phrase, (counts.get(phrase) || 0) + 1);
    }
  }
  return counts;
}

// Tags whose names appear in the text, most-mentioned first.
export function findTagMentions(text, availableTags) {
  const counts = phraseCounts(text);
  const seen = new Set();
  const out = [];
  (Array.isArray(availableTags) ? availableTags : []).forEach((tag) => {
    const key = normalizeWords(tag?.name);
    if (!key || key.length < 3 || /^\d+$/.test(key) || key.split(' ').length > MAX_WORDS) return;
    const count = counts.get(key);
    if (!count || seen.has(key)) return;
    seen.add(key);
    out.push({ tag, count, words: key.split(' ').length });
  });
  return out.sort((a, b) => (b.count - a.count) || (b.words - a.words) || String(a.tag.name).localeCompare(String(b.tag.name)));
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function phraseRegex(phrase) {
  const parts = normalizeWords(phrase).split(' ').filter(Boolean).map(escapeRe);
  if (!parts.length) return null;
  return new RegExp(`(?<![\\p{L}\\p{N}])${parts.join("[^\\p{L}\\p{N}]+")}(?![\\p{L}\\p{N}])`, 'iu');
}

// True when the phrase is already the text of a link in the article.
export function isPhraseLinked(html, phrase) {
  const re = phraseRegex(phrase);
  if (!re) return false;
  const links = String(html || '').match(/<a\b[^>]*>[\s\S]*?<\/a>/gi) || [];
  return links.some((a) => re.test(stripHtml(a)));
}

const SKIP_PARENTS = new Set(['A', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'FIGCAPTION', 'SCRIPT', 'STYLE', 'CODE', 'PRE', 'BLOCKQUOTE', 'BUTTON']);

// Puts a link on the first place the phrase appears in ordinary text (not in a
// heading, caption, quote or another link). Returns the new HTML, or null.
export function linkPhraseInHtml(html, phrase, href) {
  if (typeof window === 'undefined' || !href) return null;
  const re = phraseRegex(phrase);
  if (!re) return null;
  const doc = new DOMParser().parseFromString(`<div id="__root">${html || ''}</div>`, 'text/html');
  const root = doc.getElementById('__root');
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    let skip = false;
    for (let p = node.parentNode; p && p !== root; p = p.parentNode) {
      if (SKIP_PARENTS.has(p.nodeName) || p.classList?.contains('twitter-tweet') || p.classList?.contains('instagram-media')) { skip = true; break; }
    }
    if (!skip) {
      const m = re.exec(node.nodeValue || '');
      if (m) {
        const after = node.splitText(m.index);
        after.splitText(m[0].length);
        const a = doc.createElement('a');
        a.setAttribute('href', href);
        a.textContent = after.nodeValue;
        after.parentNode.replaceChild(a, after);
        return root.innerHTML;
      }
    }
    node = walker.nextNode();
  }
  return null;
}

// Paragraphs of the article's own text, as "After paragraph n" counts them:
// a <p> inside a table cell, a list, a quote or embed (<blockquote>) or a
// picture box (<figure>) is not one, and neither is an empty one. The website
// places Read Also links and paragraph ads by the same rule
// (presstag-web/src/lib/paragraphs.js), so keep the two the same.
const PARA_CONTAINERS = ['table', 'ul', 'ol', 'blockquote', 'figure'];
const PARA_TAG = /<(\/?)(p|table|ul|ol|blockquote|figure)\b[^>]*>/gi;

export function paragraphCount(html) {
  const src = String(html || '');
  const depth = {};
  let openAt = -1;
  let count = 0;
  let m;
  PARA_TAG.lastIndex = 0;
  while ((m = PARA_TAG.exec(src))) {
    const closing = m[1] === '/';
    const tag = m[2].toLowerCase();
    if (tag === 'p') {
      if (PARA_CONTAINERS.some((t) => depth[t] > 0)) continue;
      if (!closing) openAt = m.index + m[0].length;
      else if (openAt >= 0) {
        const inner = src.slice(openAt, m.index);
        if (/<(img|iframe|video|embed|object|svg)\b/i.test(inner)
          || inner.replace(/<[^>]*>/g, '').replace(/&nbsp;|&#160;|\u00a0/gi, '').trim() !== '') count += 1;
        openAt = -1;
      }
    } else {
      depth[tag] = Math.max(0, (depth[tag] || 0) + (closing ? -1 : 1));
    }
  }
  return count;
}
