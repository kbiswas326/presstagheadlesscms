'use client';
// Asks readers whether they want browser notifications for new stories.
// Shown once the cookie banner is out of the way and the reader has been on
// the page a few seconds. "Not now" hides it for a week. Readers who said yes
// are kept in step with the site's current key on later visits.

import React, { useEffect, useState } from 'react';
import { fetchWithTenant } from '@/lib/fetchWithTenant';

const OPTIN_KEY = 'presstag_push_opt_in_v1';
const LAST_SHOWN_KEY = 'presstag_push_last_shown_v1';
const LAST_SYNC_KEY = 'presstag_push_last_sync_v1';
const COOKIE_OPEN_KEY = 'presstag_cookie_banner_open_v1';
const COOKIE_LOCAL_KEY = 'presstag_cookie_consent_v1';
const DAY = 24 * 60 * 60 * 1000;
const SNOOZE = 7 * DAY;
const SHOW_DELAY_MS = 8000;
const DEFAULT_TEXT = 'Get a notification when we publish big stories.';

const urlBase64ToUint8Array = (base64String) => {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; ++i) out[i] = raw.charCodeAt(i);
  return out;
};

const sameKey = (subscription, publicKey) => {
  try {
    const current = subscription?.options?.applicationServerKey;
    if (!current) return true;
    const a = new Uint8Array(current);
    const b = urlBase64ToUint8Array(publicKey);
    return a.length === b.length && a.every((v, i) => v === b[i]);
  } catch {
    return true;
  }
};

const supported = () =>
  typeof window !== 'undefined' &&
  'Notification' in window &&
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  (window.isSecureContext || window.location.hostname === 'localhost');

const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

const saveSubscription = (subscription) =>
  fetchWithTenant('/push/subscribe', {
    method: 'POST',
    cache: 'no-store',
    body: JSON.stringify({ subscription: subscription.toJSON ? subscription.toJSON() : subscription }),
  });

const subscribe = async (publicKey) => {
  const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  await navigator.serviceWorker.ready;
  let sub = await registration.pushManager.getSubscription();
  if (sub && !sameKey(sub, publicKey)) {
    try { await sub.unsubscribe(); } catch {}
    sub = null;
  }
  if (!sub) {
    sub = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }
  const res = await saveSubscription(sub);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return sub;
};

export default function PushNotificationsPrompt() {
  const [config, setConfig] = useState(null);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!supported()) return undefined;
    let cancelled = false;
    let timer;

    (async () => {
      let cfg;
      try {
        const res = await fetchWithTenant('/push/config', { cache: 'no-store' });
        if (!res.ok) return;
        cfg = await res.json();
      } catch {
        return;
      }
      if (cancelled || !cfg?.publicKey) return;
      setConfig(cfg);

      // Already said yes: keep the subscription in step, at most once a day.
      if (Notification.permission === 'granted') {
        const last = Number(read(LAST_SYNC_KEY) || '0');
        if (Date.now() - last > DAY) {
          try {
            await subscribe(cfg.publicKey);
            write(LAST_SYNC_KEY, String(Date.now()));
            write(OPTIN_KEY, 'accepted');
          } catch {}
        }
        return;
      }
      if (Notification.permission === 'denied' || cfg.promptEnabled === false) return;
      if (read(OPTIN_KEY) === 'denied') return;
      const lastShown = Number(read(LAST_SHOWN_KEY) || '0');
      if (lastShown && Date.now() - lastShown < SNOOZE) return;

      const cookieBannerOpen = () => read(COOKIE_OPEN_KEY) === '1' && read(COOKIE_LOCAL_KEY) !== 'accepted';
      const show = () => {
        if (cancelled) return;
        if (cookieBannerOpen()) {
          window.addEventListener('presstag:cookieBannerClosed', () => { timer = setTimeout(show, 1500); }, { once: true });
          return;
        }
        setVisible(true);
      };
      timer = setTimeout(show, SHOW_DELAY_MS);
    })();

    const hide = () => setVisible(false);
    window.addEventListener('presstag:cookieBannerOpen', hide);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      window.removeEventListener('presstag:cookieBannerOpen', hide);
    };
  }, []);

  const notNow = () => {
    write(LAST_SHOWN_KEY, String(Date.now()));
    setVisible(false);
  };

  const enable = async () => {
    if (!config?.publicKey) return;
    setBusy(true);
    setError('');
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        write(OPTIN_KEY, 'denied');
        setVisible(false);
        return;
      }
      await subscribe(config.publicKey);
      write(OPTIN_KEY, 'accepted');
      write(LAST_SYNC_KEY, String(Date.now()));
      setVisible(false);
    } catch {
      setError('Could not turn on notifications. Please try again later.');
    } finally {
      setBusy(false);
    }
  };

  if (!visible) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-[9998] px-4 pb-4 sm:pb-6 pointer-events-none" role="dialog" aria-live="polite" aria-label="Notifications">
      <div className="mx-auto max-w-xl rounded-xl border border-gray-200 bg-white shadow-lg p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 pointer-events-auto">
        <div className="flex-1 text-sm text-gray-800">
          {config?.promptText || DEFAULT_TEXT}
          {error ? <p className="mt-1 text-xs text-red-600">{error}</p> : null}
        </div>
        <div className="flex items-center gap-2 justify-end">
          <button
            type="button"
            onClick={notNow}
            className="px-4 py-2 rounded-lg text-sm font-semibold border border-gray-200 text-gray-700 hover:bg-gray-50"
            disabled={busy}
          >
            Not now
          </button>
          <button
            type="button"
            onClick={enable}
            className="px-4 py-2 rounded-lg text-white font-semibold text-sm disabled:opacity-60"
            style={{ backgroundColor: 'var(--primary-color)' }}
            disabled={busy}
          >
            {busy ? 'Turning on…' : 'Allow'}
          </button>
        </div>
      </div>
    </div>
  );
}
