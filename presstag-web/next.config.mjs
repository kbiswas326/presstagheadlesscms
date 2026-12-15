import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare';
import { PHASE_PRODUCTION_BUILD } from 'next/constants.js';
import { applySiteBuildEnv } from './site-build-env.mjs';

/** @type {import('next').NextConfig} */
const nextConfig = {
  productionBrowserSourceMaps: false,
  // Put the site's CSS straight into the page instead of separate files the
  // browser must download before it can show anything (faster first paint/LCP).
  experimental: { inlineCss: true },
  // Put the title, description, canonical and og: tags in the <head> for every
  // visitor, instead of streaming them into the <body> after the page starts.
  // Crawlers (Googlebot, Bingbot, social previews) then always find them where
  // they look. Pages are cached at the edge, so the wait is rarely felt, and one
  // setting for everyone keeps one cached copy per page.
  htmlLimitedBots: /.*/,
  images: {
    loader: 'custom',
    loaderFile: './src/lib/cloudflareImageLoader.js',
    remotePatterns: [
      {
        protocol: 'http',
        hostname: 'localhost',
        port: '5000',
      },
      {
        protocol: 'http',
        hostname: 'localhost',
        port: '5001',
      },
      {
        protocol: 'http',
        hostname: '127.0.0.1',
        port: '5000',
      },
      {
        protocol: 'http',
        hostname: '127.0.0.1',
        port: '5001',
      },
      {
        protocol: 'http',
        hostname: 'localhost',
      },
      {
        protocol: 'https',
        hostname: 'dev.sportzpoint.com',
      },
      {
        protocol: 'https',
        hostname: 'sportzpoint.com',
      },
      {
        protocol: 'https',
        hostname: 'www.sportzpoint.com',
      },
      {
        protocol: 'https',
        hostname: 'img.youtube.com',
      },
      {
        protocol: 'https',
        hostname: 'i.ytimg.com',
      },
      {
        protocol: 'https',
        hostname: 'img-cdn.thepublive.com',
      },
      {
        protocol: 'https',
        hostname: 'pbs.twimg.com',
      },
      {
        protocol: 'https',
        hostname: 'editorial.uefa.com',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
      {
        protocol: 'https',
        hostname: 'dmpsza32x691.cloudfront.net',
      },
      {
        protocol: 'https',
        hostname: 'pub-fc6b0668ad0242ec8180d92255407043.r2.dev',
      },
    ],
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
          // Browsers always use https for this site (1 year). Subdomains are not included.
          { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
          // Safe security policy: blocks old plugins, <base> tag hijacks and framing by other
          // sites, and loads any http:// asset over https. It does NOT limit scripts or images,
          // so ads, analytics and social embeds keep working.
          {
            key: 'Content-Security-Policy',
            value: "base-uri 'self'; object-src 'none'; frame-ancestors 'self'; upgrade-insecure-requests",
          },
        ],
      },
    ];
  },
};

initOpenNextCloudflareForDev();

// The tenant and API go into the built code, so a production build must have them.
// Local development (npm run dev) keeps its own settings.
export default function config(phase) {
  if (phase === PHASE_PRODUCTION_BUILD) applySiteBuildEnv();
  return nextConfig;
}
