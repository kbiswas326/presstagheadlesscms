// Who publishes the site, for readers and for Google: the publisher's
// structured data (Organization) and the links to its policy pages.
//
// Policy pages are ordinary custom pages. Each one appears in the footer and
// in the structured data only once a page with its address is published, so
// the site never links to a page that does not exist.
import { fetchWithTenant } from './fetchWithTenant';
import { resolveSiteAssetUrl } from './seo';
import { buildPageUrl } from './urlBuilder';

// Page addresses (slugs) we treat as policy pages, in footer order. Several
// spellings are accepted for the common ones.
export const POLICY_PAGES = [
  { key: 'editorial', slugs: ['editorial-policy', 'editorial-standards'], label: 'Editorial Policy' },
  { key: 'factCheck', slugs: ['fact-checking-policy', 'fact-checking'], label: 'Fact-Checking Policy' },
  { key: 'corrections', slugs: ['corrections-policy', 'corrections'], label: 'Corrections Policy' },
  { key: 'ownership', slugs: ['ownership-and-funding', 'ownership'], label: 'Ownership & Funding' },
  { key: 'sponsored', slugs: ['sponsored-content-policy', 'advertising-policy'], label: 'Sponsored Content Policy' },
  { key: 'privacy', slugs: ['privacy-policy', 'privacy'], label: 'Privacy Policy' },
  { key: 'terms', slugs: ['terms-of-use', 'terms-of-service', 'terms-and-conditions', 'terms'], label: 'Terms of Service' },
];

// Published policy pages: [{ key, label, href }] in POLICY_PAGES order.
export async function getPolicyLinks(config) {
  try {
    const res = await fetchWithTenant('/posts?status=published&type=custompage&limit=100&lite=1', { next: { revalidate: 300 } });
    if (!res.ok) return [];
    const data = await res.json();
    const pages = Array.isArray(data) ? data : (data?.posts || []);
    const bySlug = new Map(pages.filter((p) => p?.slug).map((p) => [String(p.slug).toLowerCase(), p]));
    const structure = config?.seo?.pageUrlStructure || '/{slug}';
    const links = [];
    for (const policy of POLICY_PAGES) {
      const page = policy.slugs.map((s) => bySlug.get(s)).find(Boolean);
      if (!page) continue;
      const href = buildPageUrl(page, structure);
      if (href) links.push({ key: policy.key, label: policy.label, href });
    }
    return links;
  } catch {
    return [];
  }
}

// First value that is a real image address. The admin can store the logo as
// inline image data ("data:..."), which is no use as a link.
export function firstImageUrl(...values) {
  for (const value of values) {
    const raw = value && typeof value === 'object' ? value.url || value.src || '' : value;
    const s = String(raw || '').trim();
    if (!s || /^data:/i.test(s)) continue;
    const resolved = resolveSiteAssetUrl(s);
    if (resolved) return resolved;
  }
  return '';
}

export function publisherLogoOf(config) {
  const b = config?.branding || {};
  return firstImageUrl(b.logo, b.logoLight, b.favicon, b.fallbackImage);
}

export function siteOriginOf(config, fallbackOrigin = '') {
  for (const value of [config?.branding?.siteUrl, process.env.NEXT_PUBLIC_SITE_URL, process.env.SITE_URL, fallbackOrigin]) {
    const v = String(value || '').trim();
    if (!v) continue;
    try {
      return new URL(/^https?:\/\//i.test(v) ? v : `https://${v.replace(/^\/\//, '')}`).origin;
    } catch {}
  }
  return '';
}

export const organizationId = (origin) => `${origin}/#organization`;

const absolute = (value, origin) => {
  if (!value) return undefined;
  try { return new URL(value, origin).toString(); } catch { return undefined; }
};

// schema.org NewsMediaOrganization for the whole site, from the settings
// the admin already has (branding, footer contact, social links).
export function buildOrganization(config, origin, policyLinks = [], socialLinks = []) {
  if (!origin) return null;
  const b = config?.branding || {};
  const f = config?.footer || {};
  const name = String(b.siteTitle || '').trim() || 'PressTag';
  const legalName = String(b.legalName || '').trim();
  // Company registration number (in India, the CIN) from Admin > Customization > Branding.
  const companyId = String(b.companyId || '').trim();
  // "Name, Name" or a list, from Admin > Customization > Branding.
  const founders = (Array.isArray(b.founders) ? b.founders : String(b.founders || '').split(/[,;\n]/))
    .map((n) => String(n || '').trim())
    .filter(Boolean)
    .map((n) => ({ '@type': 'Person', name: n }));
  const logo = absolute(publisherLogoOf(config), origin);
  const email = String(f.contactEmail || '').trim();
  const telephone = String(f.contactPhone || '').trim();
  const address = String(f.contactAddress || '').trim();
  const sameAs = [...new Set((Array.isArray(socialLinks) ? socialLinks : [])
    .map((l) => String(l?.url || '').trim())
    .filter((u) => /^https?:\/\//i.test(u)))];
  const policy = Object.fromEntries(policyLinks.map((l) => [l.key, absolute(l.href, origin)]));

  return {
    '@type': 'NewsMediaOrganization',
    '@id': organizationId(origin),
    name,
    ...(legalName ? { legalName } : {}),
    ...(companyId ? { identifier: { '@type': 'PropertyValue', propertyID: /^[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$/.test(companyId) ? 'CIN' : 'Company registration number', value: companyId } } : {}),
    ...(founders.length ? { founder: founders } : {}),
    url: `${origin}/`,
    ...(logo ? { logo: { '@type': 'ImageObject', url: logo } } : {}),
    ...(email ? { email } : {}),
    ...(telephone ? { telephone } : {}),
    ...(address ? { address } : {}),
    ...(email || telephone ? {
      contactPoint: [{
        '@type': 'ContactPoint',
        contactType: 'customer support',
        ...(email ? { email } : {}),
        ...(telephone ? { telephone } : {}),
      }],
    } : {}),
    ...(sameAs.length ? { sameAs } : {}),
    ...(policy.editorial ? { publishingPrinciples: policy.editorial } : {}),
    ...(policy.factCheck ? { verificationFactCheckingPolicy: policy.factCheck } : {}),
    ...(policy.corrections ? { correctionsPolicy: policy.corrections } : {}),
    ...(policy.ownership ? { ownershipFundingInfo: policy.ownership } : {}),
    ...(policy.editorial ? { ethicsPolicy: policy.editorial } : {}),
  };
}

export function jsonLdString(data) {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}
