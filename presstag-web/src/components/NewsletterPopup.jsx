'use client';
// Invites readers to the newsletter with a small card in the corner (a sheet
// at the bottom on phones). It waits until the reader is clearly reading
// (scrolled about halfway, or 25 seconds on the site), never covers the cookie
// banner or the push prompt, and stays away from anyone who signed up or
// closed it: a week after the first "No thanks", a month after that.

import React, { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import NewsletterForm from './NewsletterForm';
import { fetchWithTenant } from '@/lib/fetchWithTenant';
import {
  claimPrompt,
  releasePrompt,
  waitBeforePrompt,
  readLocal,
  writeLocal,
  NEWSLETTER_SUBSCRIBED_KEY,
} from '@/lib/promptGate';

const NAME = 'newsletter';
const DISMISSED_AT_KEY = 'presstag_newsletter_popup_dismissed_v1';
const DISMISS_COUNT_KEY = 'presstag_newsletter_popup_dismissals_v1';
const DAY = 24 * 60 * 60 * 1000;
const TIME_TRIGGER_MS = 25000;
const MIN_TIME_MS = 6000;
const SCROLL_TRIGGER = 0.45;

const snoozed = () => {
  const at = Number(readLocal(DISMISSED_AT_KEY) || '0');
  if (!at) return false;
  const count = Number(readLocal(DISMISS_COUNT_KEY) || '1');
  return Date.now() - at < (count >= 2 ? 30 : 7) * DAY;
};

const pushAvailable = () =>
  typeof window !== 'undefined' &&
  'Notification' in window &&
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  Notification.permission === 'default';

export default function NewsletterPopup() {
  const pathname = usePathname() || '';
  const [config, setConfig] = useState(null);
  const [visible, setVisible] = useState(false);
  const [done, setDone] = useState(false);
  const [offerPush, setOfferPush] = useState(false);
  const startedAt = useRef(Date.now());
  const shown = useRef(false);

  // Never on the unsubscribe page and other newsletter pages.
  const blockedPage = pathname.startsWith('/newsletter');

  useEffect(() => {
    if (readLocal(NEWSLETTER_SUBSCRIBED_KEY) === '1' || snoozed()) return undefined;
    let cancelled = false;
    fetchWithTenant('/newsletter/config', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg) => { if (!cancelled && cfg?.popupEnabled) setConfig(cfg); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!config || blockedPage || shown.current) return undefined;
    let timer;
    let retry;
    let triggered = false;

    const tryShow = () => {
      if (shown.current) return;
      if (readLocal(NEWSLETTER_SUBSCRIBED_KEY) === '1' || snoozed()) return;
      const wait = waitBeforePrompt();
      if (wait > 0 || !claimPrompt(NAME)) {
        clearTimeout(retry);
        retry = setTimeout(tryShow, Math.max(wait, 5000));
        return;
      }
      shown.current = true;
      setVisible(true);
    };

    const trigger = () => {
      if (triggered) return;
      triggered = true;
      window.removeEventListener('scroll', onScroll);
      const sinceStart = Date.now() - startedAt.current;
      setTimeout(tryShow, Math.max(0, MIN_TIME_MS - sinceStart));
    };

    const onScroll = () => {
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      if (max > 200 && window.scrollY / max >= SCROLL_TRIGGER) trigger();
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    timer = setTimeout(trigger, Math.max(0, TIME_TRIGGER_MS - (Date.now() - startedAt.current)));
    const onSubscribed = () => { shown.current = true; };
    window.addEventListener('presstag:newsletterSubscribed', onSubscribed);
    return () => {
      clearTimeout(timer);
      clearTimeout(retry);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('presstag:newsletterSubscribed', onSubscribed);
    };
  }, [config, blockedPage]);

  // Hide if the cookie banner comes back, and on Escape.
  useEffect(() => {
    if (!visible) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') dismiss(); };
    const onCookie = () => close();
    window.addEventListener('keydown', onKey);
    window.addEventListener('presstag:cookieBannerOpen', onCookie);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('presstag:cookieBannerOpen', onCookie);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const close = () => {
    setVisible(false);
    releasePrompt(NAME);
  };

  const dismiss = () => {
    if (!done) {
      writeLocal(DISMISSED_AT_KEY, String(Date.now()));
      writeLocal(DISMISS_COUNT_KEY, String(Number(readLocal(DISMISS_COUNT_KEY) || '0') + 1));
    }
    close();
  };

  const onSuccess = () => {
    setDone(true);
    const canPush = pushAvailable() && readLocal('presstag_push_opt_in_v1') !== 'denied';
    setOfferPush(canPush);
    if (!canPush) setTimeout(close, 3500);
  };

  const turnOnAlerts = () => {
    window.dispatchEvent(new Event('presstag:requestPush'));
    close();
  };

  if (!visible || !config) return null;

  return (
    <div
      className="fixed z-[9997] inset-x-0 bottom-0 sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[380px] px-3 pb-3 sm:p-0"
      role="dialog"
      aria-modal="false"
      aria-labelledby="presstag-newsletter-popup-title"
    >
      <div
        className="relative rounded-xl border border-gray-200 bg-white shadow-2xl p-5 text-gray-900"
        style={{ borderTop: '4px solid var(--primary-color, #111)' }}
      >
        <button
          type="button"
          onClick={dismiss}
          aria-label="Close"
          className="absolute top-2 right-2 h-8 w-8 rounded-full text-gray-500 hover:bg-gray-100 hover:text-gray-800 text-xl leading-none"
        >
          ×
        </button>
        {done ? (
          <div className="pr-6">
            <p id="presstag-newsletter-popup-title" className="text-lg font-bold">You&apos;re subscribed!</p>
            <p className="mt-1 text-sm text-gray-600">Check your inbox for a welcome email.</p>
            {offerPush ? (
              <div className="mt-4 rounded-lg bg-gray-50 p-3">
                <p className="text-sm text-gray-800">Want an alert the moment big stories break?</p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={turnOnAlerts}
                    className="px-3 py-2 rounded-lg text-white text-sm font-semibold"
                    style={{ backgroundColor: 'var(--primary-color, #111)' }}
                  >
                    Turn on alerts
                  </button>
                  <button type="button" onClick={close} className="px-3 py-2 rounded-lg text-sm font-semibold text-gray-700 hover:bg-gray-100">
                    No thanks
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          <>
            <p id="presstag-newsletter-popup-title" className="pr-6 text-lg font-bold leading-snug">{config.popupTitle}</p>
            {config.popupText ? <p className="mt-1 text-sm text-gray-600">{config.popupText}</p> : null}
            <NewsletterForm
              className="mt-3 flex flex-col gap-2"
              inputClass="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-gray-500"
              buttonClass="w-full rounded-lg px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
              buttonStyle={{ backgroundColor: 'var(--primary-color, #111)' }}
              messageClass="text-[13px] text-gray-700"
              label="Newsletter signup"
              source={`popup:${pathname}`.slice(0, 120)}
              onSuccess={onSuccess}
            />
            <button type="button" onClick={dismiss} className="mt-2 w-full text-center text-xs text-gray-500 hover:text-gray-700 hover:underline">
              No thanks
            </button>
          </>
        )}
      </div>
    </div>
  );
}
