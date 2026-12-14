// IndexNow key file. The backend tells Bing, Yandex and other IndexNow search
// engines about new and changed articles, naming this address as where to find
// the key. Set the same INDEXNOW_KEY on the website and the backend; without it
// this address is "not found" and nothing is sent.

export const dynamic = 'force-dynamic';

export async function GET() {
  const key = String(process.env.INDEXNOW_KEY || '').trim();
  if (!/^[a-zA-Z0-9-]{8,128}$/.test(key)) {
    return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  return new Response(key, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=3600',
    },
  });
}
