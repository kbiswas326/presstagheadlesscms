"use client";
import Script from 'next/script';
import DeferredScript from './DeferredScript';

export default function GoogleAnalytics({ measurementId }) {
  const id = String(measurementId || '').trim();
  if (!id) return null;

  return (
    <>
      {/* The tag library loads after the main content (see DeferredScript);
          the setup below only queues events, which are sent once it arrives. */}
      <DeferredScript src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`} />
      <Script id="ga4-init" strategy="lazyOnload">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          gtag('js', new Date());
          gtag('config', '${id}', { anonymize_ip: true });
        `}
      </Script>
    </>
  );
}
