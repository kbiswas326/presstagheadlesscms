// Server only: the site's own name (Settings > branding > site title), read through
// the signed backend proxy so it is always this admin's tenant. Used to name the
// home-screen app "<site name> admin".
import { GET as backendProxy } from "../app/api/backend/[...path]/route";

export async function getSiteTitle(origin) {
  try {
    const res = await backendProxy(new Request(new URL("/api/backend/layout-config", origin), { method: "GET" }));
    if (!res.ok) return "";
    const cfg = await res.json();
    return String(cfg?.branding?.siteTitle || "").trim();
  } catch {
    return "";
  }
}

export function tenantFallback(host) {
  const envTenant = String(process.env.NEXT_PUBLIC_TENANT_ID || "").trim();
  if (envTenant) return envTenant;
  const h = String(host || "").toLowerCase();
  if (h.includes("sportzpoint")) return "sportzpoint";
  return "presstag";
}

export async function getAppName(origin, host) {
  const title = await getSiteTitle(origin);
  return { name: `${title || tenantFallback(host)} admin`, fromSettings: Boolean(title) };
}
