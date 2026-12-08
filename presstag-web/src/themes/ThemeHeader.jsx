"use client";
// Site headers for the templates other than Classic. Every row has a fixed
// height, so nothing moves while the page loads.
//
// The brand follows Admin > Customization > Branding exactly like Classic:
// "Logo only", "Text only" or "Logo & Text". On a light header the logo is
// shown on a small brand-colour plate unless the site also has a logo made
// for light backgrounds (branding.logoLight), because most sites upload a
// white logo for Classic's coloured bar.
import { logoScale } from '../lib/logoSize';
import { LABELS } from './kit';
import Image from "next/image";
import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { searchQueryToSlug } from "../lib/search";
import AdSpot from "../components/AdSpot";

const Svg = ({ children, className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">{children}</svg>
);
const SearchIcon = ({ className = 'h-[18px] w-[18px]' }) => <Svg className={className}><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.35-4.35" /></Svg>;
const MenuIcon = ({ className = 'h-6 w-6' }) => <Svg className={className}><path d="M4 6h16" /><path d="M4 12h16" /><path d="M4 18h16" /></Svg>;
const CloseIcon = ({ className = 'h-6 w-6' }) => <Svg className={className}><path d="M18 6L6 18" /><path d="M6 6l12 12" /></Svg>;

const todayLabel = () => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());

const HeaderAd = () => (
  <div className="hidden xl:block"><AdSpot position="header_inside" className="!my-0" /></div>
);

export default function ThemeHeader({ tpl, navigationItems, branding, hidden }) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState("");
  const router = useRouter();

  const siteTitle = branding?.siteTitle || 'PressTag';
  const logoUrl = branding?.logo || null;
  const logoLight = branding?.logoLight || null;
  const displayMode = branding?.logoDisplayMode || 'both';
  const scale = logoScale(branding?.logoSize);
  const showLogo = displayMode !== 'text' && !!logoUrl;
  const showTitle = displayMode !== 'logo' || !logoUrl;
  const items = Array.isArray(navigationItems) ? navigationItems : [];

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') { setSearchOpen(false); setMenuOpen(false); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const submit = (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    setSearchOpen(false);
    router.push(`/search/${searchQueryToSlug(query)}`);
    setQuery("");
  };

  // The site's logo and/or name. `onDark` is true when the header is coloured.
  // `logoH` is the logo height in px on wide screens (phones use 75% of it).
  const brand = ({ onDark = false, logoH: baseH = 40, titleClass = '', titleStyle, align = 'start' }) => {
    const logoH = Math.round(baseH * scale);
    const src = onDark ? logoUrl : (logoLight || logoUrl);
    const plate = !onDark && !logoLight;
    return (
      <Link href="/" className={`flex items-center gap-3 min-w-0 ${align === 'center' ? 'justify-center' : ''}`} aria-label={`${siteTitle} home`}>
        {showLogo ? (
          <span
            className={`theme-logo flex items-center ${plate ? 'rounded-[4px] bg-[var(--primary-color)] px-2.5 py-1.5' : ''}`}
            style={{ '--logo-h': `${logoH}px` }}
          >
            <Image src={src} alt={siteTitle} width={240} height={logoH} sizes="240px" loading="eager" className={`w-auto object-contain ${scale > 1 ? 'max-w-[230px] lg:max-w-[300px]' : 'max-w-[200px] lg:max-w-[240px]'}`} />
          </span>
        ) : null}
        {showTitle ? (
          <span className={`${showLogo ? 'hidden md:inline' : 'inline'} leading-none whitespace-nowrap truncate ${titleClass}`} style={titleStyle}>{siteTitle}</span>
        ) : null}
      </Link>
    );
  };

  const links = (cls) => items.map((item, i) => (
    <Link key={i} href={item.slug || '/'} className={`whitespace-nowrap ${cls}`}>{item.label}</Link>
  ));

  const searchBtn = (cls) => (
    <button type="button" onClick={() => setSearchOpen((v) => !v)} className={`p-2 ${cls}`} aria-label="Search" aria-expanded={searchOpen}><SearchIcon /></button>
  );
  const menuBtn = (cls) => (
    <button type="button" onClick={() => setMenuOpen((v) => !v)} className={`lg:hidden p-2 ${cls}`} aria-label="Menu" aria-expanded={menuOpen}><MenuIcon /></button>
  );

  let shellClass = '';
  let shellStyle;
  let body = null;
  let sticky = 'sticky top-0';

  if (tpl === 'editorial') {
    // Newspaper masthead: date, big centred name or logo, nav between rules.
    sticky = 'sticky top-0 lg:static';
    shellClass = 'bg-white text-[#121212]';
    body = (
      <div className="container mx-auto px-4 lg:px-8">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center h-16 lg:h-[104px]">
          <div className="justify-self-start flex items-center">
            {menuBtn('-ml-2')}
            <span suppressHydrationWarning className="hidden lg:inline text-[13px] font-medium text-[#555]">{todayLabel()}</span>
          </div>
          <div className="justify-self-center min-w-0">
            {brand({ logoH: 56, align: 'center', titleClass: 'font-black tracking-[-0.03em] text-[28px] lg:text-[52px]' })}
          </div>
          <div className="justify-self-end flex items-center gap-3"><HeaderAd />{searchBtn('-mr-2')}</div>
        </div>
        <div className="hidden lg:flex h-11 items-center justify-center gap-8 border-t-[3px] border-double border-[#121212] border-b border-b-[#121212]">
          {links('text-[13px] font-bold uppercase tracking-[0.08em] text-[#121212] hover:text-[var(--primary-color)]')}
        </div>
      </div>
    );
  } else if (tpl === 'modern') {
    // Sports-site bar: brand, one row of sections, search and a black
    // Subscribe button on the right.
    shellClass = 'bg-white text-black border-b border-[#e3e3e3]';
    const navLink = 'whitespace-nowrap text-[13px] font-semibold text-black hover:text-[var(--primary-color)]';
    body = (
      <div className="container mx-auto px-4 lg:px-8 h-14 lg:h-[64px] flex items-center gap-8">
        <div className="flex-none">{brand({ logoH: 34, titleClass: 'text-[22px] font-black italic uppercase tracking-[-0.03em]' })}</div>
        <div className="hidden lg:flex flex-1 min-w-0 items-center gap-6 overflow-hidden">{links(navLink)}</div>
        <div className="ml-auto flex items-center gap-4">
          <HeaderAd />
          {searchBtn('-mx-1 text-black hover:text-[var(--primary-color)]')}
          <a href="#newsletter" className="hidden sm:inline-block bg-black px-4 py-2 text-[11px] font-extrabold uppercase tracking-[0.08em] text-white hover:bg-[var(--primary-color)]">{LABELS.subscribe}</a>
          {menuBtn('-mr-2 text-black')}
        </div>
      </div>
    );
  } else if (tpl === 'news') {
    // Brand-colour header in two rows: name and search, then the sections.
    shellClass = 'text-white bg-[var(--primary-color)]';
    body = (
      <>
        <div className="container mx-auto px-4 lg:px-8 h-14 lg:h-16 flex items-center gap-6">
          <div className="flex-none">{brand({ onDark: true, logoH: 40, titleClass: 'text-[22px] font-extrabold tracking-[-0.02em] text-white' })}</div>
          <div className="ml-auto flex items-center gap-1">
            <HeaderAd />
            <button type="button" onClick={() => setSearchOpen((v) => !v)} className="hidden lg:flex w-72 items-center gap-2 rounded-full bg-white/15 px-4 h-10 text-[14px] text-white/80 hover:bg-white/20" aria-label="Search">
              <SearchIcon className="h-4 w-4" /> Search {siteTitle}
            </button>
            <button type="button" onClick={() => setSearchOpen((v) => !v)} className="lg:hidden p-2 text-white" aria-label="Search" aria-expanded={searchOpen}><SearchIcon /></button>
            {menuBtn('text-white')}
          </div>
        </div>
        <div className="hidden lg:block border-t border-white/20">
          <div className="container mx-auto px-4 lg:px-8 h-11 flex items-center gap-7 overflow-hidden">
            {links('text-[14px] font-semibold text-white/90 hover:text-white')}
          </div>
        </div>
      </>
    );
  } else if (tpl === 'magazine') {
    // Paper-colour masthead: centred name or logo, sections between thin rules.
    sticky = 'sticky top-0 lg:static';
    shellClass = 'text-[#1d1b17]';
    shellStyle = { backgroundColor: '#f6f1e8' };
    body = (
      <div className="container mx-auto px-4 lg:px-8">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center h-16 lg:h-[100px]">
          <div className="justify-self-start flex items-center">
            {menuBtn('-ml-2')}
          </div>
          <div className="justify-self-center min-w-0">{brand({ logoH: 52, align: 'center', titleClass: 'font-newsreader font-semibold tracking-[-0.01em] text-[28px] lg:text-[50px]' })}</div>
          <div className="justify-self-end flex items-center gap-3">
            <HeaderAd />
            <button type="button" onClick={() => setSearchOpen((v) => !v)} className="flex items-center gap-2 p-2 -mr-2 text-[13px] text-[#5b564c] hover:text-[#1d1b17]" aria-label="Search" aria-expanded={searchOpen}><SearchIcon className="h-5 w-5 lg:h-4 lg:w-4" /><span className="hidden lg:inline">Search</span></button>
          </div>
        </div>
        <div className="hidden lg:flex h-12 items-center justify-center gap-8 border-y border-[#d8d0c2]">
          {links('text-[12px] font-semibold uppercase tracking-[0.12em] text-[#1d1b17] hover:text-[var(--primary-color)]')}
        </div>
      </div>
    );
  } else if (tpl === 'minimal') {
    // Quiet white bar: name, centred sections, search.
    shellClass = 'bg-white text-[#111] border-b border-[#ececec]';
    body = (
      <div className="container mx-auto px-4 lg:px-8 h-16 lg:h-[72px] grid grid-cols-[auto_1fr_auto] items-center gap-6">
        {brand({ logoH: 36, titleClass: 'text-[20px] font-bold tracking-[-0.02em]' })}
        <div className="hidden lg:flex items-center justify-center gap-8 overflow-hidden">{links('text-[14px] font-medium text-[#555] hover:text-[#111]')}</div>
        <div className="col-start-3 flex items-center gap-1"><HeaderAd />{searchBtn('text-[#111] hover:opacity-70')}{menuBtn('text-[#111]')}</div>
      </div>
    );
  } else {
    // Spotlight: name in brand colour, a divider, then the sections as pills.
    shellClass = 'bg-white text-[#141414] border-b border-[#ececec]';
    body = (
      <div className="container mx-auto px-4 lg:px-8 h-16 lg:h-[72px] flex items-center gap-6">
        <div className="flex-none">{brand({ logoH: 38, titleClass: 'text-[22px] font-extrabold tracking-[-0.02em]', titleStyle: { color: 'var(--primary-color)' } })}</div>
        <span aria-hidden="true" className="hidden lg:block h-7 w-px bg-[#dcdcdc]" />
        <div className="hidden lg:flex flex-1 items-center gap-1 overflow-hidden">{links('rounded-full px-3.5 py-1.5 text-[14px] font-medium text-[#333] hover:bg-[#f2f2f0] hover:text-[var(--primary-color)]')}</div>
        <div className="ml-auto flex items-center gap-1"><HeaderAd />{searchBtn('text-[#141414] hover:text-[var(--primary-color)]')}{menuBtn('text-[#141414]')}</div>
      </div>
    );
  }

  return (
    <nav className={`${hidden ? 'hidden' : 'block'} ${sticky} z-[998] ${shellClass}`} style={shellStyle} aria-label="Main">
      <div className="relative">
        {body}

        <div className={`lg:hidden absolute left-0 right-0 top-full bg-white text-black border-t border-gray-200 shadow-lg overflow-hidden transition-[max-height,opacity] duration-200 ease-out ${menuOpen ? 'max-h-[70vh] opacity-100' : 'max-h-0 opacity-0 pointer-events-none'}`}>
          <ul className="container mx-auto px-4 flex flex-col py-2">
            {items.map((item, i) => (
              <li key={i}>
                <Link href={item.slug || '/'} className="block px-2 py-3 hover:bg-gray-100 text-[15px] font-medium" onClick={() => setMenuOpen(false)} tabIndex={menuOpen ? 0 : -1}>{item.label}</Link>
              </li>
            ))}
          </ul>
        </div>

        <div className={`absolute top-full left-0 w-full bg-white shadow-md transition-[opacity,transform] duration-200 ease-out ${searchOpen ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-2 pointer-events-none'}`}>
          <form onSubmit={submit} className="container mx-auto px-4 lg:px-8 py-4 flex items-center gap-2" role="search">
            <input type="search" placeholder="Search stories" aria-label="Search stories" value={query} onChange={(e) => setQuery(e.target.value)} className="flex-1 border border-gray-300 rounded px-3 py-2 text-black focus:outline-none focus:border-gray-500" autoFocus={searchOpen} tabIndex={searchOpen ? 0 : -1} />
            <button type="submit" className="text-white px-4 py-2 rounded hover:opacity-90" style={{ backgroundColor: 'var(--primary-color)' }} tabIndex={searchOpen ? 0 : -1}>Search</button>
            <button type="button" onClick={() => setSearchOpen(false)} className="text-gray-500 hover:text-gray-700" aria-label="Close search" tabIndex={searchOpen ? 0 : -1}><CloseIcon /></button>
          </form>
        </div>
      </div>
    </nav>
  );
}
