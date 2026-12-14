// utils/indexNow.js
// Tells IndexNow search engines (Bing, Yandex, Seznam, Naver…) when an article
// is published, changed or taken down, so they crawl it within minutes.
// Off unless INDEXNOW_KEY is set (8-128 letters, digits or dashes); the website
// serves the same key at /indexnow-key.txt. Never blocks or fails a save.

const { loadArticle } = require('./articleShare');

const ENDPOINT = process.env.INDEXNOW_ENDPOINT || 'https://api.indexnow.org/indexnow';
const KEY_PATH = '/indexnow-key.txt';
// Editors save the same post many times; tell the engines once per address per
// 10 minutes.
const REPEAT_MS = 10 * 60 * 1000;
const recent = new Map();

const indexNowKey = () => {
  const key = String(process.env.INDEXNOW_KEY || '').trim();
  return /^[a-zA-Z0-9-]{8,128}$/.test(key) ? key : '';
};

const shouldSkip = (url, now) => {
  const last = recent.get(url);
  if (last && now - last < REPEAT_MS) return true;
  recent.set(url, now);
  if (recent.size > 5000) {
    for (const [u, t] of recent) if (now - t >= REPEAT_MS) recent.delete(u);
  }
  return false;
};

// Sends one or more full addresses on the same site. Returns the HTTP status,
// or 0 when nothing was sent.
async function submitUrls(urls, { fetchImpl = fetch, now = Date.now() } = {}) {
  const key = indexNowKey();
  if (!key) return 0;
  const list = [...new Set((urls || []).filter((u) => /^https:\/\//i.test(String(u || ''))))]
    .filter((u) => !shouldSkip(u, now));
  if (!list.length) return 0;
  const { origin, host } = new URL(list[0]);
  const sameSite = list.filter((u) => new URL(u).host === host);
  const res = await fetchImpl(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host, key, keyLocation: `${origin}${KEY_PATH}`, urlList: sameSite }),
  });
  return res.status;
}

// After a post is saved: tell the engines about its address if it is live, or
// was live before this save (so they see it is gone or moved). Sponsored posts
// are left out, as they are of the sitemaps. `previousUrl` is the address
// before the save, when it may have changed.
async function notifyPost(db, tenantId, postId, { wasPublished = false, previousUrl = '', fetchImpl } = {}) {
  if (!indexNowKey()) return 0;
  try {
    const article = await loadArticle(db, tenantId, postId);
    if (!article || !article.siteOrigin) return 0;
    if (article.post?.sponsored === true) return 0;
    const custom = /^custom[\s_-]?page$/i.test(String(article.post?.type || '').trim());
    if (custom) return 0;
    if (!article.published && !wasPublished) return 0;
    const urls = [article.url];
    if (previousUrl && previousUrl !== article.url) urls.push(previousUrl);
    return await submitUrls(urls, { fetchImpl });
  } catch (error) {
    console.warn('[indexnow] not sent:', error?.message || error);
    return 0;
  }
}

// The address a post has now, to compare after a save.
async function currentUrl(db, tenantId, postId) {
  if (!indexNowKey()) return '';
  try {
    const article = await loadArticle(db, tenantId, postId);
    return article?.published ? article.url : '';
  } catch {
    return '';
  }
}

module.exports = { submitUrls, notifyPost, currentUrl, indexNowKey, _recent: recent };
