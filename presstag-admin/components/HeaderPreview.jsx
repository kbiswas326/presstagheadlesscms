'use client';
// A drawing of the site header for the chosen template, using the logo, logo
// size, display mode, brand colour and menu from the settings on screen, so the
// admin sees the whole header before saving. It mirrors the headers in
// presstag-web (components/header/Navbar.jsx for Classic, themes/ThemeHeader.jsx
// for the others); keep the two in step when a header changes.
import React, { useEffect, useRef, useState } from 'react';

const SCALES = { small: 0.8, medium: 1, large: 1.25 };

// Logo heights per template, in px at Medium on a wide screen (same as the site).
const LOGO_H = { classic: 36, editorial: 56, modern: 34, news: 40, magazine: 52, minimal: 36, spotlight: 38 };

const Search = ({ className = '' }) => (
  <svg viewBox="0 0 24 24" className={`h-5 w-5 ${className}`} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
);

// The logo, or while the admin drags a crop slider, the uncropped logo shown
// through a window that matches the crop (no image is re-made per step).
function LogoImg({ src, height, maxWidth, view }) {
  if (!view) return <img src={src} alt="" style={{ height, maxWidth }} className="w-auto object-contain" />;
  const { top, right, bottom, left } = view.crop;
  const keepX = 1 - (left + right) / 100;
  const keepY = 1 - (top + bottom) / 100;
  const cw = view.w * keepX;
  const ch = view.h * keepY;
  let h = height;
  let w = (h * cw) / ch;
  if (w > maxWidth) { w = maxWidth; h = (w * ch) / cw; }
  return (
    <span
      aria-hidden="true"
      style={{
        display: 'inline-block', width: w, height: h,
        backgroundImage: `url("${view.src}")`, backgroundRepeat: 'no-repeat',
        backgroundSize: `${100 / keepX}% ${100 / keepY}%`,
        backgroundPosition: `${left + right ? (left / (left + right)) * 100 : 0}% ${top + bottom ? (top / (top + bottom)) * 100 : 0}%`,
      }}
    />
  );
}

export default function HeaderPreview({ templateId = 'classic', logo, logoView = null, logoLight, logoSize = 'medium', displayMode = 'both', siteTitle = 'Site', primaryColor = '#006356', navItems = [] }) {
  const tpl = LOGO_H[templateId] ? templateId : 'classic';
  const scale = SCALES[logoSize] || 1;
  const h = Math.round(LOGO_H[tpl] * scale);
  const showLogo = displayMode !== 'text' && !!logo;
  const showTitle = displayMode !== 'logo' || !logo;
  const items = (Array.isArray(navItems) ? navItems : []).slice(0, 8).map((i) => i?.label).filter(Boolean);
  const menu = items.length ? items : ['Home', 'News', 'Sports', 'Business'];
  const P = primaryColor;
  // Drawn at a desktop width of 1100px, then scaled down to fit the panel.
  const boxRef = useRef(null);
  const [fit, setFit] = useState(1);
  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver !== 'function') return;
    const ro = new ResizeObserver(([e]) => setFit(Math.min(1, e.contentRect.width / 1100)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // onDark: the header behind the logo is coloured, so the logo goes straight on it.
  const brand = (onDark, titleStyle = {}, titleClass = '') => {
    const src = onDark ? logo : (logoLight || logo);
    const plate = !onDark && !logoLight;
    return (
      <span className="flex items-center gap-3 min-w-0">
        {showLogo ? (
          <span className="inline-flex items-center rounded" style={plate ? { backgroundColor: P, padding: '6px 10px' } : undefined}>
            <LogoImg src={src} height={plate ? Math.round(h * 0.85) : h} maxWidth={scale > 1 ? 300 : 240} view={logoView && src === logo ? logoView : null} />
          </span>
        ) : null}
        {showTitle ? <span className={`whitespace-nowrap leading-none ${titleClass}`} style={titleStyle}>{siteTitle}</span> : null}
      </span>
    );
  };

  let header;
  if (tpl === 'editorial') {
    header = (
      <div className="bg-white text-[#121212] px-8">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center" style={{ height: Math.max(104, h + 40) }}>
          <span className="text-[13px] text-[#555]">Tuesday, 8 December</span>
          {brand(false, { fontSize: 44 }, 'font-black tracking-tight')}
          <span className="justify-self-end"><Search /></span>
        </div>
        <div className="flex h-11 items-center justify-center gap-8 border-t-[3px] border-double border-[#121212] border-b border-b-[#121212]">
          {menu.map((m) => <span key={m} className="text-[13px] font-bold uppercase tracking-[0.08em]">{m}</span>)}
        </div>
      </div>
    );
  } else if (tpl === 'modern') {
    header = (
      <div className="bg-white text-black border-b border-[#e3e3e3] px-8 flex items-center gap-8" style={{ height: Math.max(64, h + 24) }}>
        {brand(false, { fontSize: 22 }, 'font-black italic uppercase')}
        <div className="flex gap-6 overflow-hidden">{menu.map((m) => <span key={m} className="whitespace-nowrap text-[13px] font-semibold">{m}</span>)}</div>
        <div className="ml-auto flex items-center gap-4"><Search /><span className="bg-black px-4 py-2 text-[11px] font-extrabold uppercase tracking-[0.08em] text-white">Subscribe</span></div>
      </div>
    );
  } else if (tpl === 'news') {
    header = (
      <div className="text-white" style={{ backgroundColor: P }}>
        <div className="px-8 flex items-center gap-6" style={{ height: Math.max(64, h + 24) }}>
          {brand(true, { fontSize: 22 }, 'font-extrabold')}
          <span className="ml-auto flex w-72 items-center gap-2 rounded-full bg-white/15 px-4 h-10 text-[14px] text-white/80"><Search className="h-4 w-4" /> Search {siteTitle}</span>
        </div>
        <div className="border-t border-white/20 px-8 h-11 flex items-center gap-7">{menu.map((m) => <span key={m} className="text-[14px] font-semibold text-white/90">{m}</span>)}</div>
      </div>
    );
  } else if (tpl === 'magazine') {
    header = (
      <div className="text-[#1d1b17] px-8" style={{ backgroundColor: '#f6f1e8' }}>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center" style={{ height: Math.max(100, h + 40) }}>
          <span />
          {brand(false, { fontSize: 42, fontFamily: 'Georgia, serif' }, 'font-semibold')}
          <span className="justify-self-end flex items-center gap-2 text-[13px] text-[#5b564c]"><Search className="h-4 w-4" /> Search</span>
        </div>
        <div className="flex h-12 items-center justify-center gap-8 border-y border-[#d8d0c2]">{menu.map((m) => <span key={m} className="text-[12px] font-semibold uppercase tracking-[0.12em]">{m}</span>)}</div>
      </div>
    );
  } else if (tpl === 'minimal') {
    header = (
      <div className="bg-white text-[#111] border-b border-[#ececec] px-8 grid grid-cols-[auto_1fr_auto] items-center gap-6" style={{ height: Math.max(72, h + 24) }}>
        {brand(false, { fontSize: 20 }, 'font-bold')}
        <div className="flex justify-center gap-8 overflow-hidden">{menu.map((m) => <span key={m} className="text-[14px] text-[#555]">{m}</span>)}</div>
        <Search />
      </div>
    );
  } else if (tpl === 'spotlight') {
    header = (
      <div className="bg-white text-[#141414] border-b border-[#ececec] px-8 flex items-center gap-6" style={{ height: Math.max(72, h + 24) }}>
        {brand(false, { fontSize: 22, color: P }, 'font-extrabold')}
        <span className="h-7 w-px bg-[#dcdcdc]" />
        <div className="flex gap-1 overflow-hidden">{menu.map((m) => <span key={m} className="rounded-full px-3.5 py-1.5 text-[14px] text-[#333]">{m}</span>)}</div>
        <span className="ml-auto"><Search /></span>
      </div>
    );
  } else {
    // Classic: a brand-colour bar; the logo sits straight on it.
    header = (
      <div className="text-white px-8 flex items-center gap-6" style={{ backgroundColor: P, height: Math.max(56, h + 16) }}>
        {brand(true, { fontSize: 20 }, 'font-bold')}
        <div className="flex gap-6 overflow-hidden">{menu.map((m) => <span key={m} className="text-[14px] font-medium">{m}</span>)}</div>
        <span className="ml-auto"><Search /></span>
      </div>
    );
  }

  return (
    <div ref={boxRef} className="overflow-hidden rounded-lg border border-gray-200 bg-gray-100">
      <div style={{ width: 1100, zoom: fit, fontFamily: 'Inter, system-ui, sans-serif' }}>{header}</div>
    </div>
  );
}
