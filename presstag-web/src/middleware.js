import { NextResponse } from 'next/server';

const normalizeApiBase = (raw) => {
  const trimmed = String(raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return 'http://localhost:5000/api';
  if (trimmed.endsWith('/api')) return trimmed;
  return `${trimmed}/api`;
};

const API_URL = normalizeApiBase(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000');

let cachedRedirects = {
  fetchedAt: 0,
  tenantId: null,
  items: [],
};

function normalizePath(input) {
  const raw = String(input || '').trim();
  if (!raw) return '';
  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    try {
      return new URL(raw).pathname || '';
    } catch {
      return raw;
    }
  }
  return raw.startsWith('/') ? raw : `/${raw}`;
}

async function loadRedirects(tenantId) {
  const now = Date.now();
  if (cachedRedirects.tenantId === tenantId && now - cachedRedirects.fetchedAt < 60_000) {
    return cachedRedirects.items;
  }

  try {
    const res = await fetch(`${API_URL}/layout-config`, {
      headers: {
        'Content-Type': 'application/json',
        'x-tenant-id': tenantId,
      },
      cache: 'no-store',
    });
    if (!res.ok) throw new Error('Failed to load layout config');
    const config = await res.json();
    const redirects = Array.isArray(config?.seo?.redirects) ? config.seo.redirects : [];
    const normalized = redirects
      .map((r) => ({
        from: normalizePath(r?.from),
        to: String(r?.to || '').trim(),
        permanent: r?.permanent !== false,
      }))
      .filter((r) => r.from && r.to);

    cachedRedirects = {
      fetchedAt: now,
      tenantId,
      items: normalized,
    };
    return normalized;
  } catch {
    cachedRedirects = {
      fetchedAt: now,
      tenantId,
      items: [],
    };
    return [];
  }
}

function shouldSkipLowercase(pathname) {
  if (!pathname) return true;
  if (pathname.startsWith('/_next')) return true;
  if (pathname.startsWith('/api')) return true;
  if (pathname.startsWith('/admin')) return true;
  if (pathname.startsWith('/uploads')) return true;
  if (pathname.startsWith('/assets')) return true;
  if (pathname === '/favicon.ico') return true;
  if (pathname === '/robots.txt') return true;
  if (pathname === '/sitemap.xml') return true;
  if (pathname === '/ads.txt') return true;
  return false;
}

export async function middleware(request) {
  const tenantId = process.env.NEXT_PUBLIC_TENANT_ID || 'sportzpoint';
  // ?tpl=<template> previews a template. Off on the live site; a local preview
  // build can turn it on with NEXT_PUBLIC_ALLOW_TEMPLATE_PREVIEW=1.
  const allowTemplateOverride = process.env.NODE_ENV !== 'production'
    || process.env.NEXT_PUBLIC_ALLOW_TEMPLATE_PREVIEW === '1';
  const templateOverrideParam = allowTemplateOverride ? request.nextUrl.searchParams.get('tpl') : null;
  const templateOverrideCookie = allowTemplateOverride ? request.cookies.get('presstag_tpl')?.value : null;
  const templateOverride = templateOverrideParam || templateOverrideCookie;
  // ?logo=logo|text|both previews the header brand the same way (preview builds only).
  const logoParam = allowTemplateOverride ? request.nextUrl.searchParams.get('logo') : null;
  const logoOverride = ['logo', 'text', 'both'].includes(String(logoParam || request.cookies.get('presstag_logo')?.value || '')) ? String(logoParam || request.cookies.get('presstag_logo')?.value) : null;

  const pathname = request.nextUrl.pathname;
  // Lowercase the letters of the address but leave %XX escapes as they are: an encoded
  // slash (%2F, as in a category slug like football/transfer-news) would otherwise
  // bounce between %2F and %2f forever.
  const withoutEscapes = pathname.replace(/%[0-9A-Fa-f]{2}/g, '');
  if (!shouldSkipLowercase(pathname) && /[A-Z]/.test(withoutEscapes)) {
    const lower = pathname.replace(/(%[0-9A-Fa-f]{2})|[^%]+/g, (part, escape) => (escape ? escape.toUpperCase() : part.toLowerCase()));
    if (lower !== pathname) {
      const target = request.nextUrl.clone();
      target.pathname = lower;
      return NextResponse.redirect(target, { status: 301 });
    }
  }

  const rules = await loadRedirects(tenantId);
  const match = rules.find((r) => r.from === pathname || (r.from.endsWith('/') && r.from.slice(0, -1) === pathname));
  if (match) {
    const base = new URL(request.url);
    const toRaw = String(match.to || '').trim();
    const target = new URL(toRaw, base);
    const shouldPreserveQuery = !toRaw.includes('?') && base.search;
    if (shouldPreserveQuery) target.search = base.search;
    if (target.pathname !== base.pathname || target.search !== base.search) {
      return NextResponse.redirect(target, { status: match.permanent ? 301 : 302 });
    }
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-tenant-id', tenantId);
  if (templateOverride) requestHeaders.set('x-template-id', String(templateOverride));
  if (allowTemplateOverride && logoOverride) requestHeaders.set('x-logo-mode', logoOverride);

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  if (templateOverrideParam) {
    response.cookies.set('presstag_tpl', String(templateOverrideParam), {
      path: '/',
      sameSite: 'lax',
    });
  }
  if (allowTemplateOverride && logoParam) {
    response.cookies.set('presstag_logo', String(logoParam), { path: '/', sameSite: 'lax' });
  }
  return response;
}

export const config = {
  matcher: '/:path*',
};
