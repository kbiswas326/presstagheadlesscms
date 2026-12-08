// "Read Also" links on a post: other posts of the same site, shown inside the
// article after a chosen paragraph. Each one keeps a short copy of the linked
// post (title, summary, picture, and what its address needs) so the website
// can draw it without another lookup.
// Stored as readAlso: [{ afterParagraph, post: {...} }].

const MAX_ITEMS = 10;
const MAX_PARAGRAPH = 200;

const str = (v, max = 500) => (typeof v === 'string' ? v.slice(0, max) : v == null ? '' : String(v).slice(0, max));

function cleanImage(image) {
  if (!image) return null;
  if (typeof image === 'string') return str(image, 2000) || null;
  if (typeof image === 'object') {
    const url = str(image.url || image.src || '', 2000);
    return url ? { url, alt: str(image.alt || '', 300) } : null;
  }
  return null;
}

function cleanPost(p) {
  if (!p || typeof p !== 'object') return null;
  const title = str(p.title, 300).trim();
  const slug = str(p.slug, 300).trim();
  const id = str(p._id || p.id, 64).trim();
  if (!title || (!slug && !id)) return null;
  const categories = (Array.isArray(p.categories) ? p.categories : [])
    .map((c) => (c && typeof c === 'object' ? { slug: str(c.slug, 200), name: str(c.name, 200) } : null))
    .filter((c) => c && c.slug)
    .slice(0, 1);
  const authorSlug = p.author && typeof p.author === 'object' ? str(p.author.slug, 200) : '';
  return {
    _id: id,
    slug,
    title,
    excerpt: str(p.excerpt || p.summary || '', 600),
    image: cleanImage(p.image || p.featuredImage),
    type: str(p.type, 40),
    originalUrl: str(p.originalUrl || '', 1000) || null,
    categories,
    author: authorSlug ? { slug: authorSlug } : null,
    publishedAt: p.publishedAt ? str(p.publishedAt, 40) : null,
  };
}

// Returns a clean list, or [] for anything that isn't one.
function normalizeReadAlso(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => {
      const post = cleanPost(item?.post);
      if (!post) return null;
      let after = parseInt(item?.afterParagraph, 10);
      if (!Number.isFinite(after) || after < 1) after = 2;
      if (after > MAX_PARAGRAPH) after = MAX_PARAGRAPH;
      return { afterParagraph: after, post };
    })
    .filter(Boolean)
    .slice(0, MAX_ITEMS);
}

module.exports = { normalizeReadAlso };
