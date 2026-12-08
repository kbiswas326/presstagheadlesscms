// Category, tag, search and "all stories" pages for the templates other than Classic.
import Sidebar from '../components/Sidebar';
import FollowNewsletter, { FOLLOW_WIDGETS } from './FollowNewsletter';
import StickyRail from './StickyRail';
import { Link, Pic, LiveTag, LABELS, postHref, postKey, categoryLabel, authorName, shortDate, summaryOf } from './kit';

const Empty = () => <div className="py-20 text-center text-[#666]">{LABELS.noPosts}</div>;

const pageHref = (baseUrl, n) => (n <= 1 ? baseUrl : `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}page=${n}`);

// Page numbers in the site's colour. Phones get Previous, nearby pages and Next.
function Pager({ page, totalPages, baseUrl, round = false }) {
  const current = Number(page) || 1;
  const total = Number(totalPages) || 0;
  if (!baseUrl || total <= 1) return null;
  const near = new Set([1, total, current - 1, current, current + 1].filter((n) => n >= 1 && n <= total));
  if (current <= 3) [2, 3, 4].forEach((n) => n <= total && near.add(n));
  if (current >= total - 2) [total - 1, total - 2, total - 3].forEach((n) => n >= 1 && near.add(n));
  const nums = [...near].sort((a, b) => a - b);
  const shape = round ? 'rounded-full' : 'rounded-[4px]';
  const cell = `inline-flex h-10 min-w-10 items-center justify-center px-3 text-[14px] font-semibold ${shape}`;
  const items = [];
  nums.forEach((n, i) => {
    if (i > 0 && n - nums[i - 1] > 1) items.push(<span key={`gap-${n}`} className="hidden sm:inline-flex h-10 items-center px-1 text-[#999]" aria-hidden="true">&hellip;</span>);
    const far = Math.abs(n - current) > 1 && n !== 1 && n !== total;
    items.push(n === current
      ? <span key={n} aria-current="page" className={`${cell} bg-[var(--primary-color)] text-white`}>{n}</span>
      : <Link key={n} href={pageHref(baseUrl, n)} className={`${cell} ${far ? 'hidden sm:inline-flex' : ''} border border-[#ddd] text-[#222] hover:border-[var(--primary-color)] hover:text-[var(--primary-color)]`}>{n}</Link>);
  });
  const step = (n, label, rel) => (n >= 1 && n <= total
    ? <Link href={pageHref(baseUrl, n)} rel={rel} className={`${cell} border border-[#ddd] text-[#222] hover:border-[var(--primary-color)] hover:text-[var(--primary-color)]`}>{label}</Link>
    : <span className={`${cell} border border-[#eee] text-[#bbb]`} aria-hidden="true">{label}</span>);
  return (
    <nav aria-label="Pagination" className="mt-12 flex flex-wrap items-center justify-center gap-1.5">
      {step(current - 1, 'Previous', 'prev')}
      {items}
      {step(current + 1, 'Next', 'next')}
    </nav>
  );
}

const Crumbs = ({ title, className = '' }) => (
  <nav aria-label="Breadcrumb" className={`flex items-center gap-2 text-[12px] text-[#777] ${className}`}>
    <Link href="/" className="hover:underline">{LABELS.home}</Link><span aria-hidden="true">/</span><span className="truncate">{title}</span>
  </nav>
);

// Follow Us + Newsletter sit at the top of the sidebar; without a sidebar
// they get their own box under the stories.
const Rail = ({ tpl, className = '' }) => (
  <aside className={`lg:col-span-4 theme-rail ${className}`}>
    <StickyRail>
      <FollowNewsletter tpl={tpl} stack className="mb-8" />
      <Sidebar variant="post" skipTypes={FOLLOW_WIDGETS} />
    </StickyRail>
  </aside>
);

const metaLine = (p) => [authorName(p), shortDate(p)].filter(Boolean).join(' · ');

export default function ThemeListing({ tpl, title, kicker, posts, page, totalPages, baseUrl, urlStructure, sidebar = true }) {
  const list = Array.isArray(posts) ? posts : [];
  const has = list.length > 0;
  const pager = <Pager page={page} totalPages={totalPages} baseUrl={baseUrl} round={tpl === 'spotlight' || tpl === 'minimal'} />;
  const main = sidebar ? 'lg:col-span-8' : 'lg:col-span-12';
  const [lead, ...rest] = list;

  if (tpl === 'editorial') {
    return (
      <div className="pb-16 text-[#121212]">
        <header className="text-center pt-2 pb-6 border-b-[3px] border-double border-[#121212]">
          <Crumbs title={title} className="mb-4 justify-center" />
          {kicker ? <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6b6b6b]">{kicker}</div> : null}
          <h1 className="mt-2 text-[40px] lg:text-[56px] font-black tracking-[-0.03em] leading-[1.05]">{title}</h1>
        </header>
        <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className={main}>
            {has ? (
              <>
                <article className="pb-8 border-b border-[#d9d9d6]">
                  <Link href={postHref(lead, urlStructure)} className="block"><Pic post={lead} ratio="3/2" sizes="(max-width: 1024px) 100vw, 760px" priority /></Link>
                  <div className="mt-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--primary-color)]">{categoryLabel(lead)}</div>
                  <h2 className="mt-1 text-[28px] lg:text-[34px] font-extrabold tracking-[-0.02em] leading-[1.12]"><Link href={postHref(lead, urlStructure)} className="hover:underline"><LiveTag post={lead} />{lead.title}</Link></h2>
                  {summaryOf(lead) ? <p className="mt-2 text-[18px] leading-[1.5] text-[#444]">{summaryOf(lead)}</p> : null}
                  <div className="mt-2 text-[12px] text-[#6b6b6b]">{metaLine(lead)}</div>
                </article>
                <div className="divide-y divide-[#d9d9d6]">
                  {rest.map((p, i) => (
                    <article key={postKey(p, i)} className="flex gap-6 py-6">
                      <div className="min-w-0 flex-1">
                        <h2 className="text-[19px] lg:text-[22px] font-bold leading-[1.25]"><Link href={postHref(p, urlStructure)} className="hover:underline"><LiveTag post={p} />{p.title}</Link></h2>
                        {summaryOf(p) ? <p className="mt-2 hidden sm:block text-[16px] leading-[1.5] text-[#444] line-clamp-2">{summaryOf(p)}</p> : null}
                        <div className="mt-2 text-[12px] text-[#6b6b6b]">{metaLine(p)}</div>
                      </div>
                      <Link href={postHref(p, urlStructure)} className="w-[120px] sm:w-[200px] flex-none" tabIndex={-1} aria-hidden="true"><Pic post={p} ratio="3/2" sizes="200px" alt="" /></Link>
                    </article>
                  ))}
                </div>
                {pager}
              </>
            ) : <Empty />}
            {sidebar ? null : <FollowNewsletter tpl={tpl} className="mt-12" />}
          </div>
          {sidebar ? <Rail tpl={tpl} className="lg:border-l lg:border-[#d9d9d6] lg:pl-8" /> : null}
        </div>
      </div>
    );
  }

  if (tpl === 'modern') {
    // Like the Modern homepage: a big story beside a list of five, then the
    // rest as a three-across grid.
    const side = list.slice(1, 6);
    const more = list.slice(6);
    const byline = (p) => [shortDate(p), authorName(p)].filter(Boolean).join(' - ');
    return (
      <div className="pb-16 text-black">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className={`${main} min-w-0`}>
            <header className="mb-6">
              <Crumbs title={title} className="mb-3" />
              {kicker ? <div className="text-[12px] font-extrabold uppercase tracking-[0.1em] text-[var(--primary-color)]">{kicker}</div> : null}
              <h1 className="mt-1 text-[30px] lg:text-[36px] font-extrabold italic uppercase leading-[1.05] tracking-[-0.02em]">{title}</h1>
            </header>
            {has ? (
              <>
                <div className="grid grid-cols-1 md:grid-cols-12 gap-y-8 pb-10 border-b border-[#e3e3e3]">
                  <article className={side.length ? 'md:col-span-7 md:pr-6 md:border-r border-[#e3e3e3]' : 'md:col-span-12'}>
                    <Link href={postHref(lead, urlStructure)} className="block" tabIndex={-1} aria-hidden="true"><Pic post={lead} ratio="4/3" sizes="(max-width: 768px) 100vw, 520px" priority alt="" /></Link>
                    <h2 className="mt-4 text-[21px] lg:text-[24px] font-bold leading-[1.2] tracking-[-0.01em]"><Link href={postHref(lead, urlStructure)} className="hover:underline decoration-2 underline-offset-4"><LiveTag post={lead} />{lead.title}</Link></h2>
                    {summaryOf(lead) ? <p className="mt-2 text-[14px] leading-[1.55] text-[#333] line-clamp-3">{summaryOf(lead)}</p> : null}
                    <div className="mt-2 text-[11px] text-[#8a8a8a]">{byline(lead)}</div>
                  </article>
                  {side.length ? (
                    <div className="md:col-span-5 md:pl-6 divide-y divide-[#e3e3e3]">
                      {side.map((p, i) => (
                        <article key={postKey(p, i)} className="flex gap-4 py-4 first:pt-0 last:pb-0">
                          <Link href={postHref(p, urlStructure)} className="w-[76px] lg:w-[84px] flex-none" tabIndex={-1} aria-hidden="true"><Pic post={p} ratio="1/1" sizes="84px" alt="" /></Link>
                          <h2 className="min-w-0 text-[14px] lg:text-[15px] font-medium leading-[1.4]"><Link href={postHref(p, urlStructure)} className="hover:underline underline-offset-2"><LiveTag post={p} />{p.title}</Link></h2>
                        </article>
                      ))}
                    </div>
                  ) : null}
                </div>
                {more.length ? (
                  <section className="mt-10">
                    <h2 className="mb-5 text-[12px] font-extrabold uppercase tracking-[0.1em]">{LABELS.latestStories}</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-8">
                      {more.map((p, i) => (
                        <article key={postKey(p, i)}>
                          <Link href={postHref(p, urlStructure)} className="block" tabIndex={-1} aria-hidden="true"><Pic post={p} ratio="16/10" sizes="(max-width: 640px) 100vw, 260px" alt="" /></Link>
                          <h3 className="mt-3 text-[14px] font-bold leading-[1.35]"><Link href={postHref(p, urlStructure)} className="hover:underline underline-offset-2"><LiveTag post={p} />{p.title}</Link></h3>
                          <div className="mt-1.5 text-[11px] text-[#8a8a8a]">{byline(p)}</div>
                        </article>
                      ))}
                    </div>
                  </section>
                ) : null}
                {pager}
              </>
            ) : <Empty />}
            {sidebar ? null : <FollowNewsletter tpl={tpl} className="mt-12" />}
          </div>
          {sidebar ? <Rail tpl={tpl} className="lg:border-l lg:border-[#e3e3e3] lg:pl-8" /> : null}
        </div>
      </div>
    );
  }

  if (tpl === 'news') {
    return (
      <div className="pb-16">
        <header className="bleed -mt-7 text-white bg-[var(--primary-color)]">
          <div className="container mx-auto px-4 lg:px-8 py-10 lg:py-14">
            <Crumbs title={title} className="mb-4 !text-white/70" />
            {kicker ? <div className="text-[12px] font-semibold uppercase tracking-[0.14em] text-white/60">{kicker}</div> : null}
            <h1 className="mt-2 text-[36px] lg:text-[52px] font-extrabold leading-[1.05] tracking-[-0.02em]">{title}</h1>
          </div>
        </header>
        <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className={main}>
            {has ? (
              <>
                <article className="pb-6 border-b border-[#e5e5e5]">
                  <Link href={postHref(lead, urlStructure)} className="block"><Pic post={lead} ratio="16/9" sizes="(max-width: 1024px) 100vw, 760px" priority /></Link>
                  <div className="mt-4 text-[12px] font-semibold text-[var(--primary-color)]">{categoryLabel(lead)}</div>
                  <h2 className="mt-1 text-[24px] lg:text-[30px] font-extrabold leading-[1.15]"><Link href={postHref(lead, urlStructure)} className="hover:underline"><LiveTag post={lead} />{lead.title}</Link></h2>
                  {summaryOf(lead) ? <p className="mt-2 text-[16px] leading-[1.55] text-[#555] line-clamp-2">{summaryOf(lead)}</p> : null}
                  <div className="mt-2 text-[12px] text-[#777]">{shortDate(lead)}</div>
                </article>
                <div className="divide-y divide-[#e5e5e5]">
                  {rest.map((p, i) => (
                    <article key={postKey(p, i)} className="flex gap-5 py-5">
                      <div className="min-w-0 flex-1">
                        <div className="text-[12px] font-semibold text-[var(--primary-color)]">{categoryLabel(p)}</div>
                        <h2 className="mt-1 text-[17px] lg:text-[19px] font-bold leading-[1.3]"><Link href={postHref(p, urlStructure)} className="hover:underline"><LiveTag post={p} />{p.title}</Link></h2>
                        {summaryOf(p) ? <p className="mt-1.5 hidden sm:block text-[14px] leading-[1.5] text-[#555] line-clamp-2">{summaryOf(p)}</p> : null}
                        <div className="mt-2 text-[12px] text-[#777]">{shortDate(p)}</div>
                      </div>
                      <Link href={postHref(p, urlStructure)} className="w-[120px] lg:w-[170px] flex-none" tabIndex={-1} aria-hidden="true"><Pic post={p} ratio="4/3" sizes="170px" alt="" /></Link>
                    </article>
                  ))}
                </div>
                {pager}
              </>
            ) : <Empty />}
            {sidebar ? null : <FollowNewsletter tpl={tpl} className="mt-12" />}
          </div>
          {sidebar ? <Rail tpl={tpl} className="lg:border-l lg:border-[#e5e5e5] lg:pl-8" /> : null}
        </div>
      </div>
    );
  }

  if (tpl === 'magazine') {
    return (
      <div className="pb-16 text-[#1d1b17]">
        <header className="text-center pb-8 border-b border-[#1d1b17]">
          <Crumbs title={title} className="mb-4 justify-center" />
          {kicker ? <div className="text-[12px] font-semibold uppercase tracking-[0.2em] text-[var(--primary-color)]">{kicker}</div> : null}
          <h1 className="mt-2 font-newsreader text-[44px] lg:text-[64px] font-semibold leading-[1.05]">{title}</h1>
        </header>
        <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className={main}>
            {has ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-10">
                  {list.map((p, i) => (
                    <article key={postKey(p, i)} className={i === 0 ? 'sm:col-span-2' : ''}>
                      <Link href={postHref(p, urlStructure)} className="block"><Pic post={p} ratio={i === 0 ? '16/9' : '16/10'} sizes={i === 0 ? '(max-width: 1024px) 100vw, 760px' : '(max-width: 640px) 100vw, 370px'} priority={i === 0} /></Link>
                      <h2 className={`mt-3 font-newsreader font-semibold ${i === 0 ? 'text-[32px] lg:text-[38px] leading-[1.05]' : 'text-[23px] leading-[1.12]'}`}><Link href={postHref(p, urlStructure)} className="hover:text-[var(--primary-color)]"><LiveTag post={p} />{p.title}</Link></h2>
                      {i === 0 && summaryOf(p) ? <p className="mt-2 text-[14px] leading-[1.6] text-[#5b564c]">{summaryOf(p)}</p> : null}
                      <div className="mt-2 text-[12px] text-[#7a7468]">{authorName(p) ? <>By <span className="text-[var(--primary-color)]">{authorName(p)}</span> · </> : null}{shortDate(p)}</div>
                    </article>
                  ))}
                </div>
                {pager}
              </>
            ) : <Empty />}
            {sidebar ? null : <FollowNewsletter tpl={tpl} className="mt-12" />}
          </div>
          {sidebar ? <Rail tpl={tpl} /> : null}
        </div>
      </div>
    );
  }

  if (tpl === 'spotlight') {
    return (
      <div className="pb-16 mx-auto max-w-[1200px] text-[#141414]">
        <header className="rounded-2xl bg-[#f4f4f2] px-6 py-8 lg:px-10">
          <Crumbs title={title} className="mb-4" />
          {kicker ? <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6b6b6b]">{kicker}</div> : null}
          <h1 className="mt-2 text-[34px] lg:text-[44px] font-extrabold tracking-[-0.02em] leading-[1.1]">{title}</h1>
        </header>
        <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className={main}>
            {has ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-10">
                  {list.map((p, i) => (
                    <article key={postKey(p, i)}>
                      <Link href={postHref(p, urlStructure)} className="block"><Pic post={p} ratio="4/3" sizes="(max-width: 640px) 100vw, 380px" priority={i === 0} className="rounded-xl" /></Link>
                      <div className="mt-3 flex items-center gap-2 text-[12px] text-[#6b6b6b]">{categoryLabel(p) ? <span className="font-medium text-[#141414]">{categoryLabel(p)}</span> : null}<span>{shortDate(p)}</span></div>
                      <h2 className="mt-2 text-[20px] font-semibold leading-[1.3]"><Link href={postHref(p, urlStructure)} className="hover:text-[var(--primary-color)]"><LiveTag post={p} />{p.title}</Link></h2>
                      {summaryOf(p) ? <p className="mt-2 text-[14px] leading-[1.55] text-[#5f5f5f] line-clamp-2">{summaryOf(p)}</p> : null}
                    </article>
                  ))}
                </div>
                {pager}
              </>
            ) : <Empty />}
            {sidebar ? null : <FollowNewsletter tpl={tpl} className="mt-12" />}
          </div>
          {sidebar ? <Rail tpl={tpl} /> : null}
        </div>
      </div>
    );
  }

  // minimal
  return (
    <div className="pb-16 text-[#111]">
      <header className="pb-8 border-b border-[#ececec]">
        <Crumbs title={title} className="mb-4" />
        {kicker ? <div className="text-[13px] font-semibold text-[var(--primary-color)]">{kicker}</div> : null}
        <h1 className="mt-1 text-[36px] lg:text-[48px] font-bold tracking-[-0.02em] leading-[1.1]">{title}</h1>
      </header>
      <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16">
        <div className={main}>
          {has ? (
            <>
              <div className="divide-y divide-[#ececec]">
                {list.map((p, i) => (
                  <article key={postKey(p, i)} className="flex items-start gap-6 py-6 first:pt-0">
                    <Link href={postHref(p, urlStructure)} className="w-[120px] sm:w-[220px] flex-none" tabIndex={-1} aria-hidden="true"><Pic post={p} ratio="3/2" sizes="220px" priority={i === 0} alt="" /></Link>
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold uppercase tracking-[0.12em]">{categoryLabel(p)}</div>
                      <h2 className="mt-1 text-[19px] lg:text-[23px] font-semibold leading-[1.25]"><Link href={postHref(p, urlStructure)} className="hover:underline underline-offset-4"><LiveTag post={p} />{p.title}</Link></h2>
                      {summaryOf(p) ? <p className="mt-2 hidden sm:block text-[15px] leading-[1.6] text-[#666] line-clamp-2">{summaryOf(p)}</p> : null}
                      <div className="mt-2 text-[12px] text-[#777]">{metaLine(p)}</div>
                    </div>
                  </article>
                ))}
              </div>
              {pager}
            </>
          ) : <Empty />}
          {sidebar ? null : <FollowNewsletter tpl={tpl} className="mt-12" />}
        </div>
        {sidebar ? <Rail tpl={tpl} /> : null}
      </div>
    </div>
  );
}
