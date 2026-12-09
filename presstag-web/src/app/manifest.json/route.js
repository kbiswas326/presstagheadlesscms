import { fetchLayoutConfig } from '@/lib/fetchWithTenant';
import { resolveSiteAssetUrl } from '@/lib/seo';

// Browsers, phones and crawlers ask for /manifest.json by name. Answer with a
// small manifest built from the site's branding instead of a not-found page.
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

  const manifest = {
    name,
    short_name: name,
    start_url: '/',
    display: 'browser',
    theme_color: color,
    background_color: '#ffffff',
    icons: [{ src: icon, sizes: '512x512', type: 'image/png' }],
  };

  return new Response(JSON.stringify(manifest), {
    headers: {
      'Content-Type': 'application/manifest+json; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=86400, stale-while-revalidate=86400',
    },
  });
}
