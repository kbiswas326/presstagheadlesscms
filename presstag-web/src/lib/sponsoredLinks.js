// Image and media hosts the site serves its own pictures from (see the image
// hosts in next.config.mjs). Links to them are not outbound.
export const SITE_MEDIA_HOSTS = [
  'img-cdn.thepublive.com',
  'img-cdn.publive.online',
  'dmpsza32x691.cloudfront.net',
  'pub-fc6b0668ad0242ec8180d92255407043.r2.dev',
];

// Sponsored (paid guest) posts: mark every outbound link rel="sponsored" so
// search engines pass no ranking credit through it. Runs on the server before
// the article HTML is sent, so crawlers see the final markup.
//
// A link is outbound when its host is not the site's own domain (any subdomain
// counts as the site's, e.g. images or www) and not one of the extra internal
// hosts passed in (API or image hosts). Relative links, #anchors, mailto: and
// tel: are left alone.

// Values that contradict "sponsored" ("dofollow" is not a real value but some
// SEO plugins add it; "follow" likewise).
const DROPPED_REL = new Set(['dofollow', 'follow', 'sponsored', 'noopener']);

const hostOf = (value) => {
  try {
    const raw = String(value || '').trim();
    if (!raw) return '';
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
    return url.hostname.toLowerCase();
  } catch {
    return '';
  }
};

const baseDomain = (host) => String(host || '').toLowerCase().replace(/^www\./, '');

// Hosts treated as the site's own: the site URL plus any extras, each also
// matching its subdomains.
export function sponsoredInternalHosts(siteUrl, extra = []) {
  const hosts = new Set();
  for (const value of [siteUrl, ...extra]) {
    const host = baseDomain(hostOf(value));
    if (host) hosts.add(host);
  }
  return [...hosts];
}

const isInternalHost = (host, internalHosts) => {
  const h = baseDomain(host);
  return internalHosts.some((own) => h === own || h.endsWith(`.${own}`));
};

const ATTR_RE = (name) => new RegExp(`(\\s)${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i');

// Returns the absolute host of an <a> href, or '' when the link is internal by
// form (relative path, anchor, mailto:, tel:, javascript:).
const outboundHost = (href) => {
  const value = String(href || '').trim().replace(/&amp;/gi, '&');
  if (!value) return '';
  if (/^\/\//.test(value)) return hostOf(`https:${value}`);
  if (!/^https?:\/\//i.test(value)) return '';
  return hostOf(value);
};

export function markSponsoredLinks(html, internalHosts = []) {
  const source = String(html || '');
  if (!source.includes('<a') && !source.includes('<A')) return source;
  const own = (Array.isArray(internalHosts) ? internalHosts : []).map(baseDomain).filter(Boolean);

  return source.replace(/<a\b([^>]*)>/gi, (full, attrs) => {
    const hrefMatch = attrs.match(ATTR_RE('href'));
    if (!hrefMatch) return full;
    const host = outboundHost(hrefMatch[3] ?? hrefMatch[4] ?? hrefMatch[5]);
    if (!host || isInternalHost(host, own)) return full;

    const relMatch = attrs.match(ATTR_RE('rel'));
    const existing = relMatch ? String(relMatch[3] ?? relMatch[4] ?? relMatch[5] ?? '') : '';
    const kept = existing
      .split(/\s+/)
      .map((t) => t.trim().toLowerCase())
      .filter((t) => t && !DROPPED_REL.has(t));
    const rel = ['sponsored', 'noopener', ...new Set(kept)].join(' ');

    const nextAttrs = relMatch
      ? attrs.replace(ATTR_RE('rel'), `$1rel="${rel}"`)
      : `${attrs.replace(/\s*\/?\s*$/, (end) => end.includes('/') ? '' : end)} rel="${rel}"`;
    return `<a${nextAttrs}>`;
  });
}
