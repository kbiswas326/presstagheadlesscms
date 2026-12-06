
import { getCloudflareContext } from '@opennextjs/cloudflare';

// No 'edge' runtime: OpenNext on Cloudflare runs route handlers on the default runtime.
export const dynamic = 'force-dynamic';

const API_PREFIX = '/api/backend';

const hex = (buffer) =>
  Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');

const signRequest = async ({
  appId,
  secret,
  timestamp,
  nonce,
  method,
  originalUrl,
}) => {
  const encoder = new TextEncoder();

  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const payload = [
    'v1',
    appId,
    timestamp,
    nonce,
    method.toUpperCase(),
    originalUrl,
  ].join('\n');

  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(payload)
  );

  return hex(signature);
};

const handleRequest = async (request) => {
  try {
    const { env } = getCloudflareContext();

    const appId = String(env.APP_ID || '').trim();
    const secret = String(env.APP_SIGNING_SECRET || '').trim();
    // BACKEND_API_URL is optional: it falls back to the existing NEXT_PUBLIC_API_URL.
    const backendBase = String(
      env.BACKEND_API_URL ||
        env.NEXT_PUBLIC_API_URL ||
        process.env.NEXT_PUBLIC_API_URL ||
        ''
    )
      .trim()
      .replace(/\/+$/, '')
      .replace(/\/api$/, '');

    if (!appId || !secret || secret.length < 32 || !backendBase) {
      return Response.json(
        { error: 'API proxy is not configured' },
        { status: 503 }
      );
    }

    const incomingUrl = new URL(request.url);

    if (!incomingUrl.pathname.startsWith(`${API_PREFIX}/`)) {
      return Response.json(
        { error: 'Invalid proxy path' },
        { status: 400 }
      );
    }

    const backendPath = incomingUrl.pathname.slice(API_PREFIX.length);

    // The backend verifier signs req.originalUrl, including the query string.
    const originalUrl = `${
  backendPath.startsWith('/api/') || backendPath === '/api'
    ? backendPath
    : `/api${backendPath}`
}${incomingUrl.search}`;

    const targetUrl = `${backendBase}${originalUrl}`;

    const timestamp = String(Math.floor(Date.now() / 1000));

    const nonceBytes = crypto.getRandomValues(new Uint8Array(16));
    const nonce = hex(nonceBytes);

    const signature = await signRequest({
      appId,
      secret,
      timestamp,
      nonce,
      method: request.method,
      originalUrl,
    });

    const headers = new Headers(request.headers);

    // Never accept identity or signature headers supplied by the browser.
    headers.delete('host');
    headers.delete('content-length');
    headers.delete('connection');
    headers.delete('x-presstag-app-id');
    headers.delete('x-presstag-timestamp');
    headers.delete('x-presstag-nonce');
    headers.delete('x-presstag-signature');
    headers.delete('x-tenant-id');

    headers.set('x-presstag-app-id', appId);
    headers.set('x-presstag-timestamp', timestamp);
    headers.set('x-presstag-nonce', nonce);
    headers.set('x-presstag-signature', signature);

    const hasBody = !['GET', 'HEAD'].includes(request.method);

    const body = hasBody
      ? new Uint8Array(await request.arrayBuffer())
      : undefined;

    const upstream = await fetch(targetUrl, {
      method: request.method,
      headers,
      body,
      redirect: 'manual',
      cache: 'no-store',
    });

    const responseHeaders = new Headers(upstream.headers);

    responseHeaders.delete('content-length');
    responseHeaders.delete('transfer-encoding');
    responseHeaders.delete('connection');

    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders,
    });
  } catch (error) {
    console.error('[Admin API Proxy]', error);

    return Response.json(
      { error: 'Backend API request failed' },
      { status: 502 }
    );
  }
};

export {
  handleRequest as GET,
  handleRequest as POST,
  handleRequest as PUT,
  handleRequest as PATCH,
  handleRequest as DELETE,
};
