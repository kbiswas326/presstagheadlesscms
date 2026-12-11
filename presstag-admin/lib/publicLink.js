// Full public URL of a post on the website. Same origin rules as the Published list.
import { buildPostUrl } from "../utils/buildPostUrl";
import { getLayoutConfig, posts as postsAPI } from "./api";

let configPromise = null;

const normalizeOrigin = (raw) => String(raw || "").trim().replace(/\/+$/, "");

function inferFromHost() {
  if (typeof window === "undefined") return "";
  const host = window.location.hostname.toLowerCase();
  if (host.includes("localhost") || host.includes("127.0.0.1")) return "http://localhost:3001";
  if (host.includes("-admin-")) return `https://${host.replace("-admin-", "-frontend-")}`;
  if (host.includes("sportzpoint-admin")) return `https://${host.replace("sportzpoint-admin", "sportzpoint-frontend")}`;
  if (host.startsWith("admin.")) return `https://${host.slice(6)}`;
  if (host.startsWith("cms.")) return `https://${host.slice(4)}`;
  return "";
}

async function siteConfig() {
  if (!configPromise) {
    configPromise = getLayoutConfig()
      .catch(() => null)
      .then((cfg) => {
        const fromConfig = normalizeOrigin(
          cfg?.seo?.publicOrigin || cfg?.seo?.publicOriginUrl || cfg?.seo?.siteUrl || cfg?.seo?.frontendUrl || cfg?.branding?.siteUrl
        );
        const raw = fromConfig || normalizeOrigin(process.env.NEXT_PUBLIC_PUBLIC_ORIGIN) || inferFromHost();
        const origin = raw.includes("-admin-")
          ? raw.replace("-admin-", "-frontend-")
          : raw.includes("sportzpoint-admin")
            ? raw.replace("sportzpoint-admin", "sportzpoint-frontend")
            : raw;
        return { origin, structure: cfg?.seo?.postUrlStructure || "/{category}/{slug}" };
      });
  }
  return configPromise;
}

export async function publicLinkFor(post) {
  const { origin, structure } = await siteConfig();
  const url = buildPostUrl(post, structure);
  return /^https?:\/\//i.test(String(url || "")) ? url : origin ? `${origin}${url}` : url;
}

// Reads the saved post, so the link matches what is live, not unsaved edits.
export async function publicLinkForId(id) {
  if (!id || id === "new") return "";
  const res = await postsAPI.getById(id);
  const post = res?.post || res?.data || res;
  if (!post || post.error || !(post.slug || post._id)) return "";
  return publicLinkFor(post);
}
