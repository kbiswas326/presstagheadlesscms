import openNext from "./.open-next/worker.js";
import { TAG_REDIRECTS_BY_TENANT } from "./tenant-redirects.js";
import { hasBadPercentEncoding } from "./bad-path.js";

// Site settings come from this Worker's variables (see wrangler.jsonc), so the
// same code can serve any PressTag tenant:
//   SITE_TENANT_ID       tenant id sent to the backend (e.g. sportzpoint)
//   SITE_CANONICAL_HOST  main address; www.<host> is redirected to it
//   SITE_API_URL         backend base URL ending in /api (used by live blogs)
function siteFromEnv(env) {
  return {
    tenantId: String(env.SITE_TENANT_ID || "").trim().toLowerCase(),
    canonicalHost: String(env.SITE_CANONICAL_HOST || "").trim().toLowerCase(),
    apiUrl: String(env.SITE_API_URL || "").trim().replace(/\/+$/, ""),
  };
}

const STALE = 86400; // seconds an old copy may be served while refreshing (normal pages only)

const SKIP = /^\/(api|admin|preview|_next\/data)(\/|$)/;

// Live pages are never cached. This catches them by URL even without the page marker.
const LIVE_URL = /(live-updates|liveblog|live-blog|\/live\/|scorecard|match-centre)/i;
// The page itself declares it is live with <meta name="x-live" content="1">
const LIVE_MARKER = 'name="x-live"';

const KEEP = [
  "link",
  "x-frame-options",
  "x-content-type-options",
  "referrer-policy",
  "permissions-policy",
  "cross-origin-opener-policy",
  "strict-transport-security",
  "content-security-policy",
  "content-language",
];

const TRACKING = /^(utm_|fbclid$|gclid$|msclkid$|yclid$|twclid$|igshid$|mc_|_ga|ref$|ref_src$)/i;

// ---- Requests answered before the site is rendered ----

// Scanner bots looking for WordPress, PHP or leaked config files. None of these
// exist on this site, so answer with a plain 404 instead of building a page.
const SCANNER =
  /(\.(php\d?|phtml|aspx?|jsp|cgi|env|ini|sql|bak|old|orig|swp|ds_store)(\/|$))|^\/(wp-[^\/]*|wordpress|\.git|\.env|\.aws|\.ssh|\.svn|\.vscode|\.idea|cgi-bin|phpmyadmin|pma|vendor\/phpunit|xmlrpc)(\/|$|\.)/i;

function scannerNotFound() {
  return new Response("Not found", {
    status: 404,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=86400",
      "x-edge-cache": "BLOCKED-SCAN",
    },
  });
}

// Addresses from the old site (Publive/WordPress style) that have a new home.
// Returns a path to redirect to, or "" when nothing applies.
function legacyRedirect(pathname) {
  // The Google News sitemap is a page of its own (src/app/news-sitemap.xml).
  if (pathname === "/news-sitemap.xml") return "";
  // Old sitemap names -> the one sitemap
  if (/^\/(sitemap[-_]index|news[-_]sitemap|sitemap[-_][a-z0-9_-]+|[a-z0-9_-]+[-_]sitemap\d*)\.xml(\.gz)?$/i.test(pathname)) return "/sitemap.xml";
  if (/^\/sitemaps?\//i.test(pathname)) return "/sitemap.xml";
  // RSS: /rss, /feed/, /cricket/feed, /rss.xml, /feed.xml -> /feed
  if (pathname !== "/feed" && /^\/(.+\/)?(feed|rss)(\.xml)?\/?$/i.test(pathname)) return "/feed";
  // AMP copies: /some-article/amp or /amp -> the normal page
  const amp = pathname.match(/^(.*?)\/amp\/?$/i);
  if (amp) return amp[1] || "/";
  // WordPress-style paging: /page/2, /cricket/page/3 -> first page of that listing
  const paged = pathname.match(/^(.*?)\/page\/\d+\/?$/i);
  if (paged) return paged[1] || "/";
  // Old date archives: /2023/03/01, /2022/05 -> home (the new site has no date pages)
  if (/^\/(19|20)\d{2}(\/\d{1,2}){0,2}\/?$/.test(pathname)) return "/";
  // The old site's book shop (WooCommerce): no new equivalent -> home
  if (/^\/(product-tag|product-category|product|shop|cart|checkout|my-account|sports-book-store)(\/|$)/i.test(pathname)) return "/";
  // Old app links: /football/home, /football/score/home -> the section (then its category page)
  const sectionHome = pathname.match(/^\/([a-z0-9-]+)\/(score\/)?home\/?$/i);
  if (sectionHome) return "/" + sectionHome[1];
  // Icons phones and browsers ask for by name
  if (/^\/apple-touch-icon(-precomposed)?(-\d+x\d+)?\.png$/i.test(pathname)) return "/favicon.ico";
  return "";
}


// ---- Live blog updates: shared 5-second cache ----
const LIVE_API = /^\/_live\/posts\/slug\/([A-Za-z0-9._%-]+)$/;
const LIVE_API_FRESH = 5;    // seconds a live API answer is shared between readers
const LIVE_API_GRACE = 60;   // if Railway fails, an answer this young may still be served

async function fetchLiveOrigin(slug, site) {
  return fetch(`${site.apiUrl}/posts/slug/${slug}`, {
    headers: { "x-tenant-id": site.tenantId, accept: "application/json" },
  });
}

async function liveApi(slug, ctx, site, origin) {
  if (!site.apiUrl || !site.tenantId) {
    return new Response(JSON.stringify({ error: "Live updates not configured" }), {
      status: 503,
      headers: { "content-type": "application/json", "cache-control": "no-store" },
    });
  }
  try {
    const cache = caches.default;
    const key = new Request(origin + "/_live-cache/" + slug);

    let oldBody = null;
    let oldType = "application/json";
    const hit = await cache.match(key);
    if (hit) {
      const age = (Date.now() - Number(hit.headers.get("x-cached-at") || 0)) / 1000;
      if (age <= LIVE_API_GRACE) {
        oldBody = await hit.arrayBuffer();
        oldType = hit.headers.get("content-type") || oldType;
        if (age <= LIVE_API_FRESH) {
          return new Response(oldBody, {
            status: 200,
            headers: {
              "content-type": oldType,
              "cache-control": "public, max-age=0, must-revalidate",
              "x-live-cache": "HIT",
            },
          });
        }
      }
    }

    let res = null;
    try {
      res = await fetchLiveOrigin(slug, site);
    } catch {}

    if (!res || res.status !== 200) {
      if (oldBody) {
        return new Response(oldBody, {
          status: 200,
          headers: {
            "content-type": oldType,
            "cache-control": "public, max-age=0, must-revalidate",
            "x-live-cache": "STALE",
          },
        });
      }
      return new Response("Upstream error", {
        status: res ? res.status : 502,
        headers: { "cache-control": "no-store" },
      });
    }

    const body = await res.arrayBuffer();
    const type = res.headers.get("content-type") || "application/json";

    // Wait for the save to finish (a background save was not reliable)
    let putErr = "";
    try {
      await cache.put(
        key,
        new Response(body, {
          status: 200,
          headers: {
            "content-type": type,
            "cache-control": `public, s-maxage=${LIVE_API_GRACE + 30}`,
            "x-cached-at": String(Date.now()),
          },
        })
      );
    } catch (e) {
      putErr = String(e && e.message ? e.message : e).replace(/[^\x20-\x7E]/g, "?").slice(0, 120);
    }

    const out = new Response(body, {
      status: 200,
      headers: {
        "content-type": type,
        "cache-control": "public, max-age=0, must-revalidate",
        "x-live-cache": "MISS",
      },
    });
    if (putErr) out.headers.set("x-live-put-error", putErr);
    return out;
  } catch (e) {
    // Never crash: fall back to a plain pass-through and report why
    const msg = String(e && e.message ? e.message : e).replace(/[^\x20-\x7E]/g, "?").slice(0, 150);
    try {
      const res = await fetchLiveOrigin(slug, site);
      const body = await res.arrayBuffer();
      return new Response(body, {
        status: res.status,
        headers: {
          "content-type": res.headers.get("content-type") || "application/json",
          "cache-control": "no-store",
          "x-live-cache": "ERROR",
          "x-live-error": msg,
        },
      });
    } catch {
      return new Response("Bad gateway", {
        status: 502,
        headers: { "cache-control": "no-store", "x-live-error": msg },
      });
    }
  }
}

// ---- Normal pages ----
function freshFor(pathname) {
  if (
    pathname === "/" ||
    pathname.startsWith("/category/") ||
    pathname.startsWith("/tag/") ||
    pathname.startsWith("/tags/")
  ) return 60;
  return 300;
}

// Ads are chosen per visitor country, so each country gets its own cached copy.
function visitorCountry(request) {
  const c = String(request.headers.get("cf-ipcountry") || "").toUpperCase();
  return /^[A-Z]{2}$/.test(c) && c !== "XX" && c !== "T1" ? c : "";
}

// Age-verified visitors may see age-gated ads, so their pages are never shared.
const AGE_COOKIE = /(?:^|;\s*)pt-verified-age=/;

// Id of the running deploy (Cloudflare version metadata). Stored with each cached page.
function deployId(env) {
  return (env.CF_VERSION_METADATA && env.CF_VERSION_METADATA.id) || "dev";
}

function cacheKeyFor(url, request) {
  const u = new URL(url.href);
  for (const k of Array.from(u.searchParams.keys())) {
    if (TRACKING.test(k)) u.searchParams.delete(k);
  }
  u.searchParams.sort();
  u.searchParams.set("__cc", visitorCountry(request));
  u.hash = "";
  return new Request(u.toString(), { method: "GET" });
}

async function fetchAndStore(request, env, ctx, cache, key, pathname) {
  const res = await openNext.fetch(request, env, ctx);
  // The page moved or is gone (e.g. a post's URL was changed): drop the stored copy,
  // or the old page would keep being served as STALE for up to a day.
  if ([301, 302, 307, 308, 404, 410].includes(res.status)) ctx.waitUntil(cache.delete(key));
  if (res.status !== 200 || res.headers.has("set-cookie")) return res;

  const body = await res.arrayBuffer();
  const type = res.headers.get("content-type") || "text/html; charset=utf-8";
  const html = type.includes("text/html") ? new TextDecoder().decode(body) : "";

  // Missing page that Next.js streamed with status 200: return a real 404, do not store it.
  // The marker comes either as <template data-dgst="NEXT_HTTP_ERROR_FALLBACK;404"> or, when
  // the page was still loading, inside a script as $RX("B:0","NEXT_HTTP_ERROR_FALLBACK;404").
  if (html.includes("NEXT_HTTP_ERROR_FALLBACK;404")) {
    ctx.waitUntil(cache.delete(key));
    const nf = new Response(body, { status: 404, headers: res.headers });
    nf.headers.delete("content-length");
    nf.headers.set("Cache-Control", "public, max-age=0, must-revalidate");
    nf.headers.set("x-edge-cache", "SOFT404-FIXED");
    return nf;
  }

  // Redirect that Next.js streamed with status 200: send a real redirect, do not store it
  const rd = html.match(/NEXT_REDIRECT;[a-z]+;([^;"\\]+);(30[1-8]);/);
  if (rd) {
    ctx.waitUntil(cache.delete(key));
    const target = new URL(rd[1].replace(/&amp;/g, "&"), request.url).toString();
    return new Response(null, {
      status: Number(rd[2]),
      headers: { Location: target, "Cache-Control": "public, max-age=300", "x-edge-cache": "REDIRECT-FIXED" },
    });
  }

  // Live page: never store it, and remove any older stored copy
  if (html.includes(LIVE_MARKER)) {
    ctx.waitUntil(cache.delete(key));
    const live = new Response(body, res);
    live.headers.delete("content-length");
    live.headers.set("x-edge-cache", "BYPASS-LIVE");
    return live;
  }

  const fresh = freshFor(pathname);
  const storedHeaders = new Headers({
    "content-type": type,
    "cache-control": `public, s-maxage=${fresh + STALE}`,
    "x-edge-cached-at": String(Date.now()),
    "x-edge-fresh": String(fresh),
    "x-edge-build": deployId(env),
  });
  for (const name of KEEP) {
    const v = res.headers.get(name);
    if (v) storedHeaders.set(name, v);
  }

  let err = "";
  try {
    await cache.put(key, new Response(body, { status: 200, headers: storedHeaders }));
  } catch (e) {
    err = String(e && e.message ? e.message : e).slice(0, 120);
  }

  const out = new Response(body, res);
  out.headers.delete("content-length");
  out.headers.set("Cache-Control", "public, max-age=60");
  out.headers.set("x-edge-cache", "MISS");
  if (err) out.headers.set("x-edge-cache-err", err);
  return out;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    const site = siteFromEnv(env);

    // One main address: send www to the non-www site
    if (site.canonicalHost && url.hostname === "www." + site.canonicalHost) {
      return Response.redirect("https://" + site.canonicalHost + url.pathname + url.search, 301);
    }

    // Scanner bots: plain 404 without rendering anything
    if (SCANNER.test(url.pathname)) return scannerNotFound();

    // Broken percent-encoding ("/abc%"): "not found", not a server error
    if (hasBadPercentEncoding(url.pathname)) {
      return new Response("Not found", {
        status: 404,
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600", "x-edge-cache": "BAD-URL" },
      });
    }

    // Old-site addresses with a new home
    if (request.method === "GET" || request.method === "HEAD") {
      const legacy = legacyRedirect(url.pathname);
      if (legacy && legacy !== url.pathname) {
        return new Response(null, {
          status: 301,
          headers: {
            Location: url.origin + legacy + url.search,
            "Cache-Control": "public, max-age=86400",
            "x-edge-cache": "LEGACY-REDIRECT",
          },
        });
      }
    }

    // Live blog updates API (checked first)
    const liveMatch = url.pathname.match(LIVE_API);
    if (liveMatch && request.method === "GET") return liveApi(liveMatch[1], ctx, site, url.origin);

    // Old tag addresses: permanent redirect to the new one
    const tagMatch = url.pathname.match(/^\/tags?\/([^\/]+)\/?$/);
    if (tagMatch && request.method === "GET") {
      let tagKey = "";
      try { tagKey = decodeURIComponent(tagMatch[1]).toLowerCase(); } catch {}
      const tagRedirects = TAG_REDIRECTS_BY_TENANT[site.tenantId] || {};
      const to = tagKey && Object.prototype.hasOwnProperty.call(tagRedirects, tagKey) ? tagRedirects[tagKey] : "";
      if (to) return Response.redirect(url.origin + to, 301);
    }

    const cacheable =
      request.method === "GET" &&
      !request.headers.get("rsc") &&
      !request.headers.get("next-router-prefetch") &&
      !AGE_COOKIE.test(request.headers.get("cookie") || "") &&
      !SKIP.test(url.pathname) &&
      !LIVE_URL.test(url.pathname);

    if (!cacheable) return openNext.fetch(request, env, ctx);

    const cache = caches.default;
    const key = cacheKeyFor(url, request);

    const hit = await cache.match(key);
    if (hit) {
      const fresh = Number(hit.headers.get("x-edge-fresh")) || freshFor(url.pathname);
      const age = (Date.now() - Number(hit.headers.get("x-edge-cached-at") || 0)) / 1000;

      // A copy saved by an older deploy points to files that are gone: render a new one.
      const sameDeploy = hit.headers.get("x-edge-build") === deployId(env);
      if (sameDeploy && age <= fresh + STALE) {
        const out = new Response(hit.body, hit);
        out.headers.set("Cache-Control", "public, max-age=60");
        if (age > fresh) {
          out.headers.set("x-edge-cache", "STALE");
          ctx.waitUntil(
            fetchAndStore(new Request(request), env, ctx, cache, key, url.pathname).catch(() => {})
          );
        } else {
          out.headers.set("x-edge-cache", "HIT");
        }
        return out;
      }
    }

    return fetchAndStore(request, env, ctx, cache, key, url.pathname);
  },
};