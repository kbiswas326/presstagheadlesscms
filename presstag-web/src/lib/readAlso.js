// "Read Also" links an editor adds to a post (Properties > Read Also).
// Each one is a short copy of another post on the same site, kept on the post
// as readAlso: [{ afterParagraph, post: { _id, slug, title, excerpt, image,
// type, originalUrl, categories, author, publishedAt } }].
// Here they get their link, built the same way as every other post link.
import { buildPostUrl, buildPostUrlByStructure } from './urlBuilder';

const MAX_ITEMS = 10;

export function readAlsoOf(post, { urlStructure, preservePostUrls = false } = {}) {
  const list = Array.isArray(post?.readAlso) ? post.readAlso : [];
  const ownId = String(post?._id || '');
  const build = preservePostUrls ? buildPostUrl : buildPostUrlByStructure;
  return list
    .map((item) => {
      const linked = item?.post || null;
      const after = parseInt(item?.afterParagraph, 10);
      if (!linked || !linked.title || !(linked.slug || linked._id)) return null;
      if (ownId && String(linked._id || '') === ownId) return null;
      let href = null;
      try { href = build(linked, urlStructure); } catch { href = null; }
      if (!href) return null;
      return {
        afterParagraph: Number.isFinite(after) && after > 0 ? after : 2,
        href,
        title: String(linked.title),
        excerpt: String(linked.excerpt || linked.summary || ''),
        image: linked.image || null,
      };
    })
    .filter(Boolean)
    .slice(0, MAX_ITEMS);
}
