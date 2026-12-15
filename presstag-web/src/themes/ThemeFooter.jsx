// Footers for the templates other than Classic. FooterServer gathers the data.
// Every template has the same footer as Classic: the site name or logo, then
// About Us, Quick Links, Contact Us and Newsletter / Follow Us columns, then
// Latest Stories, then the copyright line. The columns follow the footer
// settings in Admin > Customization exactly as Classic does; only colours,
// fonts and small details change per template.
import Image from 'next/image';
import Link from '../components/ArticleLink';
import { buildPostUrl } from '../lib/urlBuilder';
import { LABELS, Newsletter } from './kit';
import { logoScale } from '../lib/logoSize';

const year = () => new Date().getFullYear();

// Icons the shared set lacks; anything else uses FooterServer's SocialIcon.
const ExtraIcon = ({ platform }) => {
  const name = String(platform || '').toLowerCase().trim();
  if (name === 'whatsapp') {
    return (
      <svg width="1em" height="1em" viewBox="0 0 24 24" fill="currentColor" role="img"><title>WhatsApp</title>
        <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2c0 1.3.9 2.5 1.1 2.7.1.2 1.8 2.8 4.4 3.9 1.6.7 2.3.8 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2l-.5-.3z" />
      </svg>
    );
  }
  if (name === 'telegram') {
    return (
      <svg width="1em" height="1em" viewBox="0 0 24 24" fill="currentColor" role="img"><title>Telegram</title>
        <path d="M21.9 4.3 18.7 19.4c-.2 1-.9 1.3-1.7.8l-4.8-3.6-2.3 2.2c-.3.3-.5.5-1 .5l.3-4.9 8.9-8c.4-.3-.1-.5-.6-.2L6.5 13.1l-4.7-1.5c-1-.3-1-1 .2-1.5L20.5 3c.9-.3 1.6.2 1.4 1.3z" />
      </svg>
    );
  }
  if (name === 'flipboard') {
    return (
      <svg width="1em" height="1em" viewBox="0 0 24 24" fill="currentColor" role="img"><title>Flipboard</title>
        <path d="M2 2h20v6.67h-6.67v6.66H8.67V22H2z" />
      </svg>
    );
  }
  return null;
};

const Socials = ({ socialLinks, SocialIcon, className = '', itemClass = '' }) =>
  socialLinks.length ? (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      {socialLinks.map((link, i) => (
        <a key={i} href={link.url} target="_blank" rel="noopener noreferrer" className={`grid h-9 w-9 place-items-center rounded-full text-[17px] transition-colors ${itemClass}`}>
          {ExtraIcon({ platform: link.platform }) || <SocialIcon platform={link.platform} />}
          <span className="sr-only">{link.platform || 'Social link'}</span>
        </a>
      ))}
    </div>
  ) : null;

// How each footer looks. `dark` footers sit on black or the brand colour.
const LOOK = {
  editorial: { shell: 'bg-white text-[#121212] border-t-[3px] border-[#121212]', dark: false, h: 'text-[12px] font-bold uppercase tracking-[0.1em] text-[#121212]', link: 'text-[14px] text-[#333] hover:text-[var(--primary-color)]', muted: 'text-[#555]', rule: 'border-[#d9d9d6]', icon: 'border border-[#d9d9d6] text-[#121212] hover:border-[#121212]', title: 'text-[30px] font-black tracking-[-0.03em]' },
  modern: { shell: 'bg-black text-white', dark: true, h: 'text-[12px] font-extrabold uppercase tracking-[0.1em] text-[color-mix(in_srgb,var(--primary-color)_45%,white)]', link: 'text-[14px] font-medium text-white/75 hover:text-white', muted: 'text-white/70', rule: 'border-white/15', icon: 'bg-white/10 text-white hover:bg-[var(--primary-color)]', title: 'text-[24px] font-black italic uppercase tracking-[-0.03em]' },
  news: { shell: 'bg-[var(--primary-color)] text-white', dark: true, h: 'text-[13px] font-bold text-white', link: 'text-[14px] text-white/80 hover:text-white', muted: 'text-white/75', rule: 'border-white/20', icon: 'bg-white/15 text-white hover:bg-white/25', title: 'text-[28px] font-extrabold tracking-[-0.02em]' },
  magazine: { shell: 'text-[#1d1b17] bg-[#ede5d7]', dark: false, h: 'text-[12px] font-semibold uppercase tracking-[0.14em] text-[#1d1b17]', link: 'text-[14px] text-[#4a463e] hover:text-[var(--primary-color)]', muted: 'text-[#5b564c]', rule: 'border-[#d0c6b4]', icon: 'border border-[#cfc5b3] text-[#1d1b17] hover:bg-[#e2d8c6]', title: 'font-newsreader text-[34px] font-semibold' },
  minimal: { shell: 'bg-white text-[#111] border-t border-[#ececec]', dark: false, h: 'text-[14px] font-semibold text-[#111]', link: 'text-[14px] text-[#666] hover:text-[#111]', muted: 'text-[#666]', rule: 'border-[#ececec]', icon: 'bg-[#f2f2f2] text-[#111] hover:bg-[#e6e6e6]', title: 'text-[22px] font-bold tracking-[-0.02em]' },
  spotlight: { shell: 'bg-[#f4f4f2] text-[#141414]', dark: false, h: 'text-[14px] font-bold text-[#141414]', link: 'text-[14px] text-[#5f5f5f] hover:text-[var(--primary-color)]', muted: 'text-[#5f5f5f]', rule: 'border-[#e2e2de]', icon: 'bg-white text-[#141414] hover:text-[var(--primary-color)]', title: 'text-[24px] font-extrabold tracking-[-0.02em] text-[var(--primary-color)]' },
};

function Brand({ siteTitle, logo, logoLight, logoDisplayMode, logoSize, dark, titleClass }) {
  const h = Math.round(36 * logoScale(logoSize));
  const showLogo = logoDisplayMode !== 'text' && !!logo;
  const showTitle = logoDisplayMode !== 'logo' || !logo;
  const src = dark ? logo : (logoLight || logo);
  const plate = !dark && !logoLight;
  return (
    <Link href="/" className="inline-flex items-center gap-3" aria-label={`${siteTitle} home`}>
      {showLogo ? (
        <span className={`inline-flex items-center ${plate ? 'rounded-[4px] bg-[var(--primary-color)] px-2.5 py-1.5' : ''}`}>
          <Image src={src} alt={siteTitle} width={240} height={h} sizes="240px" style={{ height: h }} className="w-auto max-w-[240px] object-contain" />
        </span>
      ) : null}
      {showTitle ? <span className={`leading-none ${titleClass}`}>{siteTitle}</span> : null}
    </Link>
  );
}

const ContactIcon = ({ kind }) => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className="mt-0.5 flex-none opacity-70">
    {kind === 'address' ? <><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></> : null}
    {kind === 'email' ? <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></> : null}
    {kind === 'phone' ? <path d="M5 4h3l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" /> : null}
  </svg>
);

export default function ThemeFooter({ tpl, siteTitle, logo, logoLight, logoDisplayMode, logoSize, companyDesc, contact, quickLinks, socialLinks, showNewsletter = false, latest, urlStructure, SocialIcon }) {
  const look = LOOK[tpl] || LOOK.minimal;
  const quick = Array.isArray(quickLinks) ? quickLinks : [];
  const latestTen = (Array.isArray(latest) ? latest : []).slice(0, 10);
  const socials = Array.isArray(socialLinks) ? socialLinks : [];

  const heading = (text) => <h2 className={`${look.h} mb-4`}>{text}</h2>;

  // Same columns, in the same order, as Classic. Each one follows the footer settings.
  const columns = [];
  if (companyDesc) {
    columns.push(
      <div key="about">
        {heading(LABELS.aboutUs)}
        <p className={`text-[14px] leading-[1.65] whitespace-pre-line ${look.muted}`}>{companyDesc}</p>
      </div>,
    );
  }
  if (quick.length) {
    columns.push(
      <div key="quick">
        {heading(LABELS.quickLinks)}
        <ul className="space-y-2.5">{quick.map((l, i) => <li key={i}><Link href={l.href} className={look.link}>{l.text}</Link></li>)}</ul>
      </div>,
    );
  }
  if (contact) {
    columns.push(
      <div key="contact">
        {heading(LABELS.contactUs)}
        <ul className={`space-y-3 text-[14px] ${look.muted}`}>
          {contact.address ? <li className="flex gap-2.5"><ContactIcon kind="address" /><span>{contact.address}</span></li> : null}
          {contact.email ? <li className="flex gap-2.5"><ContactIcon kind="email" /><a href={`mailto:${contact.email}`} className={look.link}>{contact.email}</a></li> : null}
          {contact.phone ? <li className="flex gap-2.5"><ContactIcon kind="phone" /><a href={`tel:${contact.phone}`} className={look.link}>{contact.phone}</a></li> : null}
        </ul>
      </div>,
    );
  }
  if (showNewsletter || socials.length) {
    columns.push(
      <div key="follow">
        {showNewsletter ? (
          <div className={socials.length ? 'mb-8' : ''}>
            {heading(LABELS.newsletter)}
            <Newsletter title={false} dark={look.dark} />
          </div>
        ) : null}
        {socials.length ? (
          <div>
            {heading(LABELS.followUs)}
            <Socials socialLinks={socials} SocialIcon={SocialIcon} itemClass={look.icon} />
          </div>
        ) : null}
      </div>,
    );
  }

  return (
    <footer className={`mt-auto ${look.shell}`}>
      <div className="container mx-auto px-4 lg:px-8 pt-10 pb-5">
        <div className={`mb-8 border-b ${look.rule} pb-6`}>
          <Brand siteTitle={siteTitle} logo={logo} logoLight={logoLight} logoDisplayMode={logoDisplayMode} logoSize={logoSize} dark={look.dark} titleClass={look.title} />
        </div>

        {columns.length ? <div className="mb-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">{columns}</div> : null}

        {latestTen.length ? (
          <div className={`mb-8 border-t ${look.rule} pt-8`}>
            {heading(LABELS.latestStories)}
            <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-3">
              {latestTen.map((p, i) => <li key={i} className="min-w-0"><Link href={buildPostUrl(p, urlStructure)} className={`${look.link} line-clamp-1`}>{p.title}</Link></li>)}
            </ul>
          </div>
        ) : null}

        <div className={`border-t ${look.rule} pt-5 flex flex-col md:flex-row justify-between items-center gap-3 text-[13px] ${look.muted}`}>
          <div>&copy; {year()} {siteTitle}. All rights reserved.</div>
          <div>Made with <span aria-label="love" role="img">💖</span> by PressTag</div>
        </div>
      </div>
    </footer>
  );
}
