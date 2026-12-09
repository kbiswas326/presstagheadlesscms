// Keeps the site's reader prompts (cookie banner, newsletter pop-up, push
// prompt) from piling up: only one shows at a time, and after one closes the
// next waits at least a minute.

const LAST_CLOSED_KEY = 'presstag_prompt_last_closed_v1';
const COOKIE_OPEN_KEY = 'presstag_cookie_banner_open_v1';
const COOKIE_LOCAL_KEY = 'presstag_cookie_consent_v1';
export const PROMPT_GAP_MS = 60 * 1000;

const readSession = (k) => { try { return sessionStorage.getItem(k); } catch { return null; } };
const writeSession = (k, v) => { try { sessionStorage.setItem(k, v); } catch {} };
export const readLocal = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
export const writeLocal = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

export const cookieBannerOpen = () => readLocal(COOKIE_OPEN_KEY) === '1' && readLocal(COOKIE_LOCAL_KEY) !== 'accepted';

// Who holds the screen right now ('' when nobody).
const holder = () => (typeof window !== 'undefined' ? window.__presstagPromptHolder || '' : '');

// Milliseconds until a prompt may show (0 = now).
export const waitBeforePrompt = () => {
  if (holder() || cookieBannerOpen()) return 15000;
  const last = Number(readSession(LAST_CLOSED_KEY) || '0');
  const left = last + PROMPT_GAP_MS - Date.now();
  return left > 0 ? left : 0;
};

// Claims the screen. Returns false if another prompt has it.
export const claimPrompt = (name) => {
  if (typeof window === 'undefined') return false;
  if (holder() && holder() !== name) return false;
  window.__presstagPromptHolder = name;
  window.dispatchEvent(new CustomEvent('presstag:promptChange', { detail: { open: name } }));
  return true;
};

export const releasePrompt = (name) => {
  if (typeof window === 'undefined' || holder() !== name) return;
  window.__presstagPromptHolder = '';
  writeSession(LAST_CLOSED_KEY, String(Date.now()));
  window.dispatchEvent(new CustomEvent('presstag:promptChange', { detail: { open: '' } }));
};

export const promptHolder = holder;

// Set once the reader has signed up on this browser, from any form.
export const NEWSLETTER_SUBSCRIBED_KEY = 'presstag_newsletter_subscribed_v1';
export const markNewsletterSubscribed = () => {
  writeLocal(NEWSLETTER_SUBSCRIBED_KEY, '1');
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('presstag:newsletterSubscribed'));
};
