// Backend address without a trailing /api (e.g. https://xyz.up.railway.app).
// Image links reuse NEXT_PUBLIC_API_URL, so NEXT_PUBLIC_API_URL_IMG is optional.
const backendOrigin = String(
  process.env.NEXT_PUBLIC_API_URL_IMG || process.env.NEXT_PUBLIC_API_URL || ''
)
  .trim()
  .replace(/\/+$/, '')
  .replace(/\/api$/, '');

/** @type {import('next').NextConfig} */
const nextConfig = {
  env: backendOrigin ? { NEXT_PUBLIC_API_URL_IMG: backendOrigin } : {},

  images: {
    remotePatterns: [
      {
        protocol: "http",
        hostname: "localhost",
        port: "5000",
        pathname: "/uploads/**",
      },
    ],
  },

  // ✅ IMPORTANT: prevent build from failing due to ESLint errors
  eslint: {
    ignoreDuringBuilds: true,
  },
};

export default nextConfig;
import('@opennextjs/cloudflare').then(m => m.initOpenNextCloudflareForDev());
