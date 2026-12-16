// Article pages for the templates other than Classic. Each template has its
// own headline block and page layout; all of them use Classic's reading type,
// caption style and labels, and keep the breadcrumb, categories, author photo,
// date and time, reading time, share and copy-link buttons, ad spots, tags,
// author bio, "Read More" and the sidebar.
import React from 'react';
import Image from 'next/image';
import Link from '../components/ArticleLink';
import VideoPlayer from '../components/VideoPlayer';
import EmbedScripts from '../components/EmbedScripts';
import AdSpot from '../components/AdSpot';
import ArticleContent from '../components/ArticleContent';
import SocialShareButtons from '../components/SocialShareButtons';
import SidebarDeferredClient from '../components/SidebarDeferredClient';
import FollowNewsletter, { FOLLOW_WIDGETS } from './FollowNewsletter';
import StickyRail from './StickyRail';
import LiveUpdates from '../components/LiveUpdates';
import GalleryViewer from '../components/GalleryViewer';
import { galleryOf } from '@/lib/galleryImages';
import { getImageUrl } from '../lib/imageHelper';
import { Pic, LABELS, postHref, postKey, categoryLabel, shortDate, authorName } from './kit';
import SponsoredLabel from '../components/SponsoredLabel';
import LiveBadge from '../components/LiveBadge';

const catName = (cat) => String(cat?.name || cat?.title || cat?.slug || '').replace(/Ã—/g, '').replace(/×/g, '').trim();
const catHref = (cat) => `/category/${cat?.slug || cat?.name || cat?.title || ''}`;

// Classic's article text styles, used by every template.
const PROSE = 'prose prose-lg max-w-none theme-prose prose-headings:font-bold prose-headings:text-gray-900 prose-headings:mb-2 prose-headings:mt-6 prose-p:text-gray-700 prose-p:leading-loose prose-p:my-2 prose-a:underline prose-img:rounded-xl prose-img:shadow-md prose-blockquote:border-l-4 prose-blockquote:py-2 prose-blockquote:px-4 prose-blockquote:rounded-r-lg prose-blockquote:italic prose-blockquote:bg-gray-50';

const STYLE = {
  editorial: {
    page: 'bg-white text-[#121212]',
    cat: 'text-[12px] font-bold uppercase tracking-[0.1em] text-[var(--primary-color)] hover:underline',
    h1: 'font-black text-[34px] md:text-[44px] lg:text-[50px] leading-[1.08] tracking-[-0.03em]',
    dek: 'text-[18px] md:text-[20px] leading-[1.5] text-[#444]',
    byline: 'border-y border-[#d9d9d6] py-4',
    media: '',
    rule: 'border-[#d9d9d6]',
    card: 'font-bold text-[18px] leading-[1.3]',
    h2: 'text-[22px] font-extrabold border-b-2 border-[#121212] pb-2',
    aside: 'lg:border-l lg:border-[#d9d9d6] lg:pl-8',
  },
  modern: {
    page: 'bg-white text-black',
    cat: 'text-[12px] font-extrabold uppercase tracking-[0.1em] text-[var(--primary-color)] hover:underline',
    h1: 'font-extrabold text-[30px] md:text-[36px] lg:text-[40px] leading-[1.12] tracking-[-0.025em]',
    dek: 'text-[17px] md:text-[18px] leading-[1.55] text-[#333]',
    byline: 'border-b border-[#e3e3e3] pb-4',
    media: '',
    rule: 'border-[#e3e3e3]',
    card: 'font-bold text-[15px] leading-[1.3]',
    h2: 'text-[12px] font-extrabold uppercase tracking-[0.1em]',
    aside: 'lg:border-l lg:border-[#e3e3e3] lg:pl-8',
  },
  news: {
    page: 'bg-white text-[#111]',
    cat: 'text-[13px] font-bold text-[var(--primary-color)] hover:underline',
    h1: 'font-extrabold text-[32px] md:text-[42px] leading-[1.1] tracking-[-0.02em]',
    dek: 'text-[18px] md:text-[20px] leading-[1.5] text-[#555]',
    byline: 'border-b border-[#e5e5e5] pb-5',
    media: '',
    rule: 'border-[#e5e5e5]',
    card: 'font-bold text-[17px] leading-[1.3]',
    h2: 'text-[24px] font-extrabold',
    aside: 'lg:border-l lg:border-[#e5e5e5] lg:pl-8',
  },
  magazine: {
    page: 'text-[#1d1b17]',
    cat: 'text-[12px] font-semibold uppercase tracking-[0.16em] text-[var(--primary-color)] hover:underline',
    h1: 'font-newsreader font-semibold text-[36px] md:text-[48px] lg:text-[56px] leading-[1.06] tracking-[-0.01em]',
    dek: 'font-newsreader italic text-[20px] md:text-[23px] leading-[1.4] text-[#5b564c]',
    byline: 'border-y border-[#d8d0c2] py-4',
    media: '',
    rule: 'border-[#d8d0c2]',
    card: 'font-newsreader font-semibold text-[20px] leading-[1.2]',
    h2: 'text-[13px] font-bold uppercase tracking-[0.14em]',
    aside: '',
  },
  minimal: {
    page: 'bg-white text-[#111]',
    cat: 'text-[13px] font-semibold text-[var(--primary-color)] hover:underline',
    h1: 'font-bold text-[32px] md:text-[40px] lg:text-[44px] leading-[1.15] tracking-[-0.02em]',
    dek: 'text-[17px] md:text-[19px] leading-[1.6] text-[#666]',
    byline: '',
    media: '',
    rule: 'border-[#ececec]',
    card: 'font-semibold text-[18px] leading-[1.3]',
    h2: 'text-[22px] font-bold',
    aside: '',
  },
  spotlight: {
    page: 'bg-white text-[#141414]',
    cat: 'rounded-full bg-[#f2f2f0] px-3 py-1 text-[12px] font-semibold text-[var(--primary-color)] hover:bg-[#e8e8e5]',
    h1: 'font-extrabold text-[32px] md:text-[40px] lg:text-[44px] leading-[1.15] tracking-[-0.02em]',
    dek: 'text-[17px] md:text-[19px] leading-[1.6] text-[#5f5f5f]',
    byline: 'border-b border-[#ececec] pb-5',
    media: 'rounded-2xl',
    rule: 'border-[#ececec]',
    card: 'font-bold text-[17px] leading-[1.3]',
    h2: 'text-[22px] font-bold',
    aside: '',
  },
};

function Authors({ authorsList, fallbackName }) {
  if (!authorsList.length) return <>{fallbackName}</>;
  return authorsList.map((a, idx) => {
    const sep = idx === 0 ? '' : (idx === authorsList.length - 1 ? ' & ' : ', ');
    return (
      <React.Fragment key={a?.slug || idx}>
        {sep}
        {a?.slug ? <Link href={`/author/${a.slug}`} className="hover:text-[var(--primary-color)]">{a?.name || 'Author'}</Link> : (a?.name || 'Author')}
      </React.Fragment>
    );
  });
}

function Avatar({ author, fallbackImage, size = 40 }) {
  const src = getImageUrl(author?.image || fallbackImage);
  return (
    <div className="relative flex-none overflow-hidden rounded-full bg-gray-200" style={{ width: size, height: size }}>
      {src ? (
        <Image src={src} alt={author?.name || 'Author'} fill sizes={`${size}px`} className="object-cover" />
      ) : (
        <svg className="w-full h-full text-gray-400" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M24 20.993V24H0v-2.996A14.977 14.977 0 0112.004 15c4.904 0 9.26 2.354 11.996 5.993zM16.002 8.999a4 4 0 11-8 0 4 4 0 018 0z" />
        </svg>
      )}
    </div>
  );
}

export default function ThemeArticle(props) {
  const {
    tpl, post, tagPrefix, urlStructure, mainImage, videoId, formattedDate, readTime,
    authorsList, primaryAuthor, editorUser, editorDisplayName, showEditor,
    readMorePosts, structuredData, shouldLoadEmbeds, sidebarProps,
    kind = 'article', // 'article' (and video), 'live' or 'gallery'
  } = props;
  const s = STYLE[tpl] || STYLE.minimal;
  const cats = (Array.isArray(post?.categories) ? post.categories : []).filter((c) => c && typeof c === 'object' && catName(c)).slice(0, 3);
  const firstCat = cats[0] || null;
  const dek = post.summary || post.sub_title;
  const caption = post.featuredImageCaption || post.featuredImage?.caption || post.caption;
  const fallbackName = post.authorName || 'Editorial team';
  const centered = tpl === 'magazine';
  // Modern puts the byline and share buttons under the picture.
  const bylineUnder = tpl === 'modern';

  // A live blog that is still running gets the red LIVE mark before its
  // categories; once the editor ends it (isLive false) the mark goes.
  const showLive = kind === 'live' && post?.isLive === true;
  const categories = (cats.length || showLive) ? (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 ${centered ? 'justify-center' : ''}`}>
      <LiveBadge live={showLive} />
      {cats.map((c, i) => <Link key={i} href={catHref(c)} className={s.cat}>{catName(c)}</Link>)}
    </div>
  ) : null;

  const byline = (
    <div className={`flex flex-wrap items-center justify-between gap-4 ${s.byline} ${centered ? 'text-left' : ''}`}>
      <div className="flex items-center gap-3 min-w-0">
        <Avatar author={primaryAuthor} fallbackImage={post.authorImage} />
        <div className="min-w-0">
          <div className="text-[14px] font-bold"><Authors authorsList={authorsList} fallbackName={fallbackName} /></div>
          <div className="mt-0.5 text-[13px] text-[#6b6b6b]">
            <time dateTime={post.publishedAt || post.createdAt || undefined}>{formattedDate}</time>
            {readTime ? ` • ${readTime} ${LABELS.minRead}` : ''}
            {showEditor ? (
              <>
                {` • ${LABELS.editedBy} `}
                {editorUser?.slug ? <Link href={`/author/${editorUser.slug}`} className="hover:text-[var(--primary-color)]">{editorDisplayName}</Link> : editorDisplayName}
              </>
            ) : null}
          </div>
        </div>
      </div>
      <SocialShareButtons title={post.title} />
    </div>
  );

  const media = videoId ? (
    <VideoPlayer videoId={videoId} posterUrl={mainImage} title={post.title} />
  ) : mainImage ? (
    <Pic src={mainImage} alt={post.title} ratio="16/9" priority sizes={centered ? '(max-width: 1024px) 100vw, 1100px' : '(max-width: 1024px) 100vw, 800px'} />
  ) : null;

  // Picture plus caption, captioned exactly like Classic.
  const figure = media ? (
    <figure className={`m-0 overflow-hidden ${s.media} ${caption ? `border ${centered ? 'border-[#d8d0c2]' : 'border-gray-100'}` : ''}`}>
      {media}
      {caption ? (
        <figcaption className={`p-3 text-center text-sm text-gray-800 border-t ${centered ? 'border-[#d8d0c2] bg-transparent' : 'border-gray-100 bg-white'}`}>{caption}</figcaption>
      ) : null}
    </figure>
  ) : null;

  const head = (
    <header className={centered ? 'mx-auto max-w-4xl text-center' : ''}>
      <nav aria-label="Breadcrumb" className={`mb-4 flex items-center gap-2 text-[12px] text-[#777] whitespace-nowrap overflow-hidden ${centered ? 'justify-center' : ''}`}>
        <Link href="/" className="flex-none hover:text-[var(--primary-color)]">{LABELS.home}</Link>
        {firstCat ? <><span aria-hidden="true" className="flex-none text-gray-300">/</span><Link href={catHref(firstCat)} className="flex-none font-medium hover:text-[var(--primary-color)]">{catName(firstCat)}</Link></> : null}
        <span aria-hidden="true" className="flex-none text-gray-300">/</span>
        <span className={`truncate min-w-0 text-gray-400 ${centered ? '' : 'flex-1'}`}>{post.title}</span>
      </nav>
      {categories ? <div className="mb-4">{categories}</div> : null}
      <SponsoredLabel post={post} />
      <h1 className={s.h1}>{post.title}</h1>
      {dek ? <p className={`mt-4 ${s.dek}`}>{dek}</p> : null}
      {bylineUnder ? null : <div className="mt-6">{byline}</div>}
    </header>
  );

  const after = (
    <>
      {post.tags && post.tags.length > 0 ? (
        <div className={`mt-10 pt-6 border-t ${s.rule}`}>
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wider">{LABELS.tags}</h2>
          <div className="flex flex-wrap gap-2">
            {post.tags.map((tag, idx) => (
              <Link
                key={idx}
                href={`/${tagPrefix}/${typeof tag === 'string' ? tag.toLowerCase().replace(/\s+/g, '-') : tag.slug}`}
                className={`px-3 py-1.5 text-[13px] border ${s.rule} hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] ${tpl === 'spotlight' || tpl === 'minimal' ? 'rounded-full' : 'rounded-md'}`}
              >
                {typeof tag === 'string' ? tag : tag.name}
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      {primaryAuthor ? (
        <div className={`mt-10 flex gap-4 border-t ${s.rule} pt-6`}>
          <Avatar author={primaryAuthor} size={64} />
          <div className="min-w-0">
            <div className="text-[16px] font-bold">{primaryAuthor.name}</div>
            {primaryAuthor.bio ? <p className="mt-1 text-[14px] leading-[1.6] text-[#555]">{primaryAuthor.bio}</p> : null}
            {primaryAuthor.slug ? <Link href={`/author/${primaryAuthor.slug}`} className="mt-2 inline-block text-xs font-bold uppercase tracking-wider text-[var(--primary-color)] hover:underline">{LABELS.viewProfile}<span className="sr-only">: {primaryAuthor.name}</span></Link> : null}
          </div>
        </div>
      ) : null}

      {readMorePosts.length > 0 ? (
        <section className={`mt-12 pt-8 border-t ${s.rule}`}>
          <h2 className={`mb-6 ${s.h2}`}>{LABELS.readMore}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {readMorePosts.map((p, i) => (
              <article key={postKey(p, i)}>
                <Link href={postHref(p, urlStructure)} className="block" tabIndex={-1} aria-hidden="true"><Pic post={p} ratio="16/10" sizes="(max-width: 640px) 100vw, 260px" className={tpl === 'spotlight' ? 'rounded-xl' : ''} alt="" /></Link>
                {categoryLabel(p) && tpl !== 'modern' ? <div className="mt-3 text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--primary-color)]">{categoryLabel(p)}</div> : null}
                <h3 className={`mt-1 ${s.card}`}><Link href={postHref(p, urlStructure)} className="hover:text-[var(--primary-color)]">{p.title}</Link></h3>
                <div className="mt-1.5 text-[12px] text-[#777]">{tpl === 'modern' ? [shortDate(p), authorName(p)].filter(Boolean).join(' - ') : shortDate(p)}</div>
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </>
  );

  // Live blogs keep Classic's updates area; galleries show their pictures.
  const body = kind === 'live' ? (
    <LiveUpdates post={post} proseClass={PROSE} readAlso={props.readAlso} />
  ) : kind === 'gallery' ? (
    <GalleryViewer {...galleryOf(post)} proseClass={PROSE} />
  ) : (
    <>
      <AdSpot position="article_top" />
      <article className={PROSE}>
        <ArticleContent content={post.content} readAlso={props.readAlso} />
      </article>
      <AdSpot position="article_bottom" />
    </>
  );

  const aside = (
    <aside className={`lg:col-span-4 theme-rail ${s.aside}`}>
      <StickyRail>
        <FollowNewsletter tpl={tpl} stack className="mb-8" />
        <SidebarDeferredClient {...sidebarProps} skipTypes={FOLLOW_WIDGETS} />
      </StickyRail>
    </aside>
  );

  return (
    <div className={`pb-16 ${s.page}`}>
      {structuredData}
      {centered ? (
        <>
          <div className="pt-2">{head}</div>
          {figure ? <div className="mx-auto mt-8 max-w-[1100px]">{figure}</div> : null}
          <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12">
            <div className="lg:col-span-8 min-w-0">{body}{after}</div>
            {aside}
          </div>
        </>
      ) : (
        <div className={`grid grid-cols-1 lg:grid-cols-12 ${tpl === 'minimal' ? 'gap-10 lg:gap-16' : 'gap-10'}`}>
          <div className="lg:col-span-8 min-w-0">
            {head}
            {figure ? <div className={bylineUnder ? 'mt-7' : 'mt-6 mb-8'}>{figure}</div> : null}
            {bylineUnder ? <div className="mt-5 mb-7">{byline}</div> : null}
            {body}
            {after}
          </div>
          {aside}
        </div>
      )}
      {shouldLoadEmbeds ? <EmbedScripts /> : null}
    </div>
  );
}
