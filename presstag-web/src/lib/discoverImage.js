import { APPROVED_IMAGE_HOSTS } from './cloudflareImageLoader';
import { resolveSiteAssetUrl } from './seo';

// Google Discover and Top Stories want a large article picture: at least
// 1200px wide, with its real size stated. Pictures on our own image hosts are
// cut to an exact size by Cloudflare Image Resizing (the same resizer the site's
// <Image> loader uses), so the stated width and height are always true.
// Other pictures are passed through without a stated size.

export const DISCOVER_SIZES = {
  '16x9': [1200, 675],
  '4x3': [1200, 900],
  '1x1': [1200, 1200],
};

const RESIZE_ORIGIN = String(process.env.NEXT_PUBLIC_IMAGE_RESIZE_ORIGIN || '').replace(/\/+$/, '');

function resizable(url) {
  if (process.env.NEXT_PUBLIC_ENABLE_CF_IMAGE_RESIZING === '0') return false;
  if (!url || url.includes('/cdn-cgi/image/')) return false;
  if (/\.(avif|svg|ico|gif)(?:[?#]|$)/i.test(url)) return false;
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    return APPROVED_IMAGE_HOSTS.has(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

// The picture at an exact size, or null when it can't be resized.
// The address is relative to the site unless NEXT_PUBLIC_IMAGE_RESIZE_ORIGIN is
// set; pass `origin` to get an absolute one.
export function discoverImage(value, ratio = '16x9', origin = '') {
  const src = resolveSiteAssetUrl(value);
  if (!resizable(src)) return null;
  const [width, height] = DISCOVER_SIZES[ratio] || DISCOVER_SIZES['16x9'];
  const path = `${RESIZE_ORIGIN}/cdn-cgi/image/width=${width},height=${height},fit=cover,quality=85,format=jpeg/${src}`;
  let url = path;
  if (origin && path.startsWith('/')) {
    try { url = new URL(path, origin).toString(); } catch {}
  }
  return { url, width, height, type: 'image/jpeg' };
}
