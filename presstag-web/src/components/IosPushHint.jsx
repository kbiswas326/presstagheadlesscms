'use client';
// iPhone and iPad only let a site send notifications once it has been added to
// the Home Screen and opened from there. Safari readers get a short card that
// shows how; once they open the site from the Home Screen, the normal
// notification prompt takes over. "Got it" hides the card for two weeks.

import React, { useEffect, useState } from 'react';
import { fetchWithTenant } from '@/lib/fetchWithTenant';
import { claimPrompt, releasePrompt, waitBeforePrompt, readLocal, writeLocal } from '@/lib/promptGate';

const NAME = 'ios-push';
const SNOOZE_KEY = 'presstag_ios_push_hint_v1';
const SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;
const SHOW_DELAY_MS = 10000;

// iOS 16.4 or later, in a browser that can add to the Home Screen (not an app's
// built-in browser), and not already opened from the Home Screen.
const shouldOffer = () => {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!ios) return false;
  const standalone = window.navigator.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches;
  if (standalone) return false;
  if (/FBAN|FBAV|Instagram|Line\/|Twitter|LinkedInApp|Snapchat|GSA\//.test(ua)) return false;
  const m = ua.match(/OS (\d+)_(\d+)/);
  if (m) {
    const major = Number(m[1]);
    const minor = Number(m[2]);
    if (major < 16 || (major === 16 && minor < 4)) return false;
  }
  return true;
};

const ShareIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: 'inline', verticalAlign: '-2px' }}>
    <path d="M12 3v12" />
    <path d="M8 7l4-4 4 4" />
    <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
  </svg>
);

export default function IosPushHint() {
  const [visible, setVisible] = useState(false);
  const [siteName, setSiteName] = useState('');

  useEffect(() => {
    if (!shouldOffer()) return undefined;
    const last = Number(readLocal(SNOOZE_KEY) || '0');
    if (last && Date.now() - last < SNOOZE_MS) return undefined;
    let cancelled = false;
    let timer;
    (async () => {
      try {
        const res = await fetchWithTenant('/push/config', { cache: 'no-store' });
        const cfg = res.ok ? await res.json() : null;
        if (!cfg?.publicKey || cfg.promptEnabled === false) return;
      } catch {
        return;
      }
      setSiteName(document.querySelector('meta[name="apple-mobile-web-app-title"]')?.content || '');
      const show = () => {
        if (cancelled) return;
        const wait = waitBeforePrompt();
        if (wait > 0 || !claimPrompt(NAME)) {
          timer = setTimeout(show, Math.max(wait, 5000));
          return;
        }
        setVisible(true);
      };
      timer = setTimeout(show, SHOW_DELAY_MS);
    })();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  const close = () => {
    writeLocal(SNOOZE_KEY, String(Date.now()));
    setVisible(false);
    releasePrompt(NAME);
  };

  if (!visible) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-[9998] px-3 pb-3 pointer-events-none" role="dialog" aria-live="polite" aria-label="Get alerts on your iPhone">
      <div
        className="mx-auto max-w-md rounded-xl border border-gray-200 bg-white shadow-2xl p-4 text-gray-900 pointer-events-auto"
        style={{ borderTop: '4px solid var(--primary-color, #111)' }}
      >
        <p className="font-bold">Get breaking-news alerts on your iPhone</p>
        <ol className="mt-2 space-y-1 text-sm text-gray-700 list-decimal pl-5">
          <li>Tap the Share button <ShareIcon /> in your browser.</li>
          <li>Choose <strong>Add to Home Screen</strong>.</li>
          <li>Open {siteName || 'the site'} from your Home Screen and tap <strong>Allow</strong>.</li>
        </ol>
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={close}
            className="px-4 py-2 rounded-lg text-white text-sm font-semibold"
            style={{ backgroundColor: 'var(--primary-color, #111)' }}
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
