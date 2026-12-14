const normalizeSrc = (src) => {
  if (!src) return '';
  if (src.startsWith('//')) return `https:${src}`;
  return src;
};

export const APPROVED_IMAGE_HOSTS = new Set([
  'pub-fc6b0668ad0242ec8180d92255407043.r2.dev',
  'dmpsza32x691.cloudfront.net',
  'images.sportzpoint.com',
  'sportzpoint.com',
  'www.sportzpoint.com',
]);

// Local preview builds have no /cdn-cgi/image of their own; they can borrow the live
// zone's resizer (e.g. https://sportzpoint.com). Empty on the live site.
const RESIZE_ORIGIN = String(process.env.NEXT_PUBLIC_IMAGE_RESIZE_ORIGIN || '').replace(/\/+$/, '');

export default function cloudflareImageLoader({ src, width, quality }) {
  const source = normalizeSrc(String(src || ''));
  if (!source) return '';

  const q = quality || 75;
  // On by default: Image Resizing is enabled on the sportzpoint.com zone, and builds
  // from GitHub (Workers Builds) don't have the local .env.production. Set the
  // variable to '0' to turn resizing off for a zone without it.
  const enableResizing = process.env.NEXT_PUBLIC_ENABLE_CF_IMAGE_RESIZING !== '0';

  // Cloudflare Image Resizing must be enabled on the zone for /cdn-cgi/image to work.
  // Keep a safe passthrough default so deployments without it continue to serve images.
  if (enableResizing) {
    if (source.includes('/cdn-cgi/image/')) return source;
    // Cloudflare's resizer refuses AVIF originals (it answers 415), so the image
    // would show as broken. AVIF files are already small: serve them as they are.
    if (/\.avif(?:[?#]|$)/i.test(source)) return source;

    if (source.startsWith('/')) {
      return `${RESIZE_ORIGIN}/cdn-cgi/image/width=${width},quality=${q},format=auto${source}`;
    }
    try {
      const url = new URL(source);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return source;
      if (url.username || url.password) return source;
      // Cloudflare's resizer refuses files on an r2.dev address (it answers 403):
      // serve them as they are so the picture still shows.
      if (url.hostname.toLowerCase().endsWith('.r2.dev')) return source;

      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL;
      let sameOrigin = false;
      if (siteUrl) {
        try {
          sameOrigin = url.origin === new URL(siteUrl).origin;
        } catch {
          sameOrigin = false;
        }
      }

      if (sameOrigin || APPROVED_IMAGE_HOSTS.has(url.hostname.toLowerCase())) {
        return `${RESIZE_ORIGIN}/cdn-cgi/image/width=${width},quality=${q},format=auto/${source}`;
      }
    } catch {
      // fall through to passthrough
    }
  }

  return source;
}