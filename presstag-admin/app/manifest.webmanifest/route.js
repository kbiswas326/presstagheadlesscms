// The admin's app manifest, so it can be added to a phone's home screen and open
// full-screen like an app. Named after the site whose admin this is.
export const dynamic = "force-dynamic";

function siteName(host) {
  const envTenant = String(process.env.NEXT_PUBLIC_TENANT_ID || "").trim().toLowerCase();
  const h = String(host || "").toLowerCase();
  if (envTenant === "sportzpoint" || h.includes("sportzpoint")) return "Sportz Point";
  return "PressTag";
}

export function GET(request) {
  const name = siteName(request.headers.get("host"));
  const body = {
    name: `${name} Admin`,
    short_name: `${name} Admin`,
    description: `Write, edit and publish on ${name}`,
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
    headers: { "content-type": "application/manifest+json", "cache-control": "public, max-age=3600" },
  });
}
