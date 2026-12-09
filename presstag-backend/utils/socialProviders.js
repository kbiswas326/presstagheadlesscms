// utils/socialProviders.js
// Posts an article link to each social network with the site's own account
// keys. Every provider takes (settings, share) and returns { id, url } or
// throws an Error with a readable message.
//
// share = { message, title, url, summary }

const crypto = require('crypto');

const USER_AGENT = 'PressTag-CMS/1.0 (article sharing)';
const FACEBOOK_API = 'https://graph.facebook.com/v25.0';
const DEFAULT_LINKEDIN_VERSION = '202609';

const readError = async (res, fallback) => {
  let text = '';
  try { text = await res.text(); } catch { /* ignore */ }
  let msg = '';
  try {
    const j = JSON.parse(text);
    msg = j?.error?.message || j?.detail || j?.title || j?.message || j?.errors?.[0]?.message || j?.error_description || (typeof j?.error === 'string' ? j.error : '') || j?.json?.errors?.[0]?.join?.(' ') || '';
  } catch { msg = text.slice(0, 200); }
  return new Error(`${fallback} (HTTP ${res.status})${msg ? `: ${msg}` : ''}`);
};

/* ---------- Facebook Page ---------- */

const facebook = async (s, share) => {
  if (!s.pageId || !s.accessToken) throw new Error('Facebook Page ID and Page access token are needed');
  const body = new URLSearchParams({ message: share.message, link: share.url, access_token: s.accessToken });
  const res = await fetch(`${FACEBOOK_API}/${encodeURIComponent(s.pageId)}/feed`, { method: 'POST', body });
  if (!res.ok) throw await readError(res, 'Facebook refused the post');
  const json = await res.json();
  return { id: json.id, url: json.id ? `https://www.facebook.com/${json.id}` : '' };
};

/* ---------- X (OAuth 1.0a user context) ---------- */

const pct = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

// `signedParams` (query or form values) and `nonce`/`timestamp` are for tests.
const oauth1Header = ({ method, url, consumerKey, consumerSecret, token, tokenSecret, signedParams = {}, nonce, timestamp }) => {
  const params = {
    oauth_consumer_key: consumerKey,
    oauth_nonce: nonce || crypto.randomBytes(16).toString('hex'),
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: timestamp || String(Math.floor(Date.now() / 1000)),
    oauth_token: token,
    oauth_version: '1.0',
  };
  // A JSON body is not part of the signature; only the oauth_ values are.
  const all = { ...signedParams, ...params };
  const paramString = Object.keys(all).map((k) => [pct(k), pct(all[k])]).sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : 1) : a[0] < b[0] ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join('&');
  const base = [method.toUpperCase(), pct(url), pct(paramString)].join('&');
  const key = `${pct(consumerSecret)}&${pct(tokenSecret)}`;
  params.oauth_signature = crypto.createHmac('sha1', key).update(base).digest('base64');
  return `OAuth ${Object.keys(params).sort().map((k) => `${pct(k)}="${pct(params[k])}"`).join(', ')}`;
};

const x = async (s, share) => {
  if (!s.apiKey || !s.apiSecret || !s.accessToken || !s.accessSecret) {
    throw new Error('X needs the API key, API secret, access token and access token secret');
  }
  const url = 'https://api.x.com/2/tweets';
  // X counts every link as 23 characters.
  const room = 280 - 24;
  let text = share.message.replace(share.url, '').trim();
  if (text.length > room) text = `${text.slice(0, room - 1).replace(/\s+\S*$/, '')}…`;
  text = `${text}\n${share.url}`.trim();
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: oauth1Header({ method: 'POST', url, consumerKey: s.apiKey, consumerSecret: s.apiSecret, token: s.accessToken, tokenSecret: s.accessSecret }),
      'Content-Type': 'application/json',
      'User-Agent': USER_AGENT,
    },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) throw await readError(res, 'X refused the post');
  const json = await res.json();
  const id = json?.data?.id;
  return { id, url: id ? `https://x.com/i/web/status/${id}` : '' };
};

/* ---------- LinkedIn (Posts API) ---------- */

// LinkedIn "little text": these characters must be escaped in commentary.
const littleText = (s) => String(s || '').replace(/[\\|{}@[\]()<>#*_~]/g, (c) => `\\${c}`);

const linkedin = async (s, share) => {
  if (!s.accessToken || !s.author) throw new Error('LinkedIn needs an access token and the company page ID');
  const author = /^urn:li:/.test(s.author) ? s.author : `urn:li:organization:${s.author.replace(/\D/g, '')}`;
  const res = await fetch('https://api.linkedin.com/rest/posts', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${s.accessToken}`,
      'Content-Type': 'application/json',
      'LinkedIn-Version': /^\d{6}$/.test(s.version || '') ? s.version : DEFAULT_LINKEDIN_VERSION,
      'X-Restli-Protocol-Version': '2.0.0',
    },
    body: JSON.stringify({
      author,
      commentary: littleText(share.message.replace(share.url, '').trim()),
      visibility: 'PUBLIC',
      distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] },
      content: { article: { source: share.url, title: share.title.slice(0, 200), description: share.summary.slice(0, 250) } },
      lifecycleState: 'PUBLISHED',
      isReshareDisabledByAuthor: false,
    }),
  });
  if (!res.ok) throw await readError(res, 'LinkedIn refused the post');
  const id = res.headers.get('x-restli-id') || res.headers.get('x-linkedin-id') || '';
  return { id, url: id ? `https://www.linkedin.com/feed/update/${id}` : '' };
};

/* ---------- Reddit ---------- */

const redditToken = async (s) => {
  const res = await fetch('https://www.reddit.com/api/v1/access_token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${s.clientId}:${s.clientSecret}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': USER_AGENT,
    },
    body: new URLSearchParams({ grant_type: 'password', username: s.username, password: s.password }),
  });
  if (!res.ok) throw await readError(res, 'Reddit sign-in failed');
  const json = await res.json();
  if (!json.access_token) throw new Error(`Reddit sign-in failed: ${json.error || 'no token returned'}`);
  return json.access_token;
};

const reddit = async (s, share) => {
  if (!s.clientId || !s.clientSecret || !s.username || !s.password || !s.subreddit) {
    throw new Error('Reddit needs the app ID, app secret, username, password and subreddit');
  }
  const token = await redditToken(s);
  const sr = s.subreddit.replace(/^\/?r\//i, '').trim();
  const res = await fetch('https://oauth.reddit.com/api/submit', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': USER_AGENT },
    body: new URLSearchParams({ sr, kind: 'link', title: share.title.slice(0, 300), url: share.url, api_type: 'json', resubmit: 'true' }),
  });
  if (!res.ok) throw await readError(res, 'Reddit refused the post');
  const json = await res.json();
  const errors = json?.json?.errors || [];
  if (errors.length) throw new Error(`Reddit refused the post: ${errors.map((e) => e.slice(1).join(' ')).join('; ')}`);
  return { id: json?.json?.data?.name || '', url: json?.json?.data?.url || '' };
};

/* ---------- registry ---------- */

const PROVIDERS = {
  facebook: {
    label: 'Facebook Page',
    fields: ['pageId', 'accessToken'],
    secrets: ['accessToken'],
    send: facebook,
  },
  x: {
    label: 'X',
    fields: ['apiKey', 'apiSecret', 'accessToken', 'accessSecret'],
    secrets: ['apiKey', 'apiSecret', 'accessToken', 'accessSecret'],
    send: x,
  },
  linkedin: {
    label: 'LinkedIn',
    fields: ['author', 'accessToken', 'version'],
    secrets: ['accessToken'],
    send: linkedin,
  },
  reddit: {
    label: 'Reddit',
    fields: ['subreddit', 'clientId', 'clientSecret', 'username', 'password'],
    secrets: ['clientSecret', 'password'],
    send: reddit,
  },
};

module.exports = { PROVIDERS, oauth1Header, littleText };
