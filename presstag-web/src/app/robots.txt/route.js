///web> src/app/robots.txt/route.js//
export async function GET(request) {
  const origin = (() => {
    try {
      return new URL(request.url).origin;
    } catch {
      return 'http://localhost:3001';
    }
  })();
  const body = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /*?s=',
    'Disallow: /*&s=',
    'Disallow: /*?arena_mid',
    'Disallow: /*&arena_mid',
    'Disallow: /*?startAfter',
    // Site search pages (bots crawl spam search phrases) and Next.js page-data
    // requests (?_rsc=), which are not pages of their own.
    'Disallow: /search/',
    'Disallow: /search?',
    'Disallow: /*?_rsc=',
    'Disallow: /*&_rsc=',
    'Disallow: /_live/',
    'Disallow: /admin/',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    `Sitemap: ${origin}/news-sitemap.xml`,
    '',
  ].join('\n');

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=86400, stale-while-revalidate=86400',
    },
  });
}
