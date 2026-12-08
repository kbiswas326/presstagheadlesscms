import React from 'react';
import ArticleGridCard from './ArticleGridCard';
import Pagination from './Pagination';
import Sidebar from './Sidebar';
import { resolveTemplateId } from '@/lib/templates';
import ThemeListing from '../themes/ThemeListing';
import StickyRail from '../themes/StickyRail';

export default function TemplateListing({
  templateId = 'classic',
  heading,
  title,
  kicker,
  meta,
  posts,
  page,
  totalPages,
  baseUrl,
  primaryColor = '#006356',
  urlStructure,
  sidebar = true,
}) {
  const hasPosts = Array.isArray(posts) && posts.length > 0;
  const tpl = resolveTemplateId(templateId);

  // Every template except Classic has its own listing layout.
  if (tpl !== 'classic') {
    return (
      <ThemeListing
        tpl={tpl}
        title={title || heading}
        kicker={kicker}
        meta={meta}
        posts={posts}
        page={page}
        totalPages={totalPages}
        baseUrl={baseUrl}
        urlStructure={urlStructure}
        sidebar={sidebar}
      />
    );
  }

  const header = (
    <div className="mb-8 border-b border-gray-200 pb-4">
      <h1 className="text-3xl font-bold text-gray-900">
        {heading}
      </h1>
      {meta ? <p className="text-gray-500 mt-1">{meta}</p> : null}
    </div>
  );

  return (
    <div className="bg-white min-h-screen pb-16">
      <div className="container mx-auto px-4 py-8">
        {header}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className={sidebar ? 'lg:col-span-8' : 'lg:col-span-12'}>
            {hasPosts ? (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {posts.map((post, i) => (
                    <ArticleGridCard key={post?._id || i} post={post} urlStructure={urlStructure} variant={tpl} priority={page === 1 && i < 2} />
                  ))}
                </div>
                {totalPages > 1 ? (
                  <Pagination currentPage={page} totalPages={totalPages} baseUrl={baseUrl} />
                ) : null}
              </>
            ) : (
              <div className="text-center py-20">
                <h2 className="text-xl text-gray-500">No posts found.</h2>
              </div>
            )}
          </div>
          {sidebar ? (
            <div className="lg:col-span-4">
              <StickyRail><Sidebar variant="post" /></StickyRail>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
