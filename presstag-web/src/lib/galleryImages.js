// The pictures of a photo-gallery post.
// New galleries keep them in post.images. Galleries brought over from the old
// site keep them as JSON text in post.content ({"data":{"gallery":[...]}}),
// with paths on the old image server. Both come out in the same shape:
// { url, heading, caption, description, alt }.

const OLD_IMAGE_HOST = 'https://img-cdn.publive.online/';

function oldGalleryOf(content) {
  const text = String(content || '').trim();
  if (!text.startsWith('{') || !text.includes('"gallery"')) return null;
  try {
    const parsed = JSON.parse(text);
    const list = parsed?.data?.gallery || parsed?.gallery;
    if (!Array.isArray(list)) return null;
    return list
      .filter((g) => g && (g.img_src || g.url) && (!g.type || g.type === 'image'))
      .map((g) => {
        const src = String(g.img_src || g.url);
        const url = /^https?:\/\//i.test(src) ? src : OLD_IMAGE_HOST + src.replace(/^\/+/, '');
        return { url, heading: g.title || '', caption: g.caption || '', description: g.desc || '', alt: g.alt_text || g.title || '' };
      });
  } catch {
    return null;
  }
}

// Returns { images, content }: content is emptied when it only held the old gallery JSON.
export function galleryOf(post) {
  const own = Array.isArray(post?.images) && post.images.length ? post.images
    : Array.isArray(post?.gallery) && post.gallery.length ? post.gallery : null;
  if (own) return { images: own, content: post?.content || '' };
  const old = oldGalleryOf(post?.content);
  if (old) return { images: old, content: '' };
  return { images: [], content: post?.content || '' };
}
