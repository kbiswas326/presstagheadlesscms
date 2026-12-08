// Small building blocks shared by the site templates (homepage, listings, articles).
import Image from 'next/image';
import Link from '../components/ArticleLink';
import { buildPostUrl } from '../lib/urlBuilder';
import { getImageUrl, resolvePostImage } from '../lib/imageHelper';

export const postKey = (post, i) => `${String(post?.slug || post?._id || 'post')}-${i}`;

export const postHref = (post, urlStructure) => buildPostUrl(post, urlStructure);

export const postImage = (post, fallback) => getImageUrl(post?.image) || resolvePostImage(post, fallback || null);

const cleanLabel = (raw) => {
  const cleaned = String(raw || '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  const display = cleaned ? cleaned.replace(/\b\w/g, (ch) => ch.toUpperCase()) : '';
  return /^[0-9a-f]{24}$/i.test(display) ? '' : display;
};

const firstCategory = (post) => (post?.primary_category?.[0] || post?.categories?.[0]) || null;

export const categoryLabel = (post) => {
  const cat = firstCategory(post);
  return cleanLabel(typeof cat === 'string' ? cat : (cat?.name || cat?.title || cat?.slug || ''));
};

export const categoryHref = (post) => {
  const cat = firstCategory(post);
  const slug = typeof cat === 'string' ? cat : (cat?.slug || '');
  return slug && !/^[0-9a-f]{24}$/i.test(slug) ? `/category/${slug}` : null;
};

export const authorName = (post) => {
  const list = Array.isArray(post?.authors) ? post.authors.map((a) => a?.name).filter(Boolean) : [];
  if (list.length) return list.slice(0, 2).join(' & ');
  return String(post?.author?.name || post?.authorName || '').trim();
};

export const postDate = (post) => post?.publishedAt || post?.publishDate || post?.createdAt || post?.updatedAt || null;

// "7 Dec 2026", in Indian time like the rest of the site.
export const shortDate = (post) => {
  const raw = postDate(post);
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' }).format(d);
};

export const readMinutes = (post) => {
  const text = String(post?.content || '').replace(/<[^>]*>/g, ' ').trim();
  if (!text) return '';
  return `${Math.max(1, Math.ceil(text.split(/\s+/).length / 200))} min read`;
};

export const summaryOf = (post) => String(post?.summary || post?.sub_title || post?.excerpt || '').trim();

// Every post on the homepage once: featured first, then the hero list, then each section.
export const buildPool = (featuredPost, sidePosts, sectionsData) => {
  const seen = new Set();
  const out = [];
  const add = (p) => {
    const k = String(p?.slug || p?._id || '').trim();
    if (!k || seen.has(k)) return;
    seen.add(k);
    out.push(p);
  };
  add(featuredPost);
  (Array.isArray(sidePosts) ? sidePosts : []).forEach(add);
  (Array.isArray(sectionsData) ? sectionsData : []).forEach((s) => (Array.isArray(s?.posts) ? s.posts : []).forEach(add));
  return out;
};

// Hands out posts without repeating one on the page: from the given list
// first, then from the whole pool when that list runs short.
export const makePicker = (pool) => {
  const used = new Set();
  const keyOf = (p) => String(p?.slug || p?._id || '').trim();
  // `repeat`: when a section's own list runs short of new stories, top it up
  // with its stories already shown higher up, so every section still appears.
  const take = (list, count, { fill = true, repeat = false } = {}) => {
    const out = [];
    const mine = new Set();
    const tryAdd = (p, allowUsed = false) => {
      const k = keyOf(p);
      if (!k || mine.has(k) || out.length >= count) return;
      if (used.has(k) && !allowUsed) return;
      used.add(k);
      mine.add(k);
      out.push(p);
    };
    const own = Array.isArray(list) ? list : [];
    own.forEach((p) => tryAdd(p));
    if (fill) pool.forEach((p) => tryAdd(p));
    if (repeat) own.forEach((p) => tryAdd(p, true));
    return out;
  };
  return { take, use: (p) => p && used.add(keyOf(p)) };
};

// A picture in a fixed-ratio box: the box is sized before the image arrives,
// so nothing on the page moves (no layout shift).
export function Pic({ post, src, alt, ratio = '16/9', sizes, priority = false, className = '', imgClassName = '', fallback, children }) {
  const image = src || postImage(post, fallback);
  return (
    <div className={`relative overflow-hidden bg-[#e9e9e7] ${className}`} style={{ aspectRatio: ratio }}>
      {image ? (
        <Image
          src={image}
          alt={alt ?? (post?.featuredImage?.altText || post?.title || '')}
          fill
          sizes={sizes}
          className={`object-cover ${imgClassName}`}
          priority={priority}
          fetchPriority={priority ? 'high' : undefined}
        />
      ) : null}
      {children}
    </div>
  );
}

export const LiveTag = ({ post, className = '' }) =>
  post?.isLive ? <span className={`mr-2 inline-block text-[0.7em] font-extrabold uppercase tracking-wider text-red-600 align-middle ${className}`}>Live</span> : null;

// The same words in every template, matching Classic, so a site reads the
// same whichever design it picks.
export const LABELS = {
  home: 'Home',
  topStories: 'Top Stories',
  featured: 'Featured Story',
  viewAll: 'View all',
  readMore: 'Read More',
  tags: 'Tags:',
  viewProfile: 'View Profile',
  editedBy: 'Edited by',
  minRead: 'min read',
  aboutUs: 'About Us',
  quickLinks: 'Quick Links',
  contactUs: 'Contact Us',
  newsletter: 'Newsletter',
  newsletterText: 'Subscribe to our newsletter for the latest updates.',
  emailPlaceholder: 'Your email address',
  subscribe: 'Subscribe',
  followUs: 'Follow Us',
  latestStories: 'Latest Stories',
  noPosts: 'No posts found.',
};

// "View all" with the section's name for screen readers and search engines.
export const ViewAll = ({ href, name, className = '', arrow = false }) =>
  href ? (
    <Link href={href} className={className}>
      {LABELS.viewAll}<span className="sr-only"> {name}</span>{arrow ? <span aria-hidden="true"> &rarr;</span> : null}
    </Link>
  ) : null;

// Newsletter sign-up box. 'dark' is for coloured or black backgrounds.
export const Newsletter = ({ dark = false, className = '', title = true, buttonClass = '' }) => (
  <div className={className}>
    {title ? <h2 className={`text-[15px] font-bold ${dark ? 'text-white' : 'text-[#111]'}`}>{LABELS.newsletter}</h2> : null}
    <p className={`mt-1.5 text-[13px] leading-[1.5] ${dark ? 'text-white/75' : 'text-[#555]'}`}>{LABELS.newsletterText}</p>
    <form className="mt-3 flex flex-col sm:flex-row gap-2" action="#" aria-label={LABELS.newsletter}>
      <input
        type="email"
        required
        placeholder={LABELS.emailPlaceholder}
        aria-label={LABELS.emailPlaceholder}
        className={`min-w-0 flex-1 rounded px-3 py-2.5 text-[14px] focus:outline-none ${dark ? 'bg-white/10 border border-white/25 text-white placeholder-white/60 focus:border-white' : 'bg-white border border-[#d4d4d4] text-[#111] placeholder-[#888] focus:border-[#555]'}`}
      />
      <button type="button" className={`rounded px-4 py-2.5 text-[14px] font-bold whitespace-nowrap ${buttonClass || (dark ? 'bg-white text-[var(--primary-color)] hover:bg-white/90' : 'bg-[var(--primary-color)] text-white hover:opacity-90')}`}>{LABELS.subscribe}</button>
    </form>
  </div>
);

export { Link };
