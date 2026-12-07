'use client';

// Loads a heavy third-party script (ads, analytics, Google News) only after the
// page has finished loading AND either the visitor interacts (scroll, tap, key)
// or 4 seconds pass. This keeps those scripts out of the way while the main
// content is shown, which is what Core Web Vitals (LCP) measures.
// Their inline setup code (adsbygoogle.push, dataLayer, SWG_BASIC.push) only
// queues work, so nothing is lost: it runs once the script arrives.

import { useEffect } from 'react';

const FALLBACK_DELAY_MS = 4000;
const EVENTS = ['scroll', 'pointerdown', 'keydown', 'touchstart', 'mousemove'];

let readyPromise = null;

function whenReady() {
  if (readyPromise) return readyPromise;
  readyPromise = new Promise((resolve) => {
    let timer = null;
    const go = () => {
      EVENTS.forEach((e) => window.removeEventListener(e, go));
      if (timer) clearTimeout(timer);
      resolve();
    };
    EVENTS.forEach((e) => window.addEventListener(e, go, { passive: true, once: true }));
    const startTimer = () => {
      timer = setTimeout(go, FALLBACK_DELAY_MS);
    };
    if (document.readyState === 'complete') startTimer();
    else window.addEventListener('load', startTimer, { once: true });
  });
  return readyPromise;
}

const ATTR_NAMES = { crossOrigin: 'crossorigin', referrerPolicy: 'referrerpolicy', charSet: 'charset' };

export default function DeferredScript({ src, ...attrs }) {
  useEffect(() => {
    if (!src) return undefined;
    let cancelled = false;
    whenReady().then(() => {
      if (cancelled) return;
      const already = Array.from(document.scripts).some((s) => s.dataset.deferredSrc === src);
      if (already) return;
      const el = document.createElement('script');
      el.src = src;
      el.async = true;
      for (const [key, value] of Object.entries(attrs)) {
        if (key === 'async' || key === 'defer' || value === false || value == null) continue;
        el.setAttribute(ATTR_NAMES[key] || key, value === true ? '' : String(value));
      }
      el.dataset.deferredSrc = src;
      document.head.appendChild(el);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  return null;
}
