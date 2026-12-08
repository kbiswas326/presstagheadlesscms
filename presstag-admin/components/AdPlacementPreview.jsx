'use client';
// Shows where each ad position sits on the website, as a simple page drawing,
// and can preview an ad's code in its spot before it goes live. The ad code
// runs in a sandboxed frame, so it cannot touch the admin panel.
import React, { useEffect, useMemo, useRef, useState } from 'react';

// Where each position appears on the site. Keep in step with presstag-web
// (components/AdSpot.jsx and the pages that place <AdSpot position="...">).
export const AD_POSITIONS = {
  header_top: { label: 'Before Header', where: 'A full-width strip at the very top of every page, above the menu bar.', pages: 'All pages', size: '728×90 on desktop, 320×50 on phones' },
  header_inside: { label: 'Inside Header', where: 'Inside the menu bar, on the right. Shown on wide desktop screens only.', pages: 'All pages', size: '468×60 or smaller' },
  header_bottom: { label: 'After Header', where: 'A full-width strip just under the menu bar.', pages: 'All pages', size: '728×90 on desktop, 320×50 on phones' },
  article_top: { label: 'Before Article Content', where: 'Under the headline and main picture, before the first paragraph.', pages: 'Articles', size: '728×90 or 300×250' },
  article_middle: { label: 'Middle of Article Content', where: 'After the sixth paragraph, or at the end of a shorter article.', pages: 'Articles and static pages', size: '300×250 or 336×280' },
  article_paragraph: { label: 'After Paragraph', where: 'After the paragraph number you choose below.', pages: 'Articles and static pages', size: '300×250 or 336×280' },
  article_image: { label: 'After Image', where: 'After the picture number you choose below, inside the article.', pages: 'Articles', size: '300×250 or 336×280' },
  article_bottom: { label: 'After Article Content', where: 'After the last paragraph, before tags and the author box.', pages: 'Articles', size: '728×90 or 300×250' },
  sidebar_top: { label: 'Sidebar Top', where: 'At the top of the right-hand sidebar. On phones the sidebar comes after the main content.', pages: 'Pages with a sidebar: articles, sections, and the homepage in Classic, Editorial and Modern', size: '300×250 or 300×600' },
  sidebar_bottom: { label: 'Sidebar Bottom', where: 'At the bottom of the right-hand sidebar.', pages: 'Pages with a sidebar: articles, sections, and the homepage in Classic, Editorial and Modern', size: '300×250 or 300×600' },
  footer_top: { label: 'Before Footer', where: 'A full-width strip just above the footer.', pages: 'All pages', size: '728×90 on desktop, 320×50 on phones' },
  footer_bottom: { label: 'After Footer', where: 'A full-width strip at the very bottom of the page.', pages: 'All pages', size: '728×90 on desktop, 320×50 on phones' },
  custom_hook: { label: 'Custom Hook', where: 'Only where a developer has added this hook to the site code. Not on any page by default.', pages: 'Set by a developer', size: 'Any' },
};

const SLOT_H = { header_top: 60, header_inside: 32, header_bottom: 60, footer_top: 60, footer_bottom: 60, article_top: 80, article_middle: 140, article_paragraph: 140, article_image: 140, article_bottom: 80, sidebar_top: 140, sidebar_bottom: 140 };

// The page types the drawing can show, and the positions each one has.
// Header and footer spots are on every page.
const EVERY_PAGE = ['header_top', 'header_inside', 'header_bottom', 'footer_top', 'footer_bottom'];
const SIDEBAR = ['sidebar_top', 'sidebar_bottom'];
export const PAGE_TYPES = {
  home: { label: 'Homepage', name: 'homepage', positions: [...EVERY_PAGE, ...SIDEBAR] },
  article: { label: 'Article page', name: 'article pages', positions: [...EVERY_PAGE, ...SIDEBAR, 'article_top', 'article_middle', 'article_paragraph', 'article_image', 'article_bottom'] },
  listing: { label: 'Section page', name: 'section pages', positions: [...EVERY_PAGE, ...SIDEBAR] },
  page: { label: 'Static page', name: 'static pages (such as About or Contact)', positions: [...EVERY_PAGE, 'article_middle', 'article_paragraph'] },
};
const PAGE_ORDER = ['home', 'article', 'listing', 'page'];

// Grey bars standing in for text lines.
const Lines = ({ n = 3, w = ['100%', '96%', '70%'] }) => (
  <div className="space-y-1.5">{Array.from({ length: n }).map((_, i) => <div key={i} className="h-2 rounded bg-gray-200" style={{ width: w[i % w.length] }} />)}</div>
);

function AdFrame({ code, height }) {
  // A small page around the ad code, centred, with no margins.
  const doc = useMemo(() => `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;padding:0;background:#fff}body{display:flex;align-items:center;justify-content:center;min-height:100vh;overflow:hidden}</style></head><body>${code || ''}</body></html>`, [code]);
  return <iframe title="Ad preview" srcDoc={doc} sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox" className="block w-full border-0 bg-white" style={{ height }} />;
}

export default function AdPlacementPreview({ position, code = '', insertion = 1, isDark = false, showAll = false }) {
  const [device, setDevice] = useState('desktop');
  const [pageType, setPageType] = useState('article');
  const phone = device === 'mobile';
  // Bring the chosen spot into view inside the drawing.
  const scrollRef = useRef(null);
  useEffect(() => {
    const box = scrollRef.current;
    const spot = box?.querySelector('[data-active-slot]');
    if (!box || !spot) return;
    const top = spot.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 40;
    box.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }, [position, device, pageType, code]);
  // When the chosen position is not on the page shown, switch to a page that has it.
  useEffect(() => {
    if (!position || PAGE_TYPES[pageType].positions.includes(position)) return;
    const next = PAGE_ORDER.find((p) => PAGE_TYPES[p].positions.includes(position));
    if (next) setPageType(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [position]);

  const Slot = ({ id, inline = false }) => {
    const active = id === position;
    if (!active && !showAll) return null;
    const meta = AD_POSITIONS[id];
    const h = SLOT_H[id] || 80;
    if (id === 'header_inside' && phone) return null;
    return (
      <div data-active-slot={active ? '' : undefined} className={`${inline ? '' : 'my-2'} rounded border-2 ${active ? 'border-blue-500' : 'border-dashed border-gray-300'} overflow-hidden`}>
        {active && code ? <AdFrame code={code} height={h} /> : (
          <div className={`flex items-center justify-center text-center px-2 text-[11px] font-semibold ${active ? 'bg-blue-50 text-blue-700' : 'bg-gray-50 text-gray-500'}`} style={{ height: h }}>
            {meta?.label}{active ? ' (this ad)' : ''}
          </div>
        )}
      </div>
    );
  };

  const header = (
    <>
      <Slot id="header_top" />
      <div className="flex items-center gap-3 rounded bg-gray-800 px-3 h-12">
        <div className="h-5 w-20 rounded bg-gray-500" />
        {!phone ? <div className="flex gap-3">{[1, 2, 3, 4].map((i) => <div key={i} className="h-2 w-10 rounded bg-gray-600" />)}</div> : null}
        <div className="ml-auto w-40 max-w-[40%]"><Slot id="header_inside" inline /></div>
      </div>
      <Slot id="header_bottom" />
    </>
  );

  const paraN = Math.max(1, Math.min(5, Number(insertion) || 1));
  const article = (
    <div>
      <div className="h-4 w-4/5 rounded bg-gray-300 mb-2" />
      <div className="h-4 w-3/5 rounded bg-gray-300 mb-3" />
      <div className="rounded bg-gray-200 mb-2" style={{ aspectRatio: '21/9' }} />
      <Slot id="article_top" />
      {[1, 2, 3, 4, 5].map((n) => (
        <React.Fragment key={n}>
          <div className="my-2"><Lines /></div>
          {n === paraN ? <Slot id="article_paragraph" /> : null}
          {n === 2 ? (<><div className="my-2 rounded bg-gray-200" style={{ aspectRatio: '21/9', width: '60%' }} /><Slot id="article_image" /></>) : null}
          {n === 3 ? <Slot id="article_middle" /> : null}
        </React.Fragment>
      ))}
      <Slot id="article_bottom" />
      <div className="mt-2 flex gap-2">{[1, 2, 3].map((i) => <div key={i} className="h-4 w-12 rounded-full bg-gray-200" />)}</div>
    </div>
  );

  const listing = (
    <div className="space-y-3">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="flex gap-2"><div className="w-20 flex-none rounded bg-gray-200" style={{ aspectRatio: '4/3' }} /><div className="flex-1 pt-1"><Lines n={2} w={['90%', '60%']} /></div></div>
      ))}
    </div>
  );

  const home = (
    <div className="space-y-3">
      <div className={phone ? 'space-y-2' : 'grid grid-cols-[3fr_2fr] gap-3'}>
        <div><div className="rounded bg-gray-200" style={{ aspectRatio: '16/9' }} /><div className="mt-2"><Lines n={2} w={['90%', '65%']} /></div></div>
        <div className="space-y-2">{[1, 2, 3].map((i) => <div key={i} className="flex gap-2"><div className="w-14 flex-none rounded bg-gray-200" style={{ aspectRatio: '4/3' }} /><div className="flex-1 pt-1"><Lines n={2} w={['95%', '60%']} /></div></div>)}</div>
      </div>
      {[1, 2].map((row) => (
        <div key={row}>
          <div className="h-3 w-24 rounded bg-gray-300 mb-2" />
          <div className={`grid gap-2 ${phone ? 'grid-cols-2' : 'grid-cols-3'}`}>{[1, 2, 3].map((i) => <div key={i}><div className="rounded bg-gray-200" style={{ aspectRatio: '4/3' }} /><div className="mt-1.5"><Lines n={2} w={['90%', '55%']} /></div></div>)}</div>
        </div>
      ))}
    </div>
  );

  // Static pages: a title and the text, no sidebar. Only the in-text spots run here.
  const staticPage = (
    <div className="mx-auto" style={{ maxWidth: phone ? '100%' : 460 }}>
      <div className="h-5 w-3/5 rounded bg-gray-300 mb-4" />
      {[1, 2, 3, 4, 5].map((n) => (
        <React.Fragment key={n}>
          <div className="my-2"><Lines /></div>
          {n === paraN ? <Slot id="article_paragraph" /> : null}
          {n === 3 ? <Slot id="article_middle" /> : null}
        </React.Fragment>
      ))}
    </div>
  );

  const sidebar = (
    <div>
      <Slot id="sidebar_top" />
      <div className="my-2 rounded bg-gray-100 p-2"><Lines n={4} w={['80%', '95%', '70%', '85%']} /></div>
      <Slot id="sidebar_bottom" />
    </div>
  );

  const main = { home, article, listing, page: staticPage }[pageType] || article;
  const hasSidebar = pageType !== 'page';
  const missing = position && position !== 'custom_hook' && !PAGE_TYPES[pageType].positions.includes(position);
  const muted = isDark ? 'text-gray-400' : 'text-gray-500';
  const btn = (on) => `px-3 py-1 text-xs rounded-full border ${on ? 'bg-blue-600 text-white border-blue-600' : isDark ? 'border-gray-600 text-gray-300' : 'border-gray-300 text-gray-700'}`;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <button type="button" className={btn(!phone)} onClick={() => setDevice('desktop')}>Desktop</button>
        <button type="button" className={btn(phone)} onClick={() => setDevice('mobile')}>Phone</button>
        <span className={`mx-1 h-4 w-px ${isDark ? 'bg-gray-600' : 'bg-gray-300'}`} />
        {PAGE_ORDER.map((p) => (
          <button key={p} type="button" className={btn(pageType === p)} onClick={() => setPageType(p)}>{PAGE_TYPES[p].label}</button>
        ))}
      </div>
      {missing ? (
        <p className={`mb-2 text-xs ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>{AD_POSITIONS[position]?.label} does not appear on {PAGE_TYPES[pageType].name}, so this ad will not show there.</p>
      ) : null}
      {pageType === 'home' && SIDEBAR.includes(position) ? (
        <p className={`mb-2 text-xs ${muted}`}>The homepage has a sidebar in the Classic, Editorial and Modern templates. In the others this spot shows on articles and section pages only.</p>
      ) : null}
      <div ref={scrollRef} className="rounded-xl bg-gray-100 p-3 overflow-auto max-h-[60vh]">
        <div className="mx-auto bg-white rounded-lg shadow-sm p-3" style={{ width: phone ? 340 : '100%', minWidth: phone ? 340 : 560 }}>
          {header}
          <div className={`mt-3 ${phone || !hasSidebar ? '' : 'grid grid-cols-[1fr_180px] gap-4'}`}>
            <div>{main}</div>
            {hasSidebar ? <div className={phone ? 'mt-4' : ''}>{sidebar}</div> : null}
          </div>
          <Slot id="footer_top" />
          <div className="rounded bg-gray-800 h-16" />
          <Slot id="footer_bottom" />
        </div>
      </div>
      {position && code ? (
        <p className={`mt-2 text-xs ${muted}`}>The ad runs here in a safe preview frame. Ad networks such as Google AdSense often show a blank box outside your own website, so a blank preview does not mean the code is wrong.</p>
      ) : null}
    </div>
  );
}
