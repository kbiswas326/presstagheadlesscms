// Social icons and the "Follow Us + Newsletter" box that every page of
// every template shows. Social links come from the sidebar's social widget
// in Admin > Customization, the same place the footer reads them from.
import { fetchLayoutConfig } from '../lib/fetchWithTenant';
import { LABELS, Newsletter } from './kit';
import GoogleFavoritesButton from '../components/GoogleFavoritesButton';

const Icon = ({ title, children }) => (
  <svg
    width="1em"
    height="1em"
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden={title ? undefined : true}
    role={title ? 'img' : 'presentation'}
  >
    {title ? <title>{title}</title> : null}
    {children}
  </svg>
);

const BaseIcon = ({ platform }) => {
  const name = String(platform || '').toLowerCase().trim();
  if (!name) return null;

  if (name === 'facebook') {
    return (
      <Icon title="Facebook">
        <path d="M13.5 22v-8.2h2.8l.4-3.2h-3.2V8.6c0-.9.3-1.6 1.7-1.6h1.7V4.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.3H7.4v3.2h2.8V22h3.3z" />
      </Icon>
    );
  }

  if (name === 'twitter' || name === 'x' || name === 'twitter / x') {
    return (
      <Icon title="X">
        <path d="M18.9 2H22l-6.8 7.8L23.3 22h-6.4l-5-6.1L6.6 22H3.5l7.4-8.5L1 2h6.6l4.5 5.4L18.9 2zm-1.1 18h1.7L6.8 3.9H5.1L17.8 20z" />
      </Icon>
    );
  }

  if (name === 'instagram') {
    return (
      <Icon title="Instagram">
        <path d="M7.5 2h9A5.5 5.5 0 0 1 22 7.5v9A5.5 5.5 0 0 1 16.5 22h-9A5.5 5.5 0 0 1 2 16.5v-9A5.5 5.5 0 0 1 7.5 2zm9 2h-9A3.5 3.5 0 0 0 4 7.5v9A3.5 3.5 0 0 0 7.5 20h9a3.5 3.5 0 0 0 3.5-3.5v-9A3.5 3.5 0 0 0 16.5 4z" />
        <path d="M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 2.1a2.9 2.9 0 1 0 0 5.8 2.9 2.9 0 0 0 0-5.8z" />
        <path d="M17.7 6.3a1 1 0 1 1-2 0 1 1 0 0 1 2 0z" />
      </Icon>
    );
  }

  if (name === 'youtube') {
    return (
      <Icon title="YouTube">
        <path d="M21.6 7.2a2.8 2.8 0 0 0-2-2C17.9 4.7 12 4.7 12 4.7s-5.9 0-7.6.5a2.8 2.8 0 0 0-2 2A29.7 29.7 0 0 0 2 12a29.7 29.7 0 0 0 .4 4.8 2.8 2.8 0 0 0 2 2c1.7.5 7.6.5 7.6.5s5.9 0 7.6-.5a2.8 2.8 0 0 0 2-2A29.7 29.7 0 0 0 22 12a29.7 29.7 0 0 0-.4-4.8zM10.2 15.5V8.5L16.4 12l-6.2 3.5z" />
      </Icon>
    );
  }

  if (name === 'linkedin') {
    return (
      <Icon title="LinkedIn">
        <path d="M6.5 7.5A2.5 2.5 0 1 1 6.5 2.5a2.5 2.5 0 0 1 0 5zM4 21.5V9h5v12.5H4zM11 9h4.8v1.7h.1c.7-1.2 2.3-2.4 4.7-2.4 5 0 5.9 3.2 5.9 7.4v5.8h-5v-5.2c0-1.3 0-3-1.9-3s-2.2 1.4-2.2 2.9v5.3H11V9z" />
      </Icon>
    );
  }

  return (
    <Icon title={platform}>
      <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 5v10h-2V7h2zm0 12v2h-2v-2h2z" />
    </Icon>
  );
};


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


export const SocialIcon = ({ platform }) => ExtraIcon({ platform }) || <BaseIcon platform={platform} />;

export const socialLinksOf = (config) => {
  const s = config?.sidebar || {};
  const all = [...(s.postWidgets || []), ...(s.homepageWidgets || []), ...(s.widgets || [])];
  const w = all.find((x) => x?.type === 'social_links' || x?.type === 'social');
  return (w?.socialLinks || []).filter((l) => l?.url);
};

async function loadSocialLinks() {
  try {
    const res = await fetchLayoutConfig();
    if (!res.ok) return [];
    const json = await res.json();
    return socialLinksOf(json?.data || json);
  } catch {
    return [];
  }
}

// The sidebar widgets this box replaces, so they don't show twice.
export const FOLLOW_WIDGETS = ['newsletter', 'social_links', 'social'];

const LOOKS = {
  classic: { box: 'rounded-lg border border-gray-100 bg-white p-4 shadow-sm', h: 'border-l-4 border-[var(--primary-color)] pl-2 text-lg font-bold text-gray-900', icon: 'bg-[var(--primary-color)] text-white hover:opacity-90' },
  editorial: { box: 'border-y-2 border-[#121212] py-6', h: 'text-[12px] font-bold uppercase tracking-[0.1em]', icon: 'border border-[#d9d9d6] text-[#121212] hover:border-[#121212]' },
  modern: { box: 'border-t border-[#e3e3e3] pt-6', h: 'text-[12px] font-extrabold uppercase tracking-[0.1em]', icon: 'bg-[#f1f1f1] text-black hover:bg-black hover:text-white' },
  news: { box: 'rounded-md bg-[color-mix(in_srgb,var(--primary-color)_8%,white)] p-6', h: 'text-[15px] font-bold', icon: 'bg-[var(--primary-color)] text-white hover:opacity-90' },
  magazine: { box: 'border-y border-[#d8d0c2] py-6', h: 'text-[12px] font-semibold uppercase tracking-[0.14em]', icon: 'border border-[#cfc5b3] text-[#1d1b17] hover:bg-[#ede5d7]' },
  minimal: { box: 'rounded-xl bg-[#f6f6f6] p-6', h: 'text-[15px] font-semibold', icon: 'bg-white text-[#111] hover:bg-[#eaeaea]' },
  spotlight: { box: 'rounded-2xl bg-[#f4f4f2] p-6', h: 'text-[15px] font-bold', icon: 'bg-white text-[#141414] hover:text-[var(--primary-color)]' },
};

// `stack`: one column (for a sidebar); otherwise follow and newsletter side by side.
export default async function FollowNewsletter({ tpl, stack = false, newsletter = true, className = '' }) {
  const links = await loadSocialLinks();
  const look = LOOKS[tpl] || LOOKS.minimal;
  if (!newsletter && !links.length) return null;
  return (
    <section className={`${look.box} ${className}`} aria-label={`${LABELS.followUs} / ${LABELS.newsletter}`}>
      <div className={stack ? 'space-y-6' : 'grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-10 items-start'}>
        {links.length ? (
          <div>
            <h2 className={look.h}>{LABELS.followUs}</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {links.map((l, i) => (
                <a key={i} href={l.url} target="_blank" rel="noopener noreferrer" className={`grid h-10 w-10 place-items-center rounded-full text-[18px] transition-colors ${look.icon}`}>
                  <SocialIcon platform={l.platform} />
                  <span className="sr-only">{l.platform || 'Social link'}</span>
                </a>
              ))}
            </div>
            <GoogleFavoritesButton className="mt-3" />
          </div>
        ) : null}
        {newsletter ? (
          <div id="newsletter" className={`scroll-mt-28 ${links.length ? '' : 'md:col-span-2'}`}>
            <h2 className={look.h}>{LABELS.newsletter}</h2>
            <Newsletter title={false} />
          </div>
        ) : null}
      </div>
    </section>
  );
}
