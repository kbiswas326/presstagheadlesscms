import React from 'react';
import TemplateListing from '../../../components/TemplateListing';
import { resolveTemplateId } from '../../../lib/templates';
import { headers } from 'next/headers';
import { fetchWithTenant } from '../../../lib/fetchWithTenant';
import { buildOpenGraphImage, fillTemplate, resolveSiteAssetUrl } from '../../../lib/seo';
import { notFound, permanentRedirect, redirect } from 'next/navigation';

async function getLayoutConfig() {
  try {
    const res = await fetchWithTenant('/layout-config', { next: { revalidate: 300 } });
    if (res.ok) return res.json();
  } catch {}
  return null;
}

async function getTag(slug) {
  const res = await fetchWithTenant(`/tags/by-slug/${encodeURIComponent(String(slug || ''))}`, { next: { revalidate: 300 } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Failed to fetch tag (${res.status})`);
  return res.json();
}

async function getTagPosts(tagKey, page = 1) {
  if (!tagKey) return { articles: [], totalPages: 0 };
  const limit = 20;
  try {
    const res = await fetchWithTenant(
        `/posts?status=published&excludeType=custompage&tag=${encodeURIComponent(tagKey)}&page=${page}&limit=${limit}&lite=1`,
      { next: { revalidate: 60 } }
    );
    if (!res.ok) {
      throw new Error('Failed to fetch posts');
    }
    const data = await res.json();

    let articles = [];
    let totalPages = 1;

    if (Array.isArray(data)) {
      const totalCount = data.length;
      totalPages = Math.ceil(totalCount / limit);
      const startIndex = (page - 1) * limit;
      articles = data.slice(startIndex, startIndex + limit);
    } else if (data.posts && Array.isArray(data.posts)) {
      articles = data.posts;
      totalPages = data.pagination?.totalPages || Math.ceil((data.pagination?.total || articles.length) / limit);
    }

    return { articles, totalPages };
  } catch (error) {
    console.error("Error fetching tag posts:", error);
    return { articles: [], totalPages: 0 };
  }
}

export async function generateMetadata({ params, searchParams }) {
  const resolvedParams = await params;
  const sp = await searchParams;
  const pageNum = Number(sp?.page) || 1;
  const slug = resolvedParams?.slug;
  const decodedSlug = (() => {
    const s = String(slug || '').replace(/\+/g, ' ');
    try {
      return decodeURIComponent(s);
    } catch {
      return s;
    }
  })();
  const [config, tag] = await Promise.all([
    getLayoutConfig(),
    decodedSlug ? getTag(decodedSlug) : null,
  ]);

    let thin = false;
  if (tag && tag._id) {
    try {
      const r = await fetchWithTenant(
        `/posts?status=published&excludeType=custompage&tag=${encodeURIComponent(String(tag._id))}&limit=5&lite=1`,
        { next: { revalidate: 600 } }
      );
      if (r.ok) {
        const d = await r.json();
        const list = Array.isArray(d) ? d : (d.posts || []);
        const total = d.pagination && d.pagination.total != null ? d.pagination.total : list.length;
        thin = total < 5;
      }
    } catch {}
  }

  const siteTitle = config?.branding?.siteTitle || 'PressTag';
  const preferredPrefix = String(config?.seo?.tagPrefix || 'tag').trim() === 'tags' ? 'tags' : 'tag';
  const tagName = tag?.name || (decodedSlug ? decodedSlug.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') : 'Tag');

  const title = tag?.metaTitle
    || fillTemplate(config?.seo?.tagMetaTitleTemplate || 'Tag: {tag} | {site}', { tag: tagName, site: siteTitle });

  const description = tag?.metaDescription
    || fillTemplate(config?.seo?.tagMetaDescriptionTemplate || 'Read posts tagged {tag} on {site}', { tag: tagName, site: siteTitle });

  const ogImage = resolveSiteAssetUrl(tag?.image || config?.seo?.defaultOgImage || config?.branding?.fallbackImage || config?.branding?.logo || '/favicon.ico');

  return {
    title,
    description,
    robots: (pageNum > 1 || thin) ? { index: false, follow: true } : undefined,
    alternates: slug ? { canonical: `/${preferredPrefix}/${slug}` } : undefined,
    openGraph: {
      title,
      description,
      siteName: siteTitle,
      images: buildOpenGraphImage(ogImage),
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: ogImage ? [ogImage] : undefined,
    }
  };
}

export default async function TagPage({ params, searchParams }) {
  const resolvedParams = await params;
  const { slug } = resolvedParams;
  const decodedSlug = (() => {
    const s = String(slug || '').replace(/\+/g, ' ');
    try {
      return decodeURIComponent(s);
    } catch {
      return s;
    }
  })();

  const resolvedSearchParams = await searchParams;
  const page = Number(resolvedSearchParams?.page) || 1;

  if (!decodedSlug) {
    notFound();
  }

  const [config, tag] = await Promise.all([
    getLayoutConfig(),
    getTag(decodedSlug),
  ]);
  if (!tag || !tag._id) notFound();

  const preferredPrefix = String(config?.seo?.tagPrefix || 'tag').trim() === 'tags' ? 'tags' : 'tag';
  if (preferredPrefix !== 'tags') {
    const qs = page && page > 1 ? `?page=${page}` : '';
    permanentRedirect(`/${preferredPrefix}/${encodeURIComponent(decodedSlug)}${qs}`);
  }

  const tagKey = tag._id ? String(tag._id) : decodedSlug;
  const urlStructure = config?.seo?.postUrlStructure || '/{category}/{slug}';
  const { articles: posts, totalPages } = await getTagPosts(tagKey, page);
  // Past the last page (old links, crawlers): go to the last page instead of a 404
  if (page > 1 && totalPages >= 1 && page > totalPages) {
    const base = `/tags/${encodeURIComponent(decodedSlug)}`;
    redirect(totalPages > 1 ? `${base}?page=${totalPages}` : base);
  }

  const title = decodedSlug.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');

  // Same page as /tag/..., in the chosen template.
  const h = await headers();
  const templateId = resolveTemplateId(h.get('x-template-id') || config?.branding?.templateId);
  const primaryColor = config?.branding?.primaryColor || '#006356';
  return (
    <TemplateListing
      templateId={templateId}
      kicker="Tag"
      title={title}
      heading={<>Tag:{' '}<span style={{ color: primaryColor }}>{title}</span></>}
      meta={posts.length ? `${posts.length} articles • Page ${page}` : `Page ${page}`}
      posts={posts}
      page={page}
      totalPages={totalPages}
      baseUrl={`/${preferredPrefix}/${encodeURIComponent(decodedSlug)}`}
      primaryColor={primaryColor}
      urlStructure={urlStructure}
      sidebar={true}
    />
  );
}
