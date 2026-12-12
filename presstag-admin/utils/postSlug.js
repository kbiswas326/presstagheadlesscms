// URL slug rules shared by the post editors.
// A post that has been live keeps its address: the title no longer drives the
// slug, and only a manual edit changes it (the backend then 301s the old URL).

export function slugFromTitle(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// True when the post is (or was) live: published, a draft copy of a live
// post, or archived after being published.
export function isSlugLocked(post) {
  if (!post) return false;
  const status = String(post.status || '').toLowerCase();
  return status === 'published' || status === 'archived' || Boolean(post.oldId);
}

// True when the stored slug is not just the title run through slugFromTitle,
// i.e. someone typed it. Auto-slug must not overwrite it.
export function isCustomSlug(post) {
  const slug = String(post?.slug || '');
  return Boolean(slug) && slug !== slugFromTitle(post?.title);
}

export const PUBLISHED_SLUG_NOTE =
  'This post is live, so changing the title keeps this URL. If you edit the URL here, the old address redirects (301) to the new one.';
