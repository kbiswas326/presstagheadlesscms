// Homepages for the site templates. Classic lives in templates/home.js.
// Rules every layout keeps: the first story's picture is the only one loaded
// with high priority (it is the largest thing on the first screen), every
// picture sits in a fixed-ratio box (no layout shift), and there is one h1.
// Every template shows the homepage sections set in Admin > Customization,
// in their order and under their names, and uses Classic's labels.
import Sidebar from '../components/Sidebar';
import FollowNewsletter, { FOLLOW_WIDGETS } from './FollowNewsletter';
import StickyRail from './StickyRail';
import {
  Link, Pic, LiveTag, LABELS, ViewAll, Newsletter, buildPool, makePicker, postKey, postHref,
  categoryLabel, authorName, shortDate, readMinutes, summaryOf,
} from './kit';

const sectionsOf = (sectionsData) => (Array.isArray(sectionsData) ? sectionsData : []).filter((s) => Array.isArray(s?.posts) && s.posts.length > 0);
const trendingOf = (sectionsData) => sectionsOf(sectionsData).find((s) => s?.id === 'trending' || /trend|popular/i.test(String(s?.name || '')));

const Meta = ({ post, className = '', withAuthor = true, sep = '·' }) => {
  const parts = [withAuthor ? authorName(post) : '', shortDate(post)].filter(Boolean);
  if (!parts.length) return null;
  return <div className={className}>{parts.join(` ${sep} `)}</div>;
};

const Kicker = ({ post, className = '' }) => {
  const label = categoryLabel(post);
  return label ? <div className={className}>{label}</div> : null;
};

/* ------------------------------------------------------------------ */
/* Editorial: a newspaper front page. Black rules, a three-column top, */
/* then every section as one big story with three beside it (1+3).     */
/* ------------------------------------------------------------------ */

const EdHeading = ({ children, href, as: Tag = 'h2' }) => (
  <div className="mb-5 flex items-end justify-between gap-4 border-b-2 border-[#121212] pb-2">
    <Tag className="text-[20px] lg:text-[22px] font-extrabold tracking-[-0.01em] leading-none text-[#121212]">{children}</Tag>
    <ViewAll href={href} name={children} className="text-[12px] font-bold uppercase tracking-[0.08em] text-[#121212] hover:text-[var(--primary-color)]" />
  </div>
);

const EdStory = ({ post, urlStructure, size = 'md', image = false, ratio = '3/2', sizes, priority = false, as: Tag = 'h3', dek = true }) => {
  const href = postHref(post, urlStructure);
  const titleSize = size === 'xl' ? 'text-[28px] lg:text-[36px] leading-[1.1] font-black tracking-[-0.025em]'
    : size === 'lg' ? 'text-[22px] lg:text-[25px] leading-[1.18] font-extrabold tracking-[-0.015em]'
    : size === 'sm' ? 'text-[16px] leading-[1.3] font-bold'
    : 'text-[19px] leading-[1.25] font-bold';
  return (
    <article>
      {image ? <Link href={href} className="mb-3 block" tabIndex={-1} aria-hidden="true"><Pic post={post} ratio={ratio} sizes={sizes} priority={priority} alt="" /></Link> : null}
      <Kicker post={post} className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-[var(--primary-color)]" />
      <Tag className={`text-[#121212] ${titleSize}`}>
        <Link href={href} className="hover:underline decoration-2 underline-offset-4"><LiveTag post={post} />{post.title}</Link>
      </Tag>
      {dek && summaryOf(post) ? <p className={`mt-2 text-[#444] ${size === 'xl' ? 'text-[17px] leading-[1.55]' : 'text-[15px] leading-[1.55] line-clamp-3'}`}>{summaryOf(post)}</p> : null}
      <Meta post={post} className="mt-2 text-[12px] text-[#6b6b6b]" />
    </article>
  );
};

export function HomeEditorial({ featuredPost, sidePosts, sectionsData, excludePostKeys, urlStructure }) {
  const pool = buildPool(featuredPost, sidePosts, sectionsData);
  const { take } = makePicker(pool);
  const trending = trendingOf(sectionsData);
  const lead = take([featuredPost], 1)[0];
  const under = take(sidePosts, 2);
  const top = take(sidePosts, 6);
  const popular = take(trending?.posts, 5);
  // Every other section as 1+3, with a row of up to four more when there are enough.
  const blocks = sectionsOf(sectionsData)
    .filter((s) => s !== trending)
    .map((s) => ({ s, posts: take(s.posts, 8, { fill: false, repeat: true }) }))
    .filter((b) => b.posts.length >= 4);

  return (
    <div className="pb-16 text-[#121212]">
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-y-10 lg:gap-x-0">
        <div className="order-1 lg:order-2 lg:col-span-6 lg:px-8">
          {lead ? <EdStory post={lead} urlStructure={urlStructure} size="xl" image sizes="(max-width: 1024px) 100vw, 640px" priority as="h1" /> : null}
          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-6 border-t border-[#d9d9d6] pt-6">
            {under.map((p, i) => <EdStory key={postKey(p, i)} post={p} urlStructure={urlStructure} size="md" image sizes="(max-width: 640px) 100vw, 300px" dek={false} />)}
          </div>
        </div>

        <aside className="order-2 lg:order-1 lg:col-span-3 lg:pr-8 lg:border-r border-[#d9d9d6]">
          <EdHeading>{LABELS.topStories}</EdHeading>
          <div className="divide-y divide-[#d9d9d6]">
            {top.map((p, i) => <div key={postKey(p, i)} className="py-4 first:pt-0"><EdStory post={p} urlStructure={urlStructure} size="sm" dek={i === 0} /></div>)}
          </div>
        </aside>

        <aside className="order-3 lg:col-span-3 lg:pl-8 lg:border-l border-[#d9d9d6]">
          {popular.length ? (
            <>
              <EdHeading href={trending?.viewAllUrl}>{trending?.name || 'Trending Now'}</EdHeading>
              <ol className="space-y-5">
                {popular.map((p, i) => (
                  <li key={postKey(p, i)} className="flex gap-4">
                    <span aria-hidden="true" className="text-[34px] font-black leading-[0.9] text-[var(--primary-color)] w-7 flex-none">{i + 1}</span>
                    <Link href={postHref(p, urlStructure)} className="text-[15px] font-bold leading-[1.35] hover:underline">{p.title}</Link>
                  </li>
                ))}
              </ol>
            </>
          ) : null}
        </aside>
      </section>

      <div className="mt-14 border-t-[3px] border-double border-[#121212]" />

      <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-12">
        <div className="lg:col-span-8 space-y-14">
          {blocks.map(({ s, posts }, idx) => {
            const [first, ...rest] = posts;
            const side = rest.slice(0, 3);
            const row = rest.slice(3, 7);
            return (
              <section key={`${s.name}-${idx}`}>
                <EdHeading href={s.viewAllUrl}>{s.name}</EdHeading>
                <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
                  <div className="md:col-span-7"><EdStory post={first} urlStructure={urlStructure} size="lg" image sizes="(max-width: 768px) 100vw, 460px" /></div>
                  <div className="md:col-span-5 divide-y divide-[#d9d9d6]">
                    {side.map((p, i) => (
                      <article key={postKey(p, i)} className="flex gap-4 py-4 first:pt-0">
                        <div className="min-w-0 flex-1">
                          <h3 className="text-[16px] font-bold leading-[1.3]"><Link href={postHref(p, urlStructure)} className="hover:underline decoration-2 underline-offset-4"><LiveTag post={p} />{p.title}</Link></h3>
                          <div className="mt-1.5 text-[12px] text-[#6b6b6b]">{shortDate(p)}</div>
                        </div>
                        <Link href={postHref(p, urlStructure)} className="w-[96px] flex-none" tabIndex={-1} aria-hidden="true"><Pic post={p} ratio="1/1" sizes="96px" alt="" /></Link>
                      </article>
                    ))}
                  </div>
                </div>
                {row.length === 4 ? (
                  <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 gap-6 border-t border-[#d9d9d6] pt-6">
                    {row.map((p, i) => <EdStory key={postKey(p, i)} post={p} urlStructure={urlStructure} size="sm" image sizes="(max-width: 1024px) 50vw, 200px" dek={false} />)}
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
        <div className="lg:col-span-4 lg:border-l border-[#d9d9d6] lg:pl-8 theme-rail">
          <StickyRail>
            <FollowNewsletter tpl="editorial" stack className="mb-8" />
            <Sidebar variant="homepage" excludePostKeys={excludePostKeys} skipTypes={FOLLOW_WIDGETS} />
          </StickyRail>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Modern: a clean sports front. A main column with a right rail.      */
/* The top is a big story beside a list of five; then one featured     */
/* story as a wide band; then each section as a big story and a list   */
/* of four, swapping sides each time.                                  */
/* ------------------------------------------------------------------ */

const MoLabel = ({ children, href, as: Tag = 'h2', className = '' }) => (
  <div className={`mb-4 flex items-baseline justify-between gap-4 ${className}`}>
    <Tag className="text-[12px] font-extrabold uppercase tracking-[0.1em] text-black">{children}</Tag>
    <ViewAll href={href} name={children} className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#666] hover:text-[var(--primary-color)]" arrow />
  </div>
);

const MoByline = ({ post }) => {
  const parts = [shortDate(post), authorName(post)].filter(Boolean);
  return parts.length ? <div className="mt-2 text-[11px] text-[#8a8a8a]">{parts.join(' - ')}</div> : null;
};

const MoLead = ({ post, urlStructure, priority = false, as: Tag = 'h3', sizes }) => {
  const href = postHref(post, urlStructure);
  return (
    <article>
      <Link href={href} className="block" tabIndex={-1} aria-hidden="true"><Pic post={post} ratio="4/3" sizes={sizes} priority={priority} alt="" /></Link>
      <Tag className="mt-4 text-[21px] lg:text-[24px] font-bold leading-[1.2] tracking-[-0.01em] text-black">
        <Link href={href} className="hover:underline decoration-2 underline-offset-4"><LiveTag post={post} />{post.title}</Link>
      </Tag>
      {summaryOf(post) ? <p className="mt-2 text-[14px] leading-[1.55] text-[#333] line-clamp-3">{summaryOf(post)}</p> : null}
      <MoByline post={post} />
    </article>
  );
};

const MoRow = ({ post, urlStructure }) => {
  const href = postHref(post, urlStructure);
  return (
    <article className="flex gap-4 py-4 first:pt-0 last:pb-0">
      <Link href={href} className="w-[76px] lg:w-[84px] flex-none" tabIndex={-1} aria-hidden="true"><Pic post={post} ratio="1/1" sizes="84px" alt="" /></Link>
      <h3 className="min-w-0 text-[14px] lg:text-[15px] font-medium leading-[1.4] text-black">
        <Link href={href} className="hover:underline underline-offset-2"><LiveTag post={post} />{post.title}</Link>
      </h3>
    </article>
  );
};

// A big story beside a list. 'flip' puts the list on the left.
const MoBlock = ({ lead, list, urlStructure, flip = false, priority = false, leadAs = 'h3', label = null }) => (
  <div className="grid grid-cols-1 md:grid-cols-12 gap-y-8">
    <div className={`md:col-span-7 ${flip ? 'md:order-2 md:pl-6' : 'md:pr-6 md:border-r border-[#e3e3e3]'}`}>
      <MoLead post={lead} urlStructure={urlStructure} priority={priority} as={leadAs} sizes="(max-width: 768px) 100vw, 520px" />
    </div>
    <div className={`md:col-span-5 ${flip ? 'md:order-1 md:pr-6 md:border-r border-[#e3e3e3]' : 'md:pl-6'}`}>
      {label}
      <div className="divide-y divide-[#e3e3e3]">
        {list.map((p, i) => <MoRow key={postKey(p, i)} post={p} urlStructure={urlStructure} />)}
      </div>
    </div>
  </div>
);

export function HomeModern({ featuredPost, sidePosts, sectionsData, excludePostKeys, urlStructure }) {
  const pool = buildPool(featuredPost, sidePosts, sectionsData);
  const { take } = makePicker(pool);
  const lead = take([featuredPost], 1)[0];
  const top = take(sidePosts, 5);
  const feature = take(sidePosts, 1)[0];
  const trending = trendingOf(sectionsData);
  const popular = take(trending?.posts, 5);
  const blocks = sectionsOf(sectionsData)
    .filter((s) => s !== trending)
    .map((s) => ({ s, posts: take(s.posts, 5, { fill: false, repeat: true }) }))
    .filter((b) => b.posts.length === 5);

  return (
    <div className="pb-16 grid grid-cols-1 lg:grid-cols-12 gap-y-12 lg:gap-x-10">
      <div className="lg:col-span-8 min-w-0">
        {lead ? (
          <section>
            <MoBlock lead={lead} list={top} urlStructure={urlStructure} priority leadAs="h1" label={<h2 className="sr-only">{LABELS.topStories}</h2>} />
          </section>
        ) : null}

        {feature ? (
          <section className="mt-10 border-t border-[#e3e3e3] pt-10 grid grid-cols-1 md:grid-cols-12 gap-6 md:items-center">
            <Link href={postHref(feature, urlStructure)} className="md:col-span-7 block" tabIndex={-1} aria-hidden="true"><Pic post={feature} ratio="16/9" sizes="(max-width: 768px) 100vw, 520px" alt="" /></Link>
            <div className="md:col-span-5">
              <h2 className="text-[12px] font-extrabold uppercase tracking-[0.1em] text-black">{LABELS.featured}</h2>
              <h3 className="mt-3 text-[22px] lg:text-[24px] font-bold leading-[1.2] tracking-[-0.01em] text-black">
                <Link href={postHref(feature, urlStructure)} className="hover:underline decoration-2 underline-offset-4"><LiveTag post={feature} />{feature.title}</Link>
              </h3>
              <Link href={postHref(feature, urlStructure)} className="mt-5 inline-block bg-black px-4 py-2 text-[11px] font-extrabold uppercase tracking-[0.08em] text-white hover:bg-[var(--primary-color)]">
                {LABELS.readMore}<span className="sr-only">: {feature.title}</span>
              </Link>
            </div>
          </section>
        ) : null}

        {blocks.map(({ s, posts }, idx) => {
          const [first, ...rest] = posts;
          return (
            <section key={`${s.name}-${idx}`} className="mt-10 border-t border-[#e3e3e3] pt-10">
              <MoBlock lead={first} list={rest} urlStructure={urlStructure} flip={idx % 2 === 0} label={<MoLabel href={s.viewAllUrl}>{s.name}</MoLabel>} />
            </section>
          );
        })}
      </div>

      <aside className="lg:col-span-4 lg:border-l border-[#e3e3e3] lg:pl-8 theme-rail">
        <StickyRail>
        {popular.length ? (
          <section>
            <MoLabel href={trending?.viewAllUrl}>{trending?.name || 'Trending Now'}</MoLabel>
            <ul className="list-disc pl-4 space-y-3 marker:text-black">
              {popular.map((p, i) => (
                <li key={postKey(p, i)} className="text-[13px] leading-[1.45] text-black">
                  <Link href={postHref(p, urlStructure)} className="hover:underline underline-offset-2">{p.title}</Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <section id="newsletter" className={`scroll-mt-28 ${popular.length ? 'mt-8' : ''} bg-[var(--primary-color)] p-6 text-white`}>
          <h2 className="text-[30px] font-black italic uppercase leading-[0.95] tracking-[-0.02em]">{LABELS.newsletter}</h2>
          <Newsletter title={false} dark className="mt-3" buttonClass="bg-black text-white hover:bg-black/80" />
        </section>
        <div className="mt-8">
          <FollowNewsletter tpl="modern" stack newsletter={false} className="mb-8" />
          <Sidebar variant="homepage" excludePostKeys={excludePostKeys} skipTypes={popular.length ? ['trending', ...FOLLOW_WIDGETS] : FOLLOW_WIDGETS} />
        </div>
        </StickyRail>
      </aside>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* News: a big-photo daily in the site's colour. Full-width lead, a    */
/* strip of top stories, then each section as a big picture and list. */
/* ------------------------------------------------------------------ */

const NwKicker = ({ post, className = '' }) => <Kicker post={post} className={`text-[12px] font-bold text-[var(--primary-color)] ${className}`} />;

const NwRow = ({ post, urlStructure, dek = true, thumb = 'w-[120px] lg:w-[150px]' }) => (
  <article className="flex gap-5 py-5 first:pt-0 last:pb-0">
    <div className="min-w-0 flex-1">
      <NwKicker post={post} />
      <h3 className="mt-1 text-[16px] lg:text-[18px] font-bold leading-[1.3] text-[#111]">
        <Link href={postHref(post, urlStructure)} className="hover:underline"><LiveTag post={post} />{post.title}</Link>
      </h3>
      {dek && summaryOf(post) ? <p className="mt-1.5 hidden sm:block text-[14px] leading-[1.5] text-[#555] line-clamp-2">{summaryOf(post)}</p> : null}
      <div className="mt-2 text-[12px] text-[#777]">{shortDate(post)}</div>
    </div>
    <Link href={postHref(post, urlStructure)} className={`flex-none ${thumb}`} tabIndex={-1} aria-hidden="true">
      <Pic post={post} ratio="4/3" sizes="150px" alt="" />
    </Link>
  </article>
);

const NwHeading = ({ children, href }) => (
  <div className="mb-6 flex items-end justify-between gap-4 border-b border-[#e5e5e5]">
    <h2 className="-mb-px border-b-[3px] border-[var(--primary-color)] pb-2 text-[22px] lg:text-[26px] font-extrabold tracking-[-0.01em] text-[#111]">{children}</h2>
    <ViewAll href={href} name={children} className="pb-2 text-[13px] font-bold text-[var(--primary-color)] hover:underline" arrow />
  </div>
);

export function HomeNews({ featuredPost, sidePosts, sectionsData, urlStructure }) {
  const pool = buildPool(featuredPost, sidePosts, sectionsData);
  const { take } = makePicker(pool);
  const hero = take([featuredPost], 1)[0];
  const strip = take(sidePosts, 4);
  const sections = sectionsOf(sectionsData);
  const blocks = sections.map((s) => ({ s, posts: take(s.posts, 4, { fill: false, repeat: true }) })).filter((b) => b.posts.length === 4);

  return (
    <div className="pb-16">
      {hero ? (
        <section className="bleed -mt-7 bg-[var(--primary-color)] text-white">
          <Link href={postHref(hero, urlStructure)} className="group relative block">
            <Pic post={hero} ratio="auto" className="h-[60svh] min-h-[380px] max-h-[600px] w-full !aspect-auto bg-[var(--primary-color)]" sizes="100vw" priority alt="" />
            <div className="absolute inset-0" style={{ background: 'linear-gradient(to top, color-mix(in srgb, var(--primary-color) 55%, black) 0%, color-mix(in srgb, var(--primary-color) 35%, transparent) 55%, transparent 100%)' }} />
            <div className="absolute inset-x-0 bottom-0">
              <div className="container mx-auto px-4 lg:px-8 pb-10 lg:pb-14">
                <Kicker post={hero} className="inline-block rounded-sm bg-white px-2 py-1 text-[12px] font-bold uppercase tracking-[0.08em] text-[var(--primary-color)]" />
                <h1 className="mt-3 max-w-4xl text-[30px] sm:text-[40px] lg:text-[54px] font-extrabold leading-[1.05] tracking-[-0.025em] group-hover:underline decoration-[3px] underline-offset-[6px]">
                  <LiveTag post={hero} />{hero.title}
                </h1>
                {summaryOf(hero) ? <p className="mt-4 hidden md:block max-w-2xl text-[17px] leading-[1.5] text-white/90 line-clamp-2">{summaryOf(hero)}</p> : null}
              </div>
            </div>
          </Link>
          {strip.length ? (
            <div className="bg-white text-[#111] border-b border-[#e5e5e5]">
              <div className="container mx-auto px-4 lg:px-8">
                <h2 className="sr-only">{LABELS.topStories}</h2>
                <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 lg:divide-x divide-[#e5e5e5]">
                  {strip.map((p, i) => (
                    <li key={postKey(p, i)} className="py-4 lg:px-5 first:lg:pl-0">
                      <Link href={postHref(p, urlStructure)} className="group flex items-center gap-3">
                        <Pic post={p} ratio="1/1" sizes="64px" className="w-14 flex-none rounded" alt="" />
                        <span className="text-[14px] font-semibold leading-[1.35] line-clamp-3 group-hover:underline">{p.title}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      <FollowNewsletter tpl="news" className="mt-14" />

      {blocks.map(({ s, posts }, idx) => {
        const [first, ...rest] = posts;
        const flip = idx % 2 === 1;
        return (
          <section key={`${s.name}-${idx}`} className="mt-14">
            <NwHeading href={s.viewAllUrl}>{s.name}</NwHeading>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <article className={`lg:col-span-7 ${flip ? 'lg:order-2' : ''}`}>
                <Link href={postHref(first, urlStructure)} className="block" tabIndex={-1} aria-hidden="true"><Pic post={first} ratio="16/10" sizes="(max-width: 1024px) 100vw, 680px" alt="" /></Link>
                <NwKicker post={first} className="mt-4" />
                <h3 className="mt-1 text-[22px] lg:text-[26px] font-extrabold leading-[1.2] tracking-[-0.01em] text-[#111]">
                  <Link href={postHref(first, urlStructure)} className="hover:underline"><LiveTag post={first} />{first.title}</Link>
                </h3>
                {summaryOf(first) ? <p className="mt-2 text-[15px] leading-[1.55] text-[#555] line-clamp-2">{summaryOf(first)}</p> : null}
                <Meta post={first} className="mt-2 text-[12px] text-[#777]" />
              </article>
              <div className={`lg:col-span-5 divide-y divide-[#e5e5e5] ${flip ? 'lg:order-1' : ''}`}>
                {rest.map((p, i) => <NwRow key={postKey(p, i)} post={p} urlStructure={urlStructure} dek={false} />)}
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Magazine: a warm paper-coloured front with Newsreader headlines.     */
/* Text column, framed main story, numbered trending list.              */
/* ------------------------------------------------------------------ */

const MgByline = ({ post }) => {
  const name = authorName(post);
  return (
    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#7a7468]">
      {name ? <span className="text-[var(--primary-color)] font-medium">{name}</span> : <span />}
      <span>{shortDate(post)}</span>
    </div>
  );
};

const MgTitle = ({ post, urlStructure, className, as: Tag = 'h3' }) => (
  <Tag className={`font-newsreader font-semibold text-[#1d1b17] ${className}`}>
    <Link href={postHref(post, urlStructure)} className="hover:text-[var(--primary-color)]"><LiveTag post={post} />{post.title}</Link>
  </Tag>
);

const MgRule = ({ children, href }) => (
  <div className="mb-6 flex items-center gap-5">
    <h2 className="flex-none text-[13px] font-bold uppercase tracking-[0.14em] text-[#1d1b17]">{children}</h2>
    <div className="h-px flex-1 bg-[#1d1b17]" />
    <ViewAll href={href} name={children} className="flex-none text-[12px] font-semibold uppercase tracking-[0.1em] text-[#1d1b17] hover:text-[var(--primary-color)]" />
  </div>
);

export function HomeMagazine({ featuredPost, sidePosts, sectionsData, urlStructure }) {
  const pool = buildPool(featuredPost, sidePosts, sectionsData);
  const { take } = makePicker(pool);
  const main = take([featuredPost], 1)[0];
  const left = take(sidePosts, 3);
  const underMain = take(sidePosts, 2);
  const trendingSection = trendingOf(sectionsData);
  const trending = take(trendingSection?.posts, 5);
  const trendPic = take(trendingSection?.posts, 1)[0];
  const sections = sectionsOf(sectionsData).filter((s) => s !== trendingSection);
  // A section shows a lead plus four (5) or, when short, a row of three; never a gap.
  const blocks = sections
    .map((s) => ({ s, posts: take(s.posts, 5, { fill: false, repeat: true }) }))
    .filter((b) => b.posts.length >= 3)
    .map((b) => ({ ...b, posts: b.posts.length >= 5 ? b.posts : b.posts.slice(0, 3) }));

  return (
    <div className="pb-16 text-[#1d1b17]">
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-0">
        <div className="order-1 lg:order-2 lg:col-span-6 lg:px-6">
          {main ? (
            <article className="border border-[#d8d0c2] p-3 lg:p-4">
              <Link href={postHref(main, urlStructure)} className="block" tabIndex={-1} aria-hidden="true">
                <Pic post={main} ratio="16/10" sizes="(max-width: 1024px) 100vw, 600px" priority alt="" />
              </Link>
              <div className="px-1 pt-4 pb-1">
                <Kicker post={main} className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--primary-color)]" />
                <MgTitle post={main} urlStructure={urlStructure} as="h1" className="mt-1 text-[30px] lg:text-[36px] leading-[1.1]" />
                {summaryOf(main) ? <p className="mt-3 text-[14px] leading-[1.65] text-[#5b564c]">{summaryOf(main)}</p> : null}
                <MgByline post={main} />
              </div>
              {underMain.length ? (
                <div className="mt-3 divide-y divide-[#d8d0c2] border-t border-[#d8d0c2]">
                  {underMain.map((p, i) => (
                    <article key={postKey(p, i)} className="flex gap-4 px-1 py-4">
                      <Link href={postHref(p, urlStructure)} className="w-[120px] flex-none" tabIndex={-1} aria-hidden="true"><Pic post={p} ratio="4/3" sizes="120px" alt="" /></Link>
                      <div className="min-w-0">
                        <MgTitle post={p} urlStructure={urlStructure} className="text-[19px] leading-[1.2]" />
                        <MgByline post={p} />
                      </div>
                    </article>
                  ))}
                </div>
              ) : null}
            </article>
          ) : null}
        </div>

        <div className="order-2 lg:order-1 lg:col-span-3 lg:pr-6">
          <h2 className="mb-4 border-b border-[#d8d0c2] pb-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-[var(--primary-color)]">{LABELS.topStories}</h2>
          <div className="divide-y divide-[#d8d0c2]">
            {left.map((p, i) => (
              <article key={postKey(p, i)} className="py-5 first:pt-0">
                <MgTitle post={p} urlStructure={urlStructure} className="text-[22px] leading-[1.15]" />
                {summaryOf(p) ? <p className="mt-2 text-[13px] leading-[1.6] text-[#5b564c] line-clamp-4">{summaryOf(p)}</p> : null}
                <MgByline post={p} />
              </article>
            ))}
          </div>
        </div>

        <aside className="order-3 lg:col-span-3 lg:pl-6">
          {trending.length ? (
            <>
              <h2 className="mb-4 border-b border-[#d8d0c2] pb-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-[var(--primary-color)]">{trendingSection?.name || 'Trending Now'}</h2>
              <ol className="divide-y divide-[#d8d0c2]">
                {trending.map((p, i) => (
                  <li key={postKey(p, i)} className="flex gap-3 py-3.5 first:pt-0">
                    <span aria-hidden="true" className="font-newsreader text-[34px] font-semibold leading-[0.85] text-[#bdb3a2] w-6 flex-none">{i + 1}</span>
                    <Link href={postHref(p, urlStructure)} className="font-newsreader text-[18px] font-semibold leading-[1.2] hover:text-[var(--primary-color)]">{p.title}</Link>
                  </li>
                ))}
              </ol>
            </>
          ) : null}
          {trendPic ? (
            <article className="mt-4 border-t border-[#d8d0c2] pt-4">
              <Link href={postHref(trendPic, urlStructure)} className="block" tabIndex={-1} aria-hidden="true"><Pic post={trendPic} ratio="16/10" sizes="300px" alt="" /></Link>
              <MgTitle post={trendPic} urlStructure={urlStructure} className="mt-3 text-[19px] leading-[1.2]" />
              <MgByline post={trendPic} />
            </article>
          ) : null}
        </aside>
      </section>

      <FollowNewsletter tpl="magazine" className="mt-14" />

      <div className="mt-14 space-y-14">
        {blocks.map(({ s, posts }, idx) => (
          <section key={`${s.name}-${idx}`}>
            <MgRule href={s.viewAllUrl}>{s.name}</MgRule>
            <div className={`grid grid-cols-1 sm:grid-cols-2 ${posts.length >= 5 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-x-6 gap-y-8`}>
              {posts.map((p, i) => {
                const big = i === 0 && posts.length >= 5;
                return (
                  <article key={postKey(p, i)} className={big ? 'sm:col-span-2 lg:row-span-2' : (i === 0 ? 'sm:col-span-2 lg:col-span-1' : '')}>
                    <Link href={postHref(p, urlStructure)} className="block" tabIndex={-1} aria-hidden="true"><Pic post={p} ratio={big ? '4/3' : '16/10'} sizes={big ? '(max-width: 1024px) 100vw, 600px' : '(max-width: 640px) 100vw, 380px'} alt="" /></Link>
                    <MgTitle post={p} urlStructure={urlStructure} className={`mt-3 ${big ? 'text-[28px] lg:text-[32px] leading-[1.1]' : 'text-[20px] leading-[1.2]'}`} />
                    {big && summaryOf(p) ? <p className="mt-2 text-[14px] leading-[1.6] text-[#5b564c] line-clamp-3">{summaryOf(p)}</p> : null}
                    <MgByline post={p} />
                  </article>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Minimal: lots of white space, one big headline beside a wide        */
/* picture, quiet cards in rows of three, a newsletter box.            */
/* ------------------------------------------------------------------ */

const MnHeading = ({ children, href }) => (
  <div className="mb-6 flex items-end justify-between gap-4">
    <h2 className="text-[22px] lg:text-[24px] font-bold tracking-[-0.01em] text-[#111]">{children}</h2>
    <ViewAll href={href} name={children} className="text-[14px] font-medium text-[#111] hover:underline" arrow />
  </div>
);

const MnKicker = ({ post }) => <Kicker post={post} className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--primary-color)]" />;

const MnMeta = ({ post }) => {
  const name = authorName(post);
  const parts = [shortDate(post), readMinutes(post)].filter(Boolean);
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[#6f6f6f]">
      {name ? <span className="font-medium text-[#111]">{name}</span> : null}
      {parts.map((t, i) => <span key={t}>{name || i > 0 ? <span aria-hidden="true" className="mr-2">·</span> : null}{t}</span>)}
    </div>
  );
};

const MnCard = ({ post, urlStructure, sizes }) => (
  <article className="border border-[#ececec] bg-white">
    <Link href={postHref(post, urlStructure)} className="block" tabIndex={-1} aria-hidden="true"><Pic post={post} ratio="16/10" sizes={sizes} alt="" /></Link>
    <div className="p-5">
      <MnKicker post={post} />
      <h3 className="mt-2 text-[18px] font-semibold leading-[1.35] text-[#111]">
        <Link href={postHref(post, urlStructure)} className="hover:underline underline-offset-4"><LiveTag post={post} />{post.title}</Link>
      </h3>
      <MnMeta post={post} />
    </div>
  </article>
);

const MnRow = ({ post, urlStructure }) => (
  <article className="flex items-start gap-5 py-5 first:pt-0">
    <Link href={postHref(post, urlStructure)} className="w-[112px] lg:w-[150px] flex-none" tabIndex={-1} aria-hidden="true"><Pic post={post} ratio="3/2" sizes="150px" alt="" /></Link>
    <div className="min-w-0">
      <MnKicker post={post} />
      <h3 className="mt-1 text-[17px] lg:text-[19px] font-semibold leading-[1.35] text-[#111]">
        <Link href={postHref(post, urlStructure)} className="hover:underline underline-offset-4"><LiveTag post={post} />{post.title}</Link>
      </h3>
      <MnMeta post={post} />
    </div>
  </article>
);

export function HomeMinimal({ featuredPost, sidePosts, sectionsData, urlStructure }) {
  const pool = buildPool(featuredPost, sidePosts, sectionsData);
  const { take } = makePicker(pool);
  const hero = take([featuredPost], 1)[0];
  const featured = take(sidePosts, 3);
  const sections = sectionsOf(sectionsData);
  const first = sections[0];
  const firstList = take(first?.posts, 5, { fill: false, repeat: true });
  const blocks = sections.slice(1).map((s) => ({ s, posts: take(s.posts, 3, { fill: false, repeat: true }) })).filter((b) => b.posts.length === 3);

  return (
    <div className="pb-20 mx-auto max-w-[1200px]">
      {hero ? (
        <section className="grid grid-cols-1 lg:grid-cols-12 items-center gap-8 lg:gap-12">
          <Link href={postHref(hero, urlStructure)} className="lg:col-span-7 lg:order-2 block" tabIndex={-1} aria-hidden="true">
            <Pic post={hero} ratio="16/11" sizes="(max-width: 1024px) 100vw, 720px" priority alt="" />
          </Link>
          <div className="lg:col-span-5 lg:order-1">
            <MnKicker post={hero} />
            <h1 className="mt-4 text-[32px] sm:text-[40px] lg:text-[46px] font-bold leading-[1.1] tracking-[-0.025em] text-[#111]">
              <Link href={postHref(hero, urlStructure)} className="hover:underline underline-offset-[6px] decoration-2"><LiveTag post={hero} />{hero.title}</Link>
            </h1>
            {summaryOf(hero) ? <p className="mt-5 text-[17px] leading-[1.65] text-[#555] line-clamp-3">{summaryOf(hero)}</p> : null}
            <MnMeta post={hero} />
            <Link href={postHref(hero, urlStructure)} className="mt-7 inline-block rounded-full bg-[#111] px-5 py-3 text-[14px] font-medium text-white hover:bg-[var(--primary-color)]">{LABELS.readMore}<span className="sr-only">: {hero.title}</span></Link>
          </div>
        </section>
      ) : null}

      {featured.length ? (
        <section className="mt-16">
          <MnHeading>{LABELS.topStories}</MnHeading>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {featured.map((p, i) => <MnCard key={postKey(p, i)} post={p} urlStructure={urlStructure} sizes="(max-width: 768px) 100vw, 380px" />)}
          </div>
        </section>
      ) : null}

      {firstList.length ? (
        <section className="mt-16 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-8">
            <MnHeading href={first.viewAllUrl}>{first.name}</MnHeading>
            <div className="divide-y divide-[#ececec]">{firstList.map((p, i) => <MnRow key={postKey(p, i)} post={p} urlStructure={urlStructure} />)}</div>
          </div>
          <aside className="lg:col-span-4">
            <StickyRail>
              <FollowNewsletter tpl="minimal" stack />
            </StickyRail>
          </aside>
        </section>
      ) : null}

      {blocks.map(({ s, posts }, idx) => (
        <section key={`${s.name}-${idx}`} className="mt-16">
          <MnHeading href={s.viewAllUrl}>{s.name}</MnHeading>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {posts.map((p, i) => <MnCard key={postKey(p, i)} post={p} urlStructure={urlStructure} sizes="(max-width: 768px) 100vw, 380px" />)}
          </div>
        </section>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Spotlight: friendly and modern. A split lead story, rows of rounded */
/* cards, one big photo card.                                          */
/* ------------------------------------------------------------------ */

const SpHeading = ({ children, href }) => (
  <div className="mb-6 flex items-end justify-between gap-4">
    <h2 className="text-[22px] lg:text-[26px] font-extrabold tracking-[-0.02em] text-[#141414]">{children}</h2>
    <ViewAll href={href} name={children} className="rounded-full border border-[#e2e2de] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--primary-color)] hover:bg-[#f4f4f2]" arrow />
  </div>
);

const SpSource = ({ post }) => {
  const label = categoryLabel(post);
  return (
    <div className="flex items-center gap-2 text-[12px] text-[#6b6b6b]">
      {label ? <span className="font-semibold text-[var(--primary-color)]">{label}</span> : null}
      {label && shortDate(post) ? <span aria-hidden="true">·</span> : null}
      <span>{shortDate(post)}</span>
    </div>
  );
};

const SpCard = ({ post, urlStructure, sizes, excerpt = true }) => (
  <article className="flex flex-col">
    <Link href={postHref(post, urlStructure)} className="block" tabIndex={-1} aria-hidden="true"><Pic post={post} ratio="4/3" sizes={sizes} className="rounded-xl" alt="" /></Link>
    <div className="mt-3"><SpSource post={post} /></div>
    <h3 className="mt-2 text-[17px] font-bold leading-[1.35] text-[#141414]">
      <Link href={postHref(post, urlStructure)} className="hover:text-[var(--primary-color)]"><LiveTag post={post} />{post.title}</Link>
    </h3>
    {excerpt && summaryOf(post) ? <p className="mt-2 text-[14px] leading-[1.55] text-[#5f5f5f] line-clamp-3">{summaryOf(post)}</p> : null}
    {authorName(post) ? <div className="mt-3 text-[12px] text-[#6b6b6b]"><span className="font-medium text-[#141414]">{authorName(post)}</span>{readMinutes(post) ? ` · ${readMinutes(post)}` : ''}</div> : null}
  </article>
);

export function HomeSpotlight({ featuredPost, sidePosts, sectionsData, urlStructure }) {
  const pool = buildPool(featuredPost, sidePosts, sectionsData);
  const { take } = makePicker(pool);
  const lead = take([featuredPost], 1)[0];
  const latest = take(sidePosts, 4);
  const sections = sectionsOf(sectionsData);
  // Rows are always full: four cards, or one big photo card with four below (or alone).
  const blocks = sections
    .map((s, idx) => ({ s, big: idx === 1, posts: take(s.posts, idx === 1 ? 5 : 4, { fill: false, repeat: true }) }))
    .filter((b) => (b.big ? b.posts.length >= 1 : b.posts.length === 4))
    .map((b) => (b.big && b.posts.length < 5 ? { ...b, posts: b.posts.slice(0, 1) } : b));

  return (
    <div className="pb-16 mx-auto max-w-[1200px]">
      {lead ? (
        <section className="grid grid-cols-1 md:grid-cols-12 items-center gap-6 lg:gap-10 rounded-3xl bg-[#f4f4f2] p-4 lg:p-6">
          <Link href={postHref(lead, urlStructure)} className="md:col-span-7 block" tabIndex={-1} aria-hidden="true">
            <Pic post={lead} ratio="16/11" sizes="(max-width: 768px) 100vw, 680px" priority className="rounded-2xl" alt="" />
          </Link>
          <div className="md:col-span-5 md:pr-4">
            <SpSource post={lead} />
            <h1 className="mt-3 text-[28px] lg:text-[38px] font-extrabold leading-[1.15] tracking-[-0.025em] text-[#141414]">
              <Link href={postHref(lead, urlStructure)} className="hover:text-[var(--primary-color)]"><LiveTag post={lead} />{lead.title}</Link>
            </h1>
            {summaryOf(lead) ? <p className="mt-4 text-[16px] leading-[1.6] text-[#5f5f5f] line-clamp-3">{summaryOf(lead)}</p> : null}
            {authorName(lead) ? <div className="mt-4 text-[13px] text-[#6b6b6b]"><span className="font-semibold text-[#141414]">{authorName(lead)}</span>{readMinutes(lead) ? ` · ${readMinutes(lead)}` : ''}</div> : null}
          </div>
        </section>
      ) : null}

      {latest.length ? (
        <section className="mt-14">
          <SpHeading>{LABELS.topStories}</SpHeading>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {latest.map((p, i) => <SpCard key={postKey(p, i)} post={p} urlStructure={urlStructure} sizes="(max-width: 640px) 100vw, 290px" />)}
          </div>
        </section>
      ) : null}

      <FollowNewsletter tpl="spotlight" className="mt-14" />

      {blocks.map(({ s, big, posts }, idx) => {
        if (big) {
          const [top, ...rest] = posts;
          return (
            <section key={`${s.name}-${idx}`} className="mt-14">
              <SpHeading href={s.viewAllUrl}>{s.name}</SpHeading>
              <Link href={postHref(top, urlStructure)} className="group block">
                <Pic post={top} ratio="21/9" sizes="(max-width: 1200px) 100vw, 1200px" className="rounded-2xl !aspect-[4/3] sm:!aspect-[21/9]" alt="">
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-6 lg:p-8 text-white">
                    <div className="text-[12px] text-white/85">{[categoryLabel(top), shortDate(top)].filter(Boolean).join(' · ')}</div>
                    <h3 className="mt-2 max-w-3xl text-[22px] lg:text-[32px] font-extrabold leading-[1.2] tracking-[-0.02em] group-hover:underline underline-offset-4">{top.title}</h3>
                  </div>
                </Pic>
              </Link>
              {rest.length ? <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {rest.map((p, i) => <SpCard key={postKey(p, i)} post={p} urlStructure={urlStructure} sizes="(max-width: 640px) 100vw, 290px" excerpt={false} />)}
              </div> : null}
            </section>
          );
        }
        return (
          <section key={`${s.name}-${idx}`} className="mt-14">
            <SpHeading href={s.viewAllUrl}>{s.name}</SpHeading>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {posts.map((p, i) => <SpCard key={postKey(p, i)} post={p} urlStructure={urlStructure} sizes="(max-width: 640px) 100vw, 290px" excerpt={false} />)}
            </div>
          </section>
        );
      })}
    </div>
  );
}

export const THEME_HOMES = {
  editorial: HomeEditorial,
  modern: HomeModern,
  news: HomeNews,
  magazine: HomeMagazine,
  minimal: HomeMinimal,
  spotlight: HomeSpotlight,
};
