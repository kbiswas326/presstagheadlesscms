// The admin's app manifest, so it can be added to a phone's home screen and open
// full-screen like an app. Named "<site name> admin", from the site's own settings.
import { getAppName } from "../../lib/siteTitle.server";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const { name, fromSettings } = await getAppName(request.url, request.headers.get("host"));
  const body = {
    name,
    short_name: name,
    description: name,
    start_url: "/posts/published",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/app-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/app-icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/app-icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  return new Response(JSON.stringify(body), {
    headers: { "content-type": "application/manifest+json", "cache-control": fromSettings ? "public, max-age=300" : "no-store" },
  });
}
