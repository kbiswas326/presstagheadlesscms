import { fetchLayoutConfig } from '@/lib/fetchWithTenant';
import { resolveSiteAssetUrl } from '@/lib/seo';

// The site's web app manifest, built from its branding. "standalone" lets
// readers add the site to their Home Screen; on iPhone that is the only way a
// site can send notifications.
export async function GET(request) {
  const origin = new URL(request.url).origin;
  let name = 'PressTag';
  let color = '#006356';
  let icon = `${origin}/favicon.ico`;

  try {
    const res = await fetchLayoutConfig({ next: { revalidate: 3600 } });
    if (res.ok) {
      const config = await res.json();
      name = config?.branding?.siteTitle || name;
      color = config?.branding?.primaryColor || color;
      const candidate = resolveSiteAssetUrl(config?.branding?.favicon || config?.branding?.logo || '');
      if (candidate) icon = new URL(candidate, origin).toString();
    }
  } catch {}

  const type = /\.png(\?|$)/i.test(icon) ? 'image/png' : /\.jpe?g(\?|$)/i.test(icon) ? 'image/jpeg' : /\.ico(\?|$)/i.test(icon) ? 'image/x-icon' : 'image/png';
  const manifest = {
    id: '/',
    name,
    short_name: name,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    theme_color: color,
    background_color: '#ffffff',
    icons: [{ src: icon, sizes: type === 'image/x-icon' ? 'any' : '512x512', type, purpose: 'any' }],
  };

  return new Response(JSON.stringify(manifest), {
    headers: {
      'Content-Type': 'application/manifest+json; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=86400, stale-while-revalidate=86400',
    },
  });
}
