/// web/src/app/layout.js | This file defines the root layout for the PressTag web application. It sets up the HTML structure, including the head and body elements, and applies global styles and fonts. The layout also fetches configuration data for the site, such as branding and ad blocks, from the backend API. It includes components for Google Analytics, scroll-to-top functionality, and a client-side layout component that wraps around the main content. The layout is designed to be responsive and supports dynamic metadata generation based on the fetched configuration.
import Script from "next/script";
import "./globals.css";
import "../styles/scrollbar-hide.css";
import { inter } from '../lib/fonts';
import { THEME_FONT_VARIABLES } from '../themes/fonts';
import { cookies, headers } from 'next/headers';
import LayoutClient from "../components/LayoutClient";
import GoogleAnalytics from "../components/GoogleAnalytics";
import ScrollToTop from "../components/ScrollToTop";
import { AdProvider } from '../context/AdContext';
import { fetchWithTenant, fetchLayoutConfig } from '../lib/fetchWithTenant';
import { buildOpenGraphImage, resolveSiteAssetUrl } from '../lib/seo';
import { renderHtmlInjection } from '../lib/htmlInjections';
import { resolveTemplateId } from '../lib/templates';
import { buildOrganization, getPolicyLinks, jsonLdString, siteOriginOf } from '../lib/organization';
import { socialLinksOf } from '../themes/FollowNewsletter';


export async function generateMetadata() {
  const config = await getLayoutConfig();
  const siteTitle = config?.branding?.siteTitle || 'PressTag';
  const siteTagline = config?.branding?.siteTagline || '';
  const siteUrlFromConfig = String(config?.branding?.siteUrl || '').trim();
  const googleSiteVerification = String(config?.analytics?.googleSiteVerification || '').trim();
  const facebookAppId = String(config?.analytics?.facebookAppId || '').trim();

  let metadataBase;
  try {
    const explicit = String(process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL || '').trim();
    const inferred = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '';
    let base = siteUrlFromConfig || explicit || inferred;
    if (!base) {
      try {
        const h = await headers();
        const host = String(h.get('x-forwarded-host') || h.get('host') || '').trim();
        const proto = String(h.get('x-forwarded-proto') || 'https').trim() || 'https';
        if (host) base = `${proto}://${host}`;
      } catch {}
    }
    const normalizedBase = (() => {
      const v = String(base || '').trim();
      if (!v) return '';
      if (v.startsWith('http://') || v.startsWith('https://')) return v;
      if (v.startsWith('//')) return `https:${v}`;
      return `https://${v}`;
    })();
    metadataBase = new URL(normalizedBase || 'http://localhost:3000');
  } catch {}
  
  const title = config?.seo?.homeMetaTitle || (siteTagline ? `${siteTitle} - ${siteTagline}` : siteTitle);
  const description = config?.seo?.homeMetaDescription || config?.footer?.companyDescription || "Get the latest sports news, live scores, and updates from the world of Cricket, Football, Tennis, Hockey, and more.";
  const iconUrl = resolveSiteAssetUrl(config?.branding?.favicon || config?.branding?.logo || '/favicon.ico');
  const ogImage = resolveSiteAssetUrl(
    config?.seo?.defaultOgImage ||
    config?.branding?.fallbackImage ||
    config?.branding?.logo ||
    '/favicon.ico'
  );

  return {
    metadataBase,
    title: {
      default: title,
      template: `%s | ${siteTitle}`
    },
    description: description,
    icons: {
      icon: iconUrl,
      shortcut: iconUrl,
      apple: iconUrl,
    },
    verification: {
      google: googleSiteVerification || undefined,
    },
    // Let Google show large pictures (needed for Discover), full snippets and
    // video previews. Pages that set their own robots (search, unsubscribe,
    // paged tag lists) replace this.
    robots: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
    openGraph: {
      title,
      description,
      siteName: siteTitle,
      images: buildOpenGraphImage(ogImage),
      type: 'website',
      appId: facebookAppId || undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: ogImage ? [ogImage] : undefined,
    }
  };
}

export async function generateViewport() {
  const config = await getLayoutConfig();
  const primaryColor = String(config?.branding?.primaryColor || '').trim();
  return {
    width: 'device-width',
    initialScale: 1,
    themeColor: primaryColor || undefined,
  };
}

async function getLayoutConfig() {
  try {
    const res = await fetchLayoutConfig();
    if (res.ok) return res.json();
  } catch(e) { console.error(e); }
  return null;
}

async function getAds() {
  try {
    const res = await fetchWithTenant('/ad-blocks', { next: { revalidate: 60 } });
    if (res.ok) return res.json();
  } catch(e) { console.error(e); }
  return [];
}

function filterAdsForAudience(ads, { country, age, today }) {
  return ads.filter(ad => {
    const conditions = ad.displayConditions || {};
    const countries = Array.isArray(conditions.countries)
      ? conditions.countries.map(value => String(value).toUpperCase())
      : [];
    if (countries.length > 0) {
      const countryMatches = countries.includes(country);
      if (conditions.countryMode === 'exclude' ? countryMatches : !country || !countryMatches) return false;
    }

    const hasMinimumAge = conditions.minimumAge !== undefined && conditions.minimumAge !== '';
    const hasMaximumAge = conditions.maximumAge !== undefined && conditions.maximumAge !== '';
    if (hasMinimumAge || hasMaximumAge) {
      if (!Number.isInteger(age) || age < 0 || age > 120) return false;
      const minimumAge = Number(conditions.minimumAge);
      const maximumAge = Number(conditions.maximumAge);
      if (hasMinimumAge && (!Number.isInteger(minimumAge) || minimumAge < 0 || minimumAge > 120 || age < minimumAge)) return false;
      if (hasMaximumAge && (!Number.isInteger(maximumAge) || maximumAge < 0 || maximumAge > 120 || age > maximumAge)) return false;
      if (hasMinimumAge && hasMaximumAge && minimumAge > maximumAge) return false;
    }

    const hasValidDate = value =>
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value;
    if (conditions.startDate && (!hasValidDate(conditions.startDate) || today < conditions.startDate)) return false;
    if (conditions.endDate && (!hasValidDate(conditions.endDate) || today > conditions.endDate)) return false;
    return true;
  });
}

async function getHtmlInjections() {
  try {
    const res = await fetchWithTenant('/html-injections', { next: { revalidate: 60 } });
    if (res.ok) {
      const data = await res.json();
      return data?.htmlInjections || null;
    }
  } catch(e) { console.error(e); }
  return null;
}

export default async function RootLayout({ children }) {
  const [config, ads, htmlInjections] = await Promise.all([
    getLayoutConfig(),
    getAds(),
    getHtmlInjections(),
  ]);
  const faviconHref = resolveSiteAssetUrl(config?.branding?.favicon || config?.branding?.logo || '/favicon.ico');
  const faviconVersion = config?.updatedAt ? new Date(config.updatedAt).getTime() : '';
  const faviconUrl = faviconHref
    ? `${faviconHref}${faviconVersion ? `${faviconHref.includes('?') ? '&' : '?'}v=${faviconVersion}` : ''}`
    : '';
  const primaryColor = config?.branding?.primaryColor || '#006356';
  const h = await headers();
  const templateOverride = h.get('x-template-id');
  const templateId = resolveTemplateId(templateOverride || config?.branding?.templateId);
  // Preview builds only (see middleware): try the header as logo, text or both.
  const logoModeOverride = h.get('x-logo-mode');
  const pageConfig = logoModeOverride && config
    ? { ...config, branding: { ...(config.branding || {}), logoDisplayMode: logoModeOverride } }
    : config;
  const countryHeader = h.get('cf-ipcountry') || h.get('x-vercel-ip-country') || '';
  const visitorCountry = /^[A-Za-z]{2}$/.test(countryHeader) &&
    !['XX', 'T1'].includes(countryHeader.toUpperCase())
    ? countryHeader.toUpperCase()
    : '';
  // Who publishes the site (name, company, contact, policies), on every page.
  const requestHost = String(h.get('x-forwarded-host') || h.get('host') || '').trim();
  const siteOrigin = siteOriginOf(config, requestHost ? `https://${requestHost}` : '');
  const organization = config
    ? buildOrganization(config, siteOrigin, await getPolicyLinks(config), socialLinksOf(config))
    : null;
  const ageCookie = (await cookies()).get('pt-verified-age')?.value || '';
  const visitorAge = ageCookie ? Number(ageCookie) : NaN;
  const audienceAds = filterAdsForAudience(ads, {
    country: visitorCountry,
    age: visitorAge,
    today: new Date().toISOString().slice(0, 10),
  });

  return (
    <html lang="en" data-template={templateId} className={`${inter.variable} ${THEME_FONT_VARIABLES[templateId] || ''}`} style={{ '--primary-color': primaryColor }}>
      <head>
        {faviconUrl ? (
          <>
            <link rel="icon" href={faviconUrl} />
            <link rel="shortcut icon" href={faviconUrl} />
            <link rel="apple-touch-icon" href={faviconUrl} />
          </>
        ) : null}
        {/* Lets readers add the site to their Home Screen (needed for alerts on iPhone). */}
        <link rel="manifest" href="/manifest.json" />
        {/* Tells feed readers and news apps where the RSS feed is. */}
        <link rel="alternate" type="application/rss+xml" title={config?.branding?.siteTitle || 'News'} href={siteOrigin ? `${siteOrigin}/feed` : '/feed'} />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content={config?.branding?.siteTitle || 'News'} />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        {renderHtmlInjection(htmlInjections?.head)}
        <GoogleAnalytics measurementId={config?.analytics?.gaMeasurementId} />
        {renderHtmlInjection(htmlInjections?.headEnd)}
      </head>
      <body className="flex flex-col min-h-screen">
        {renderHtmlInjection(htmlInjections?.bodyStart)}
        {organization ? (
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString({ '@context': 'https://schema.org', ...organization }) }} />
        ) : null}
        <ScrollToTop />
        <AdProvider ads={audienceAds}>
            <LayoutClient config={pageConfig} templateId={templateId}>
              {children}
            </LayoutClient>
        </AdProvider>
        {renderHtmlInjection(htmlInjections?.bodyEnd)}
      </body>
    </html>
  );
}
