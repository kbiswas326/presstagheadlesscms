/// admin> app> layout.js | Root layout component for the Presstag admin dashboard. This component sets up the overall structure of the admin interface, including global styles, context providers for user and theme management, and a toaster for notifications. It wraps the main content of the admin pages with a consistent layout and styling, ensuring a cohesive user experience across all admin pages. The layout also includes support for dark mode and responsive design to enhance usability on different devices. //
import "./globals.css";
import { Toaster } from 'react-hot-toast';
import { UserProvider } from "./context/UserContext";
import { ThemeProvider } from "./context/ThemeContext";
import LayoutContent from "./LayoutContent";
import { headers } from "next/headers";
import { Inter } from "next/font/google";
import { getAppName } from "../lib/siteTitle.server";

const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-inter" });

const normalizeApiBase = (raw) => {
  const trimmed = String(raw || "").trim().replace(/\/+$/, "");
  if (!trimmed) return "http://localhost:5000/api";
  if (trimmed.endsWith("/api")) return trimmed;
  return `${trimmed}/api`;
};

const API_BASE = '/api/backend';

const resolveTenantIdFromHost = (host) => {
  const envTenant = String(process.env.NEXT_PUBLIC_TENANT_ID || "").trim();
  if (envTenant) return envTenant;

  const h = String(host || "").toLowerCase();
  if (h.includes("sportzpoint")) return "sportzpoint";
  if (h.includes("presstag")) return "presstag";
  return "presstag";
};

async function getTenantSiteTitle(tenantId) {
  try {
    const res = await fetch(`${API_BASE}/layout-config`, {
      headers: {
        "Content-Type": "application/json",
        "x-tenant-id": tenantId,
      },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const cfg = await res.json();
    const title = String(cfg?.branding?.siteTitle || "").trim();
    return title || null;
  } catch {
    return null;
  }
}

export async function generateMetadata() {
  const h = await headers();
  const host = h.get("host") || "";
  const tenantId = resolveTenantIdFromHost(host);
  const siteTitle = (await getTenantSiteTitle(tenantId)) || tenantId;
  const suffix = `${siteTitle} | PressTag`;
  const proto = h.get("x-forwarded-proto") || "https";
  const { name: appName } = await getAppName(`${proto}://${host || "localhost"}`, host);

  return {
    title: {
      default: `Dashboard - ${suffix}`,
      template: `%s - ${suffix}`,
    },
    description: "CMS Dashboard Layout",
    appleWebApp: { capable: true, title: appName, statusBarStyle: "default" },
    icons: {
      icon: [{ url: "/favicon.ico?v=presstag", type: "image/png" }],
      shortcut: [{ url: "/favicon.ico?v=presstag", type: "image/png" }],
      apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    },
  };
}

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={inter.variable}>
      <head>
        <link rel="icon" href="/favicon.ico?v=presstag" type="image/png" sizes="32x32" />
        <link rel="icon" href="/favicon.ico?v=presstag" type="image/png" sizes="16x16" />
        <link rel="shortcut icon" href="/favicon.ico?v=presstag" type="image/png" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        {/* Add to Home Screen: opens full-screen like an app on phones */}
        <link rel="manifest" href="/manifest.webmanifest" />
        <meta name="theme-color" content="#ffffff" />
        <meta name="mobile-web-app-capable" content="yes" />
      </head>
      <body className="font-sans antialiased text-gray-900 bg-gray-50 dark:bg-gray-950 h-screen max-md:h-[100dvh] overflow-hidden flex transition-colors duration-300">
        <ThemeProvider>
          <UserProvider>
            <LayoutContent>{children}</LayoutContent>
            <Toaster position="top-right" />
          </UserProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
