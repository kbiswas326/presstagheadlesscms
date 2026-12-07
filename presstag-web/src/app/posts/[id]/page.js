/// web> src> app> posts> [id]> page.js | Old-style /posts/<id or slug> address.
// It finds the post, then sends the visitor to the post's main address. Sites
// whose main address really is /posts/<slug> get the shared article page
// (src/app/[...slug]/page.js), so there is only one article page to maintain.
import { notFound, redirect, permanentRedirect } from 'next/navigation';
import { headers } from 'next/headers';
import { getCategories } from '../../../lib/api';
import { fetchWithTenant } from '../../../lib/fetchWithTenant';
import { buildPageUrl, buildPageUrlByStructure, buildPostUrl, buildPostUrlByStructure } from '@/lib/urlBuilder';
import CatchAllPostPage, { generateMetadata as articleMetadata } from '../../[...slug]/page';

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

async function getPostByIdOrSlug(id) {
  const key = String(id || '').trim();
  if (!key) return null;
  try {
    const res = await fetchWithTenant(`/posts/${encodeURIComponent(key)}`, { next: { revalidate: 30 } });
    return res.ok ? res.json() : null;
  } catch {
    return null;
  }
}

function isCustomPageType(type) {
  const t = String(type || '').toLowerCase().trim();
  return t === 'custompage' || t === 'custom-page' || t === 'custom page';
}

function isWebStoryType(type) {
  const t = String(type || '').toLowerCase().trim();
  return t === 'web story' || t === 'web-story' || t === 'story';
}

// Works out the post's main address, the same way the article page does.
async function resolvePost(id) {
  let post = await getPostByIdOrSlug(id);
  if (!post) return null;

  const layoutConfig = await fetchWithTenant('/layout-config', { next: { revalidate: 60 } })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  const urlStructure = layoutConfig?.seo?.postUrlStructure || '/{category}/{slug}';
  const pageUrlStructure = layoutConfig?.seo?.pageUrlStructure || '/{slug}';
  const preservePostUrls = Boolean(layoutConfig?.seo?.preservePostUrls);

  const primary = Array.isArray(post.primary_category) ? post.primary_category : (post.primary_category ? [post.primary_category] : []);
  if ((!post.categories || post.categories.length === 0) && primary.length > 0) {
    const cats = await getCategories({ cache: 'no-store' });
    const map = new Map(cats.map((c) => [String(c?._id), c]));
    const resolved = primary.map((pid) => map.get(String(pid))).filter(Boolean);
    if (resolved.length > 0) post = { ...post, categories: resolved };
  }

  const canonicalPath = isCustomPageType(post.type)
    ? (preservePostUrls ? buildPageUrl(post, pageUrlStructure) : buildPageUrlByStructure(post, pageUrlStructure))
    : (preservePostUrls ? buildPostUrl(post, urlStructure) : buildPostUrlByStructure(post, urlStructure));

  return { post, canonicalPath };
}

const articleParams = (post) => Promise.resolve({ slug: ['posts', String(post.slug || post._id)] });

export async function generateMetadata({ params }) {
  const { id } = await params;
  const found = await resolvePost(id);
  if (!found) return {};
  return articleMetadata({ params: articleParams(found.post) });
}

export default async function PostPage({ params }) {
  const { id } = await params;
  const found = await resolvePost(id);
  if (!found) notFound();
  const { post, canonicalPath } = found;

  if (isWebStoryType(post.type)) redirect(`/web-stories/${post.slug || post._id}`);

  const currentPath = `/posts/${encodeURIComponent(String(id || ''))}`;
  if (canonicalPath && normalizePath(canonicalPath) !== normalizePath(currentPath)) {
    const templateOverride = (await headers()).get('x-template-id');
    permanentRedirect(
      templateOverride
        ? `${canonicalPath}${canonicalPath.includes('?') ? '&' : '?'}tpl=${encodeURIComponent(String(templateOverride))}`
        : canonicalPath
    );
  }

  return CatchAllPostPage({ params: articleParams(post) });
}
