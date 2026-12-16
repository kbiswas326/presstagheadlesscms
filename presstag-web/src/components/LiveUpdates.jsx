'use client';
// The live-updates part of a live blog, drawn exactly like Classic's, for the
// templates other than Classic. The page around it (title, featured image,
// byline, sidebar, tags, author, Read More) is the template's own article
// design. It checks for new updates every 20 seconds, as Classic does. The
// opening text carries the editor's Read Also boxes, as an article's does.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import Script from 'next/script';
import { FaMapPin, FaSync } from 'react-icons/fa';
import AdSpot from './AdSpot';
import { fetchWithTenant } from '@/lib/fetchWithTenant';
import repairFigures from '@/lib/repairFigures';
import cleanPastedHtml from '@/lib/cleanPastedHtml';
import wrapTables from '@/lib/wrapTables';
import LiveIntro from './LiveIntro';

const fixHtml = (html) => wrapTables(repairFigures(cleanPastedHtml(String(html || '').replace(/http:\/\/localhost:5000/g, 'http://localhost:5001'))));

const formatInTimeZone = (date, timeZone) => {
  try {
    return new Intl.DateTimeFormat('en-GB', { timeZone, day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }).format(date);
  } catch {
    return date.toLocaleString('en-GB');
  }
};
const stamp = (timestamp) => {
  const date = timestamp ? new Date(timestamp) : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  return `${formatInTimeZone(date, 'Asia/Kolkata')} IST • ${formatInTimeZone(date, 'UTC')} GMT`;
};

export default function LiveUpdates({ post, proseClass = '', readAlso = [] }) {
  const [live, setLive] = useState(post);
  const rootRef = useRef(null);
  useEffect(() => { setLive(post); }, [post]);
  const { liveUpdates = [], isLive = false, updatedAt, content } = live || {};

  // New updates every 20 seconds.
  useEffect(() => {
    const slug = live?.slug;
    if (!slug) return undefined;
    let cancelled = false;
    const tick = async () => {
      try {
        let res = null;
        try { res = await fetch(`/_live/posts/slug/${encodeURIComponent(String(slug))}`, { cache: 'no-store' }); } catch {}
        if (!res || !res.ok) res = await fetchWithTenant(`/posts/slug/${encodeURIComponent(String(slug))}`, { cache: 'no-store' });
        if (!res.ok) return;
        const latest = await res.json();
        if (cancelled || !latest) return;
        setLive((prev) => {
          if (!prev) return latest;
          if (String(prev.title || '') && String(latest.title || '') && prev.title !== latest.title) { window.location.reload(); return prev; }
          const sameKey = String(prev.updatedAt || '') === String(latest.updatedAt || '');
          const sameCount = (prev.liveUpdates || []).length === (latest.liveUpdates || []).length;
          if (sameKey && sameCount) return prev;
          return { ...prev, isLive: !!latest.isLive, updatedAt: latest.updatedAt || prev.updatedAt, liveUpdates: Array.isArray(latest.liveUpdates) ? latest.liveUpdates : [] };
        });
      } catch {}
    };
    tick();
    const id = setInterval(tick, 20000);
    return () => { cancelled = true; clearInterval(id); };
  }, [live?.slug]);

  const { hasTwitter, hasInstagram } = useMemo(() => {
    const all = [content || '', ...(liveUpdates || []).map((u) => u?.content || '')].join(' ');
    return {
      hasTwitter: /twitter-tweet|platform\.twitter\.com|t\.co\//i.test(all),
      hasInstagram: /instagram-media|instagram\.com\/p\/|data-instgrm-permalink/i.test(all),
    };
  }, [content, liveUpdates]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const run = () => {
      try { window.twttr?.widgets?.load?.(root); } catch {}
      try { window.instgrm?.Embeds?.process?.(); } catch {}
    };
    const t1 = setTimeout(run, 0);
    const t2 = setTimeout(run, 1000);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [updatedAt, liveUpdates?.length]);

  // Pinned first, then newest first.
  const updates = [...(liveUpdates || [])].sort((a, b) => {
    if (a.pinned && !b.pinned) return -1;
    if (!a.pinned && b.pinned) return 1;
    return new Date(b.timestamp) - new Date(a.timestamp);
  });

  return (
    <div ref={rootRef}>
      {hasTwitter ? <Script src="https://platform.twitter.com/widgets.js" strategy="lazyOnload" /> : null}
      {hasInstagram ? <Script src="https://www.instagram.com/embed.js" strategy="lazyOnload" /> : null}

      <LiveIntro html={content ? fixHtml(content) : ''} readAlso={readAlso} className={proseClass} />

      <div className={`pt-8 mt-8 ${isLive ? 'border-t-2' : 'border-t-4 border-gray-900'}`} style={isLive ? { borderTopColor: 'var(--primary-color)' } : undefined}>
        <AdSpot position="article_top" />
        <div className="flex items-center justify-between mb-8">
          {isLive ? (
            <div className="flex items-center gap-2">
              <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-600 opacity-75" />
                <span className="relative inline-flex rounded-full h-3 w-3 bg-red-600" />
              </span>
              <h2 className="text-2xl font-black text-gray-900 uppercase tracking-tight">Live Updates</h2>
            </div>
          ) : (
            <h2 className="text-2xl font-black text-gray-900 uppercase tracking-tight">Updates</h2>
          )}
          {isLive ? (
            <div className="flex items-center gap-2 text-xs font-bold text-red-600 bg-red-50 px-3 py-1 rounded-full animate-pulse">
              <FaSync className="animate-spin" aria-hidden="true" /><span>LIVE</span>
            </div>
          ) : null}
        </div>

        <div className="space-y-8">
          {updates.map((update, idx) => (
            <React.Fragment key={update?._id || idx}>
              {idx === 3 ? <AdSpot position="article_middle" /> : null}
              <div className={`relative bg-white p-6 transition-shadow rounded-lg shadow-sm border border-gray-100 border-l-4 hover:shadow-md ${update.pinned ? 'bg-gray-50/60' : ''}`} style={{ borderLeftColor: 'var(--primary-color)' }}>
                {update.pinned ? <div className="absolute top-4 right-4" style={{ color: 'var(--primary-color)' }}><FaMapPin size={18} aria-hidden="true" /></div> : null}
                <div className="text-sm text-gray-500 italic mb-3 flex items-center gap-2" suppressHydrationWarning>
                  {stamp(update?.timestamp)}
                  {update.pinned ? <span className="text-xs font-bold uppercase bg-gray-100 px-2 py-0.5 rounded" style={{ color: 'var(--primary-color)' }}>Pinned</span> : null}
                </div>
                {update.title ? <h3 className="text-xl font-bold text-gray-900 mb-3">{update.title}</h3> : null}
                <div className="prose max-w-none text-gray-700 leading-relaxed prose-headings:text-gray-900" style={{ '--tw-prose-links': 'var(--primary-color)' }} dangerouslySetInnerHTML={{ __html: fixHtml(update.content) }} />
              </div>
            </React.Fragment>
          ))}
          <AdSpot position="article_bottom" />
          {updates.length === 0 ? <div className="text-center text-gray-500 italic py-10 bg-gray-50 rounded-lg">No updates yet. Stay tuned!</div> : null}
        </div>
      </div>
    </div>
  );
}
