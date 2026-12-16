///web> src> app> [...slug]> page.js | Catch-all route for dynamic post URLs. Extracts the slug from the last URL segment and fetches the post from the backend. Renders the same layout as posts/[id]/page.js regardless of URL structure set in admin.
import React from 'react';
import Image from 'next/image';
import Link from '../../components/ArticleLink';
import { notFound, redirect, permanentRedirect } from 'next/navigation';
import { headers } from 'next/headers';
import { inter } from '../../lib/fonts';
import VideoPlayer from '../../components/VideoPlayer';
import LiveBlogViewer from '../../components/LiveBlogViewer';
import GalleryClient from '../../components/GalleryClient';
import { readAlsoOf } from '@/lib/readAlso';
import EmbedScripts from '../../components/EmbedScripts';
import AdSpot from '../../components/AdSpot';
import ArticleContent from '../../components/ArticleContent';
import SocialShareButtons from '../../components/SocialShareButtons';
import ArticleGridCard from '../../components/ArticleGridCard';
import HorizontalCard from '../../components/HorizontalCard';
import { getImageUrl, resolvePostImage } from '@/lib/imageHelper';
import { fetchWithTenant } from '@/lib/fetchWithTenant';
import { buildOpenGraphImage, resolveSiteAssetUrl } from '@/lib/seo';
import { discoverImage } from '@/lib/discoverImage';
import ArticleStructuredData from '../../components/ArticleStructuredData';
import SidebarDeferredClient from '../../components/SidebarDeferredClient';
import ThemeArticle from '../../themes/ThemeArticle';
import { formatPublishDateTime } from '../../util/timeFormat';
import { resolveTemplateId } from '@/lib/templates';
import { buildPageUrl, buildPageUrlByStructure, buildPostUrl, buildPostUrlByStructure, extractSlugFromUrl } from '@/lib/urlBuilder';
import StickyRail from '../../themes/StickyRail';
import SponsoredLabel from '../../components/SponsoredLabel';
import { publisherLogoOf } from '@/lib/organization';
import { markSponsoredLinks, sponsoredInternalHosts, SITE_MEDIA_HOSTS } from '@/lib/sponsoredLinks';
import FollowNewsletter from '../../themes/FollowNewsletter';

export const revalidate = 60;


function normalizePath(input) {
  const raw = String(input || '').trim();
  if (!raw) return '';
  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    try {
      return new URL(raw).pathname || '';
    } catch {
      return raw;
    }
  }
  return raw.startsWith('/') ? raw : `/${raw}`;
}

function isCustomPageType(type) {
  const t = String(type || '').toLowerCase().trim();
  return t === 'custompage' || t === 'custom-page' || t === 'custom page';
}

async function getPostBySlug(slug) {
  try {
    const res = await fetchWithTenant(`/posts/slug/${encodeURIComponent(String(slug))}`, { next: { revalidate: 30 } });
    if (res.ok) return res.json();
  } catch (e) { console.error(e); }
  return null;
}

// Old-site section pages that have no single new equivalent: send them home.
const LEGACY_LISTING_PATHS = new Set(['photos', 'gallery', 'author', 'authors', 'tag', 'tags', 'category', 'categories', 'topic', 'topics', 'latest', 'news', 'search']);

async function getCategoryBySlug(slug) {
  try {
    const res = await fetchWithTenant(`/categories/by-slug/${encodeURIComponent(String(slug))}`, { next: { revalidate: 3600 } });
    if (res.ok) return res.json();
  } catch {}
  return null;
}

async function getTagBySlug(slug) {
  try {
    const res = await fetchWithTenant(`/tags/by-slug/${encodeURIComponent(String(slug))}`, { next: { revalidate: 3600 } });
    if (res.ok) return res.json();
  } catch {}
  return null;
}

// Old-site topic pages (/topic/andre-agassi) are the new site's tag pages.
const LEGACY_TOPIC_PREFIXES = new Set(['topic', 'topics']);

// The old site showed a category at /cricket (and /cricket/news, /football/transfer-news);
// the new site shows it at /category/<slug>. Returns the new address, or '' if none.
// Old-site topic pages (/topic/x) go to the tag page, or home if there is no such tag.
async function legacySectionRedirect(slugParts, tagPrefix = 'tag') {
  const parts = slugParts.map((p) => {
    try { return decodeURIComponent(String(p)).toLowerCase(); } catch { return String(p).toLowerCase(); }
  });
  if (parts.length === 2 && LEGACY_TOPIC_PREFIXES.has(parts[0])) {
    const tag = await getTagBySlug(parts[1]);
    if (tag && (tag.slug || tag._id)) return `/${tagPrefix}/${encodeURIComponent(String(tag.slug || parts[1]))}`;
    return '/';
  }
  const candidates = [];
  if (parts.length === 1) candidates.push(parts[0]);
  if (parts.length === 2) {
    candidates.push(`${parts[0]}/${parts[1]}`);
    if (['news', 'latest', 'all'].includes(parts[1])) candidates.push(parts[0]);
  }
  for (const candidate of candidates) {
    const category = await getCategoryBySlug(candidate);
    if (category && (category.slug || category._id)) {
      return `/category/${encodeURIComponent(String(category.slug || candidate))}`;
    }
  }
  if (parts.length === 1 && LEGACY_LISTING_PATHS.has(parts[0])) return '/';
  return '';
}

// Clean up a slug the way the old site wrote them: lower case, only letters, digits
// and single hyphens. Turns "arsenal-vs-man-utd:-preview,-lineups" and slugs with a
// stray "\uFFFC" (object replacement character pasted from apps) into a real slug.
function cleanSlug(raw) {
  let s = String(raw || '');
  try { s = decodeURIComponent(s); } catch {}
  // Text decoded twice by the old site ("Ã¶" for "ö", "ï¿¼" for U+FFFC): undo it
  if (/[\u00c2-\u00ef][\u0080-\u00bf]/.test(s)) {
    try { s = decodeURIComponent(escape(s)); } catch {}
  }
  return s
    .replace(/\ufffc/g, '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
}

// Slugs to try when the address as written finds no post. Old multi-page articles
// (/football/some-article/2) and slugs with stray characters point at a real post.
function fallbackSlugs(slugParts) {
  const parts = slugParts.map((p) => String(p || '')).filter(Boolean);
  const tried = new Set([parts[parts.length - 1]]);
  const out = [];
  const add = (slug) => {
    const value = String(slug || '');
    if (!value || value.length < 3 || tried.has(value)) return;
    tried.add(value);
    out.push(value);
  };
  const last = parts[parts.length - 1] || '';
  const pageNumber = parts.length >= 2 && /^\d{1,3}$/.test(last);
  const base = pageNumber ? parts[parts.length - 2] : last;
  if (pageNumber) add(base);
  add(cleanSlug(base));
  return out.slice(0, 3);
}

async function getPostByPreviousSlug(slug) {
  try {
    const res = await fetchWithTenant(`/posts?status=published&limit=1&previousSlug=${encodeURIComponent(String(slug))}&lite=1`, { next: { revalidate: 300 } });
    if (res.ok) {
      const data = await res.json();
      const posts = Array.isArray(data) ? data : (data.posts || []);
      if (posts.length > 0) return posts[0];
    }
  } catch (e) { console.error(e); }
  return null;
}

async function ensureCategories(post) {
  if (!post) return post;
  if (Array.isArray(post.categories) && post.categories.length > 0) return post;
  const ids = Array.isArray(post.primary_category) ? post.primary_category : (post.primary_category ? [post.primary_category] : []);
  if (ids.length === 0) return post;
  try {
    const res = await fetchWithTenant('/categories', { cache: 'no-store' });
    if (!res.ok) return post;
    const data = await res.json();
    const cats = data.categories || data || [];
    const map = new Map(cats.map((c) => [String(c?._id), c]));
    const resolved = ids.map((id) => map.get(String(id))).filter(Boolean);
    if (resolved.length > 0) return { ...post, categories: resolved };
  } catch {}
  return post;
}

function isUserObject(value) {
  return !!(value && typeof value === 'object' && (value._id || value.id) && (value.name || value.slug || value.email));
}

async function ensurePeople(post) {
  if (!post) return post;

  const fetchPublicUser = async (id) => {
    if (!id) return null;
    const res = await fetchWithTenant(`/users/public/${id}`, { cache: 'no-store' });
    if (!res.ok) return null;
    return res.json();
  };

  const authorObj = isUserObject(post.author) ? post.author : null;
  const primaryAuthorId = authorObj?._id ? String(authorObj._id) : (typeof post.author === 'string' ? post.author : '');

  const rawAuthors = Array.isArray(post.authors) ? post.authors : [];
  const authorObjects = rawAuthors.filter(isUserObject);
  const authorIds = rawAuthors
    .map((v) => (typeof v === 'string' ? v : String(v?._id || v?.id || '')))
    .filter(Boolean);

  const idsToFetch = authorIds.filter((id) => !authorObjects.some((u) => String(u._id || u.id) === String(id)));
  const fetchedAuthors = idsToFetch.length > 0 ? (await Promise.all(idsToFetch.map(fetchPublicUser))).filter(Boolean) : [];

  let resolvedAuthors = [...authorObjects, ...fetchedAuthors];
  if (resolvedAuthors.length === 0 && authorObj) resolvedAuthors = [authorObj];

  if (primaryAuthorId) {
    const primary = resolvedAuthors.find((u) => String(u._id || u.id) === String(primaryAuthorId)) || authorObj;
    if (primary) {
      resolvedAuthors = [
        primary,
        ...resolvedAuthors.filter((u) => String(u._id || u.id) !== String(primaryAuthorId)),
      ];
    }
  }

  let resolvedEditor = isUserObject(post.editor) ? post.editor : null;
  const editorId = !resolvedEditor && typeof post.editor === 'string' ? post.editor : '';
  if (!resolvedEditor && editorId) {
    resolvedEditor = typeof post.editorName === 'string' && post.editorName.trim()
      ? { _id: editorId, name: post.editorName }
      : await fetchPublicUser(editorId);
  }

  if (resolvedEditor && primaryAuthorId && String(resolvedEditor._id || resolvedEditor.id) === String(primaryAuthorId)) {
    resolvedEditor = null;
  }

  return {
    ...post,
    authors: resolvedAuthors,
    editor: resolvedEditor,
  };
}

export async function generateMetadata({ params }) {
  const resolvedParams = await params;
  const slugParts = resolvedParams.slug;
  const lastSegment = slugParts[slugParts.length - 1];
  const [config, post] = await Promise.all([
    fetchWithTenant('/layout-config', { next: { revalidate: 60 } })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
    getPostBySlug(lastSegment),
  ]);
  let metadataBase;
  try {
    const siteUrlFromConfig = String(config?.branding?.siteUrl || '').trim();
    const explicit = String(process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL || '').trim();
    const inferred = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '';
    let base = siteUrlFromConfig || explicit || inferred;
    if (!base) {
      try {
        const h = await headers();
        const host = String(h.get('x-forwarded-host') || h.get('host') || '').trim();
        const proto = String(h.get('x-forwarded-proto') || 'https').trim() || 'https';
        if (host) base = `${proto}://${host}`;
      } catch {}
    }
    const normalizedBase = (() => {
      const v = String(base || '').trim();
      if (!v) return '';
      if (v.startsWith('http://') || v.startsWith('https://')) return v;
      if (v.startsWith('//')) return `https:${v}`;
      return `https://${v}`;
    })();
    metadataBase = new URL(normalizedBase || 'http://localhost:3000');
  } catch {}

  const preservePostUrls = Boolean(config?.seo?.preservePostUrls);
  const pageUrlStructure = config?.seo?.pageUrlStructure || '/{slug}';
  const pageSlug = extractSlugFromUrl(slugParts, pageUrlStructure);
  if (pageSlug) {
    const maybePage = pageSlug === lastSegment ? post : await getPostBySlug(pageSlug);
    if (isCustomPageType(maybePage?.type) && maybePage) {
      const siteTitle = config?.branding?.siteTitle || 'PressTag';
      const canonicalPath = preservePostUrls
        ? (buildPageUrl(maybePage, pageUrlStructure) || `/${encodeURIComponent(String(pageSlug))}`)
        : (buildPageUrlByStructure(maybePage, pageUrlStructure) || `/${encodeURIComponent(String(pageSlug))}`);
      const canonicalUrl = (() => {
        try {
          return metadataBase ? new URL(String(canonicalPath || '/'), metadataBase).toString() : String(canonicalPath || '/');
        } catch {
          return String(canonicalPath || '/');
        }
      })();
      const ogImage = resolveSiteAssetUrl(
        maybePage?.seo?.ogImage ||
        config?.seo?.defaultOgImage ||
        config?.branding?.fallbackImage ||
        config?.branding?.logo ||
        '/favicon.ico'
      );

      const title = maybePage.seo?.metaTitle || maybePage.title || siteTitle;
      const description =
        maybePage?.seo?.metaDescription ||
        maybePage?.summary ||
        (() => {
          const text = String(maybePage?.content || '')
            .replace(/<[^>]*>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
          if (!text) return '';
          return text.length > 200 ? `${text.slice(0, 197).trim()}...` : text;
        })();

      return {
        metadataBase,
        title,
        description,
        alternates: {
          canonical: canonicalUrl,
        },
        openGraph: {
          title,
          description,
          siteName: siteTitle,
          url: canonicalUrl,
          images: buildOpenGraphImage(ogImage),
          type: 'website',
        },
        twitter: {
          card: 'summary_large_image',
          title,
          description,
          images: ogImage ? [ogImage] : undefined,
        }
      };
    }
  }

  if (!post) return { title: 'Post Not Found' };

  const siteTitle = config?.branding?.siteTitle || 'PressTag';
  const urlStructure = config?.seo?.postUrlStructure || '/{category}/{slug}';
  const canonicalPath = isCustomPageType(post?.type)
    ? (
        preservePostUrls
          ? (buildPageUrl(post, pageUrlStructure) || `/${encodeURIComponent(String(post.slug || post._id))}`)
          : (buildPageUrlByStructure(post, pageUrlStructure) || `/${encodeURIComponent(String(post.slug || post._id))}`)
      )
    : (
        preservePostUrls
          ? (buildPostUrl(post, urlStructure) || `/posts/${encodeURIComponent(String(post.slug || post._id))}`)
          : (buildPostUrlByStructure(post, urlStructure) || `/posts/${encodeURIComponent(String(post.slug || post._id))}`)
      );
  const canonicalUrl = (() => {
    try {
      return metadataBase ? new URL(String(canonicalPath || '/'), metadataBase).toString() : String(canonicalPath || '/');
    } catch {
      return String(canonicalPath || '/');
    }
  })();
  // The article's own picture at 1200x675 (Discover's large-image size).
  // Absolute address: Next.js would squash the "//" of the source address
  // inside a relative one.
  const articleImage = discoverImage(
    post?.seo?.ogImage ||
    post?.featuredImage?.url ||
    post?.featuredImage ||
    post?.banner_image ||
    post?.coverImage,
    '16x9',
    metadataBase ? metadataBase.origin : ''
  );
  const ogImage = resolveSiteAssetUrl(
    post?.seo?.ogImage ||
    post?.featuredImage?.url ||
    post?.featuredImage ||
    post?.banner_image ||
    post?.coverImage ||
    config?.seo?.defaultOgImage ||
    config?.branding?.fallbackImage ||
    config?.branding?.logo ||
    '/favicon.ico'
  );

  const title = post.seo?.metaTitle || post.title;
  const liveType = String(post?.type || '').toLowerCase().trim();
  const isLive = liveType === 'live blog' || liveType === 'live-blog';
  const description =
    post?.seo?.metaDescription ||
    post?.summary ||
    (() => {
      const text = String(post?.content || '')
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (!text) return '';
      return text.length > 200 ? `${text.slice(0, 197).trim()}...` : text;
    })();

  return {
    metadataBase,
    other: isLive ? { 'x-live': '1' } : undefined,
    title,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title,
      description,
      siteName: siteTitle,
      url: canonicalUrl,
      images: articleImage ? [articleImage] : buildOpenGraphImage(ogImage),
      type: 'article',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: articleImage ? [articleImage.url] : (ogImage ? [ogImage] : undefined),
    }
  };
}

export default async function CatchAllPostPage({ params }) {
  const resolvedParams = await params;
  const slugParts = resolvedParams.slug;
  const lastSegment = slugParts[slugParts.length - 1];

  // Don't handle web-story URLs — they have their own route. The bare /web-stories
  // address (a listing on the old site) goes to the web stories category.
  if (slugParts[0] === 'web-stories') {
    if (slugParts.length === 1) {
      const target = await legacySectionRedirect(slugParts);
      if (target) permanentRedirect(target);
    }
    notFound();
  }
  const tagPrefixForLegacy = (cfg) => (String(cfg?.seo?.tagPrefix || 'tag').trim() === 'tags' ? 'tags' : 'tag');

  const [layoutConfig, initialPost] = await Promise.all([
    fetchWithTenant('/layout-config', { next: { revalidate: 60 } })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
    getPostBySlug(lastSegment),
  ]);

  const preservePostUrls = Boolean(layoutConfig?.seo?.preservePostUrls);
  const pageUrlStructure = layoutConfig?.seo?.pageUrlStructure || '/{slug}';
  const pageSlug = extractSlugFromUrl(slugParts, pageUrlStructure);
  if (pageSlug) {
    const maybePage = pageSlug === lastSegment ? initialPost : await getPostBySlug(pageSlug);
    if (isCustomPageType(maybePage?.type) && maybePage) {
      const canonicalPath = preservePostUrls
        ? buildPageUrl(maybePage, pageUrlStructure)
        : buildPageUrlByStructure(maybePage, pageUrlStructure);
      const currentPath = `/${slugParts.join('/')}`;
      if (canonicalPath && normalizePath(canonicalPath) !== normalizePath(currentPath)) {
        permanentRedirect(canonicalPath);
      }

      const pageTemplate = resolveTemplateId((await headers()).get('x-template-id') || layoutConfig?.branding?.templateId);
      return (
        <div className="min-h-screen bg-gray-50">
          <div className="max-w-4xl mx-auto px-4 py-10">
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 md:p-10">
              <h1 className="text-3xl md:text-4xl font-extrabold text-gray-900">
                {maybePage.title}
              </h1>
              <div className="mt-6">
                <ArticleContent content={maybePage.content} />
              </div>
            </div>
            <FollowNewsletter tpl={pageTemplate} className="mt-8" />
          </div>
        </div>
      );
    }
  }

  let post = initialPost;

if (!post) {
  // Check if this was an old slug that changed — 301 redirect to new URL
  const oldPost = await getPostByPreviousSlug(lastSegment);
  if (oldPost) {
    const urlStructure = layoutConfig?.seo?.postUrlStructure || '/{category}/{slug}';
    const canonicalPath = isCustomPageType(oldPost?.type)
      ? (preservePostUrls ? buildPageUrl(oldPost, pageUrlStructure) : buildPageUrlByStructure(oldPost, pageUrlStructure))
      : (preservePostUrls ? buildPostUrl(oldPost, urlStructure) : buildPostUrlByStructure(oldPost, urlStructure));
    if (canonicalPath) permanentRedirect(canonicalPath);
  }
  // Old multi-page article (/cricket/some-article/2) or a slug with stray characters:
  // send the reader to the article itself.
  for (const altSlug of fallbackSlugs(slugParts)) {
    const altPost = (await getPostBySlug(altSlug)) || (await getPostByPreviousSlug(altSlug));
    if (!altPost) continue;
    const urlStructure = layoutConfig?.seo?.postUrlStructure || '/{category}/{slug}';
    const altPath = isCustomPageType(altPost?.type)
      ? (preservePostUrls ? buildPageUrl(altPost, pageUrlStructure) : buildPageUrlByStructure(altPost, pageUrlStructure))
      : (preservePostUrls ? buildPostUrl(altPost, urlStructure) : buildPostUrlByStructure(altPost, urlStructure));
    if (altPath && normalizePath(altPath) !== normalizePath(`/${slugParts.join('/')}`)) permanentRedirect(altPath);
  }
  // Old section address (e.g. /cricket) or topic page (/topic/x): permanent redirect
  const sectionTarget = await legacySectionRedirect(slugParts, tagPrefixForLegacy(layoutConfig));
  if (sectionTarget) permanentRedirect(sectionTarget);
  notFound();
}

  if (post) post.gallery = post.gallery || post.images;
  post = await ensureCategories(post);
  post = await ensurePeople(post);
  const h = await headers();
  const templateOverride = h.get('x-template-id');
  const templateId = resolveTemplateId(templateOverride || layoutConfig?.branding?.templateId);
  const primaryColor = layoutConfig?.branding?.primaryColor || '#006356';
  const tagPrefix = String(layoutConfig?.seo?.tagPrefix || 'tag').trim() === 'tags' ? 'tags' : 'tag';
  const urlStructure = layoutConfig?.seo?.postUrlStructure || '/{category}/{slug}';
  const readAlso = readAlsoOf(post, { urlStructure, preservePostUrls });
  const canonicalPath = isCustomPageType(post?.type)
    ? (preservePostUrls ? buildPageUrl(post, pageUrlStructure) : buildPageUrlByStructure(post, pageUrlStructure))
    : (preservePostUrls ? buildPostUrl(post, urlStructure) : buildPostUrlByStructure(post, urlStructure));
  const currentPath = `/${slugParts.join('/')}`;
  if (canonicalPath && normalizePath(canonicalPath) !== normalizePath(currentPath)) {
    const redirectTarget = templateOverride
      ? `${canonicalPath}${canonicalPath.includes('?') ? '&' : '?'}tpl=${encodeURIComponent(String(templateOverride))}`
      : canonicalPath;
    permanentRedirect(redirectTarget);
  }

  const primaryCategorySlug = post.categories?.[0]?.slug || post.categories?.[0]?.name || post.categories?.[0]?.title || '';
  const readMorePosts = await (async () => {
    const currentKey = String(post?.slug || post?._id || '');
    const fetchList = async (url) => {
      try {
        const res = await fetchWithTenant(url, { next: { revalidate: 60 } });
        if (!res.ok) return [];
        const data = await res.json();
        const list = Array.isArray(data) ? data : (data.posts || []);
        return list.filter((p) => p && String(p.slug || p._id || '') !== currentKey);
      } catch {
        return [];
      }
    };

    const byCategory = primaryCategorySlug
      ? await fetchList(`/posts?status=published&excludeType=custompage&category=${encodeURIComponent(String(primaryCategorySlug))}&limit=12&lite=1`)
      : [];

    if (byCategory.length >= 6) return byCategory.slice(0, 6);

    const latest = await fetchList('/posts?status=published&excludeType=custompage&limit=12&lite=1&excludeSponsored=1');
    const merged = [...byCategory, ...latest].reduce((acc, p) => {
      const key = String(p?.slug || p?._id || '');
      if (!key) return acc;
      if (acc.seen.has(key)) return acc;
      acc.seen.add(key);
      acc.items.push(p);
      return acc;
    }, { seen: new Set(), items: [] }).items;

    return merged.slice(0, 6);
  })();

  if (isCustomPageType(post?.type)) {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="max-w-4xl mx-auto px-4 py-10">
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 md:p-10">
            <h1 className="text-3xl md:text-4xl font-extrabold text-gray-900">
              {post.title}
            </h1>
            <div className="mt-6">
              <ArticleContent content={post.content} />
            </div>

            {readMorePosts.length > 0 ? (
              <section className="mt-10 pt-8 border-t border-gray-100">
                <h2 className="text-2xl font-bold text-gray-900 mb-6 border-l-4 pl-3" style={{ borderColor: primaryColor }}>
                  Read More
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {readMorePosts.map((p, i) => (
                    <ArticleGridCard key={String(p?.slug || p?._id || i)} post={p} urlStructure={urlStructure} variant={templateId} />
                  ))}
                </div>
              </section>
            ) : null}
          </div>
          <FollowNewsletter tpl={templateId} className="mt-8" />
        </div>
      </div>
    );
  }

  const cleanType = String(post?.type || '').toLowerCase().trim();
  const isGallery = cleanType === 'photo gallery' || cleanType === 'photo-gallery';
  const isVideo = cleanType === 'video';
  const isWebStory = cleanType === 'web story' || cleanType === 'web-story' || cleanType === 'story';
  const isLiveBlog = cleanType === 'live blog' || cleanType === 'live-blog';
  const siteUrl = layoutConfig?.branding?.siteUrl
    || process.env.NEXT_PUBLIC_SITE_URL
    || process.env.SITE_URL
    || (() => {
      const host = String(h.get('x-forwarded-host') || h.get('host') || '').trim();
      return host ? `${String(h.get('x-forwarded-proto') || 'https').trim()}://${host}` : '';
    })();
  // Sponsored posts: outbound links get rel="sponsored" unless an admin chose
  // normal links for this post. Done here, on the server, so crawlers see it.
  if (post?.sponsored === true && post?.sponsoredLinkRel !== 'none') {
    const ownHosts = sponsoredInternalHosts(siteUrl, [
      String(h.get('x-forwarded-host') || h.get('host') || ''),
      process.env.NEXT_PUBLIC_API_URL,
      process.env.NEXT_PUBLIC_IMAGE_RESIZE_ORIGIN,
      ...SITE_MEDIA_HOSTS,
    ]);
    post = { ...post, content: markSponsoredLinks(post.content, ownHosts) };
  }
  const articleStructuredData = !isVideo
    ? (
      <ArticleStructuredData
        post={post}
        canonicalPath={canonicalPath}
        siteName={layoutConfig?.branding?.siteTitle || 'PressTag'}
        siteUrl={siteUrl}
        publisherLogo={publisherLogoOf(layoutConfig)}
      />
    )
    : null;

  if (isWebStory) permanentRedirect(`/web-stories/${post.slug || post._id}`);
  // Classic keeps its own gallery and live blog pages; the other templates use
  // their article design around the pictures or the live updates.
  if (isGallery && templateId === 'classic') return <GalleryClient post={post} templateId={templateId} tagPrefix={tagPrefix} />;
  if (isLiveBlog && templateId === 'classic') return <LiveBlogViewer post={post} tagPrefix={tagPrefix} templateId={templateId} readAlso={readAlso} />;

  const formattedDate = formatPublishDateTime(
    post.publishDate,
    post.publishTime,
    post.publishedAt || post.createdAt
  );

  const wordsPerMinute = 200;
  const textContent = post.content?.replace(/<[^>]*>/g, '') || '';
  const wordCount = textContent.split(/\s+/).length;
  const readTime = Math.ceil(wordCount / wordsPerMinute);

  const mainImage = resolvePostImage(post) || getImageUrl(post.featuredImage) || getImageUrl(post.banner_image) || getImageUrl(post.coverImage) || getImageUrl(Array.isArray(post.images) ? post.images[0] : null);

  // Sponsored (partner) posts are not credited to a staff writer: the byline
  // reads "Partner content" and there is no author box. The stored author is
  // unchanged, so the admin still shows who handled the post.
  const isPartnerContent = post?.sponsored === true;
  if (isPartnerContent) post = { ...post, authorName: 'Partner content', authorImage: null };
  const authorsList = isPartnerContent
    ? []
    : (Array.isArray(post.authors) && post.authors.length > 0
      ? post.authors.filter(isUserObject)
      : (isUserObject(post.author) ? [post.author] : []));
  const primaryAuthor = isPartnerContent ? null : (authorsList[0] || post.author || null);
  const editorUser = isUserObject(post.editor) ? post.editor : null;
  const editorDisplayName = (editorUser?.name || (typeof post.editorName === 'string' ? post.editorName : '')).trim();
  const editorId = editorUser?._id ? String(editorUser._id) : (typeof post.editor === 'string' ? post.editor : '');
  const showEditor = !!(editorDisplayName && primaryAuthor && String(editorId) !== String(primaryAuthor._id || ''));

  const getYouTubeId = (url) => {
    if (!url) return null;
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
    const match = url.match(regExp);
    return (match && match[2].length === 11) ? match[2] : null;
  };

  const videoId = isVideo && post.videoUrl ? getYouTubeId(post.videoUrl) : null;
  const contentString = String(post?.content || '');
  const shouldLoadEmbeds = (() => {
    const s = contentString.toLowerCase();
    return (
      s.includes('twitter-tweet') ||
      s.includes('platform.twitter.com') ||
      s.includes('twitter.com') ||
      s.includes('x.com') ||
      s.includes('t.co/') ||
      s.includes('pbs.twimg.com') ||
      s.includes('instagram-media') ||
      s.includes('instagram.com') ||
      s.includes('instagr.am')
    );
  })();

  // Every template except Classic has its own article layout.
  if (templateId !== 'classic') {
    const firstCategory = Array.isArray(post?.categories) ? post.categories[0] : null;
    const sidebarAuthor = primaryAuthor || post.author || null;
    return (
      <ThemeArticle
        tpl={templateId}
        kind={isLiveBlog ? 'live' : isGallery ? 'gallery' : 'article'}
        post={post}
        readAlso={readAlso}
        tagPrefix={tagPrefix}
        urlStructure={urlStructure}
        mainImage={mainImage}
        videoId={videoId}
        formattedDate={formattedDate}
        readTime={readTime}
        authorsList={authorsList}
        primaryAuthor={primaryAuthor}
        editorUser={editorUser}
        editorDisplayName={editorDisplayName}
        showEditor={showEditor}
        readMorePosts={readMorePosts}
        structuredData={articleStructuredData}
        shouldLoadEmbeds={shouldLoadEmbeds}
        sidebarProps={{
          currentPostId: String(post?.slug || post?._id || '') || undefined,
          categorySlug: !firstCategory ? undefined : (typeof firstCategory === 'string' ? firstCategory : (firstCategory?.slug || firstCategory?.name || firstCategory?.title || undefined)),
          authorId: !sidebarAuthor ? undefined : (typeof sidebarAuthor === 'string' ? sidebarAuthor : (sidebarAuthor?._id || sidebarAuthor?.id || undefined)),
          excludePostKeys: [String(post?.slug || post?._id || '')].filter(Boolean),
        }}
      />
    );
  }

  return (
    <div className={`min-h-screen bg-gray-50 ${inter.className}`}>
      {articleStructuredData}
      <div className="w-full pb-16 flex flex-col lg:flex-row gap-5 items-start">
        <main className="w-full lg:w-[72%] bg-white rounded-xl shadow-sm border border-gray-100 p-4 lg:p-8">
          <header className="w-full pt-4 pb-6">

            {/* Breadcrumb */}
            <nav className="flex items-center text-xs text-gray-500 mb-4 whitespace-nowrap overflow-hidden">
              <Link href="/" className="transition-colors hover:text-[var(--primary-color)] flex-shrink-0">
                Home
              </Link>
              {post.categories?.[0] && (
                <>
                  <span className="mx-2 text-gray-300 flex-shrink-0">/</span>
                  <Link
                    href={`/category/${post.categories[0].slug || post.categories[0].name || post.categories[0].title || ''}`}
                    className="transition-colors font-medium hover:text-[var(--primary-color)] flex-shrink-0"
                  >
                    {String(post.categories[0].name || post.categories[0].title || post.categories[0].slug || '').replace(/Ãƒâ€"/g, "").replace(/Ã—/g, "").trim()}
                  </Link>
                </>
              )}
              <span className="mx-2 text-gray-300 flex-shrink-0">/</span>
              <span className="text-gray-400 truncate min-w-0 flex-1">{post.title}</span>
            </nav>

            <div className="flex flex-wrap gap-2 mb-4">
              {post.categories?.slice(0, 3).map((cat, index) => (
                <Link
                  key={index}
                  href={`/category/${cat.slug || cat.name || cat.title || ''}`}
                  className="px-3 py-1 bg-gray-50 text-xs font-bold uppercase tracking-wider rounded-sm hover:bg-gray-100 transition-colors cursor-pointer"
                  style={{ color: 'var(--primary-color)' }}
                >
                  {String(cat.name || cat.title || cat.slug || '').replace(/Ã—/g, "").replace(/×/g, "").trim()}
                </Link>
              ))}
            </div>

            <SponsoredLabel post={post} />
            <h1 className="text-3xl md:text-4xl lg:text-5xl font-black text-gray-900 leading-tight tracking-tight mb-4">
              {post.title}
            </h1>

            {(post.summary || post.sub_title) ? (
              <p className="text-lg md:text-xl text-gray-600 mb-6 leading-relaxed border-l-4 pl-4" style={{ borderColor: 'var(--primary-color)' }}>
                {post.summary || post.sub_title}
              </p>
            ) : null}

            <div className="flex items-center justify-between border-b border-gray-100 pb-6 mb-6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-gray-200 overflow-hidden relative">
                  {primaryAuthor?.image || post.authorImage ? (
                    <Image
                      src={getImageUrl(primaryAuthor?.image || post.authorImage)}
                      alt={primaryAuthor?.name || post.authorName || 'Author'}
                      fill
                      sizes="40px"
                      className="object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-400">
                      <svg className="w-full h-full text-gray-400" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M24 20.993V24H0v-2.996A14.977 14.977 0 0112.004 15c4.904 0 9.26 2.354 11.996 5.993zM16.002 8.999a4 4 0 11-8 0 4 4 0 018 0z" />
                      </svg>
                    </div>
                  )}
                </div>
                <div className="flex flex-col">
                  <span className="font-bold text-gray-900 text-sm">
                    {authorsList.length > 0 ? (
                      authorsList.map((a, idx) => {
                        const name = a?.name || '';
                        const slug = a?.slug || '';
                        const sep = idx === 0 ? '' : (idx === authorsList.length - 1 ? ' & ' : ', ');
                        if (slug) {
                          return (
                            <React.Fragment key={slug || idx}>
                              {sep}
                              <Link href={`/author/${slug}`} className="transition-colors hover:text-[var(--primary-color)]">
                                {name || 'Author'}
                              </Link>
                            </React.Fragment>
                          );
                        }
                        return (
                          <React.Fragment key={slug || idx}>
                            {sep}{name || 'Author'}
                          </React.Fragment>
                        );
                      })
                    ) : (
                      post.authorName || 'SportzPoint Editor'
                    )}
                  </span>
                  <span className="text-xs text-gray-500">
                    {formattedDate} • {readTime} min read
                    {showEditor && (
                      <>
                        {' '}• Edited by{' '}
                        {editorUser?.slug ? (
                          <Link href={`/author/${editorUser.slug}`} className="transition-colors hover:text-[var(--primary-color)]">
                            {editorDisplayName}
                          </Link>
                        ) : (
                          <span>{editorDisplayName}</span>
                        )}
                      </>
                    )}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <SocialShareButtons title={post.title} />
              </div>
            </div>
          </header>

          {/* Featured Media */}
          <figure className="w-full mb-8 rounded-xl overflow-hidden shadow-md bg-white border border-gray-100">
            {videoId ? (
              <VideoPlayer videoId={videoId} posterUrl={mainImage} title={post.title} />
            ) : mainImage && (
              <div className="relative w-full" style={{ aspectRatio: '16/9' }}>
                <Image
                  src={mainImage}
                  alt={post.title}
                  fill
                  sizes="(max-width: 768px) 100vw, 72vw"
                  className="object-cover"
                  priority
                  fetchPriority="high"
                />
              </div>
            )}
            {(post.featuredImageCaption || post.featuredImage?.caption || post.caption) && (
              <figcaption className="p-3 text-center text-sm text-gray-800 border-t border-gray-100 bg-white">
                {post.featuredImageCaption || post.featuredImage?.caption || post.caption}
              </figcaption>
            )}
          </figure>

          <AdSpot position="article_top" />

          <article className="prose prose-lg max-w-none prose-headings:font-bold prose-headings:text-gray-900 prose-headings:mb-2 prose-headings:mt-6 prose-p:text-gray-700 prose-p:leading-loose prose-p:my-2
            prose-a:underline
            prose-img:rounded-xl prose-img:shadow-md
            prose-blockquote:border-l-4 prose-blockquote:py-2 prose-blockquote:px-4 prose-blockquote:rounded-r-lg prose-blockquote:italic
            prose-blockquote:bg-gray-50">
            <ArticleContent content={post.content} readAlso={readAlso} />
          </article>

          <AdSpot position="article_bottom" />

          {/* Tags */}
          {post.tags && post.tags.length > 0 && (
            <div className="mt-8 pt-6 border-t border-gray-100">
              <h3 className="text-sm font-bold text-gray-900 mb-3 uppercase tracking-wider">Tags:</h3>
              <div className="flex flex-wrap gap-2">
                {post.tags.map((tag, idx) => (
                  <Link
                    key={idx}
                    href={`/${tagPrefix}/${typeof tag === 'string' ? tag.toLowerCase().replace(/\s+/g, '-') : tag.slug}`}
                    className="px-3 py-1.5 bg-gray-100 text-gray-700 text-sm rounded-md hover:bg-gray-200 transition-colors"
                  >
                    {typeof tag === 'string' ? tag : tag.name}
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Author Box */}
          {primaryAuthor && (
            <div className="mt-10 p-6 bg-gray-50 rounded-xl border border-gray-100 flex gap-4">
              <div className="w-16 h-16 rounded-full bg-white overflow-hidden shrink-0 border border-gray-200">
                {primaryAuthor.image ? (
                  <Image
                    src={getImageUrl(primaryAuthor.image)}
                    alt={primaryAuthor.name}
                    width={64}
                    height={64}
                    className="object-cover w-full h-full"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-gray-300">
                    <svg className="w-8 h-8" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
                    </svg>
                  </div>
                )}
              </div>
              <div>
                <h4 className="font-bold text-gray-900 mb-1">{primaryAuthor.name}</h4>
                <p className="text-sm text-gray-600 mb-2">{primaryAuthor.bio || `Sports journalist and editor at SportzPoint.`}</p>
                {primaryAuthor.slug && (
                  <Link href={`/author/${primaryAuthor.slug}`} className="text-xs font-bold uppercase tracking-wider hover:underline" style={{ color: 'var(--primary-color)' }}>
                    View Profile
                  </Link>
                )}
              </div>
            </div>
          )}

          {readMorePosts.length > 0 ? (
            <section className="mt-10 pt-8 border-t border-gray-100">
              <h2 className="text-2xl font-bold text-gray-900 mb-6 border-l-4 pl-3" style={{ borderColor: primaryColor }}>
                Read More
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {readMorePosts.map((p, i) => (
                  <ArticleGridCard key={String(p?.slug || p?._id || i)} post={p} urlStructure={urlStructure} variant={templateId} />
                ))}
              </div>
            </section>
          ) : null}
        </main>

        <aside className="w-full lg:w-[28%] lg:self-stretch">
          <StickyRail className="space-y-8">
          <SidebarDeferredClient
            currentPostId={post?.slug || post?._id}
            categorySlug={post?.categories?.[0]?.slug}
            authorId={post?.author?._id || post?.authorId || post?.author}
            excludePostKeys={[String(post?.slug || post?._id || '')].filter(Boolean)}
          />
          </StickyRail>
        </aside>
      </div>

      {shouldLoadEmbeds ? <EmbedScripts /> : null}
    </div>
  );
}
