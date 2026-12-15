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
        caption: String(s.title || '').trim(),
        description: String(s.desc || '').trim(),
        ctaLink: s.cta_link || '',
        ctaText: s.cta_text || '',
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
        caption: s.title || '',
        description: s.paragraph || '',
        ctaLink: s.ctaLink || s.cta_link || '',
        ctaText: s.ctaText || s.cta_text || '',
      }));
  }
  if (Array.isArray(post?.images) && post.images.length) return post.images;
  return oldSlidesOf(post?.content);
}
