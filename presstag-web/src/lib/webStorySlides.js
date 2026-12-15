// The slides of a web story.
// Stories made in the new admin keep them in post.stories ({ image, title, paragraph }).
// Stories brought over from the old site keep them as JSON text in post.content
// ({"data":{"web_story":[{ img_src, title, desc, cta_link, cta_text }]}}), with
// image paths on the old image server. Both come out in the same shape:
// { url, caption, description, ctaLink, ctaText }.

// Old paths look like "media_files/abc.jpg"; they live under sportzpoint/media/ on
// the old image server. fit-in shrinks a large original without cropping it.
const OLD_IMAGE_BASE = 'https://img-cdn.publive.online/fit-in/1080x1920/sportzpoint/media/';

function oldImageUrl(src) {
  const path = String(src || '').trim();
  if (!path) return '';
  if (/^https?:\/\//i.test(path) || path.startsWith('//')) return path;
  return OLD_IMAGE_BASE + path.replace(/^\/+/, '').replace(/^sportzpoint\/media\//, '');
}

// Slide titles and text are often saved as HTML ("<h2>Name</h2>", "<p>..</p>").
// The viewer shows plain text, so drop the tags and decode the common entities.
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'", rsquo: '\u2019', lsquo: '\u2018', rdquo: '\u201d', ldquo: '\u201c', ndash: '\u2013', mdash: '\u2014', hellip: '\u2026' };

function plainText(value) {
  return String(value || '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|div|h[1-6]|li)>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, code) => {
      const key = code.toLowerCase();
      if (key.startsWith('#x')) return String.fromCodePoint(parseInt(key.slice(2), 16));
      if (key.startsWith('#') && key !== '#39') return String.fromCodePoint(parseInt(key.slice(1), 10));
      return ENTITIES[key] ?? m;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function oldSlidesOf(content) {
  const text = String(content || '').trim();
  if (!text.startsWith('{') || !text.includes('"web_story"')) return [];
  try {
    const parsed = JSON.parse(text);
    const list = parsed?.data?.web_story || parsed?.web_story;
    if (!Array.isArray(list)) return [];
    return list
      .filter((s) => s && s.img_src && (!s.type || s.type === 'image'))
      .map((s) => ({
        url: oldImageUrl(s.img_src),
        caption: plainText(s.title),
        description: plainText(s.desc),
        ctaLink: s.cta_link || '',
        ctaText: plainText(s.cta_text),
      }));
  } catch {
    return [];
  }
}

export function webStorySlidesOf(post) {
  if (Array.isArray(post?.stories) && post.stories.length) {
    return post.stories
      .filter((s) => s && s.image)
      .map((s) => ({
        url: s.image,
        caption: plainText(s.title),
        description: plainText(s.paragraph),
        ctaLink: s.ctaLink || s.cta_link || '',
        ctaText: plainText(s.ctaText || s.cta_text),
      }));
  }
  if (Array.isArray(post?.images) && post.images.length) return post.images;
  return oldSlidesOf(post?.content);
}
