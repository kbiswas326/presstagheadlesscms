// Which posts go in the Google News sitemap (src/app/news-sitemap.xml).
// Google reads only articles from the last 48 hours there. When none were
// published in that time, the newest one is listed anyway: Google reports an
// empty sitemap as an error ("Missing XML tag: url").

export const NEWS_WINDOW_MS = 48 * 60 * 60 * 1000;
export const NEWS_MAX_URLS = 1000;

const isWebStory = (post) => /web[\s_-]?story|^story$/i.test(String(post?.type || '').trim());
const isCustomPage = (post) => /^custom[\s_-]?page$/i.test(String(post?.type || '').trim());

const publishedTime = (post) => {
  const t = new Date(post?.publishedAt || post?.createdAt).getTime();
  return Number.isNaN(t) ? null : t;
};

// posts: newest first is not required. Returns eligible posts, newest first.
export function pickNewsPosts(posts, now = Date.now()) {
  const eligible = (Array.isArray(posts) ? posts : [])
    .filter((post) => post?.title && post?.sponsored !== true && !isWebStory(post) && !isCustomPage(post))
    .map((post) => ({ post, time: publishedTime(post) }))
    .filter(({ time }) => time !== null && time <= now + 5 * 60 * 1000)
    .sort((a, b) => b.time - a.time);
  const recent = eligible.filter(({ time }) => time >= now - NEWS_WINDOW_MS).slice(0, NEWS_MAX_URLS);
  return (recent.length ? recent : eligible.slice(0, 1)).map(({ post }) => post);
}
