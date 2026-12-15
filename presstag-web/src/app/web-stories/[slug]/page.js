import React from 'react';
import { getPostById } from '../../../lib/api';
import { notFound, permanentRedirect } from 'next/navigation';
import WebStoryViewer from '../../../components/WebStoryViewer';
import { webStorySlidesOf } from '../../../lib/webStorySlides';
import { fetchWithTenant } from '../../../lib/fetchWithTenant';
import { buildOpenGraphImage, resolveSiteAssetUrl } from '../../../lib/seo';

export async function generateMetadata({ params }) {
  const resolvedParams = await params;
  const [post, config] = await Promise.all([
    getPostById(resolvedParams.slug),
    fetchWithTenant('/layout-config', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
  ]);
  
  if (!post) {
    return {
      title: 'Story Not Found',
    };
  }

  const siteTitle = config?.branding?.siteTitle || 'PressTag';
  const ogImage = resolveSiteAssetUrl(
    post?.seo?.ogImage ||
    post?.featuredImage?.url ||
    post?.featuredImage ||
    post?.banner_image ||
    post?.coverImage ||
    config?.seo?.defaultOgImage ||
    config?.branding?.fallbackImage ||
    config?.branding?.logo ||
    '/favicon.ico'
  );

  return {
    title: post.seo?.metaTitle || post.title,
    description: post.seo?.metaDescription || post.summary,
    alternates: {
      canonical: `/web-stories/${encodeURIComponent(String(resolvedParams.slug))}`,
    },
    openGraph: {
      title: post.seo?.metaTitle || post.title,
      description: post.seo?.metaDescription || post.summary,
      siteName: siteTitle,
      images: buildOpenGraphImage(ogImage),
      type: 'article',
    },
    twitter: {
      card: 'summary_large_image',
      title: post.seo?.metaTitle || post.title,
      description: post.seo?.metaDescription || post.summary,
      images: ogImage ? [ogImage] : undefined,
    }
  };
}

// A story whose URL was changed: find it by its old slug.
async function getStoryByPreviousSlug(slug) {
  try {
    const res = await fetchWithTenant(`/posts?status=published&limit=1&previousSlug=${encodeURIComponent(String(slug))}&lite=1`, { next: { revalidate: 300 } });
    if (!res.ok) return null;
    const data = await res.json();
    const list = Array.isArray(data) ? data : (data.posts || []);
    return list[0] || null;
  } catch {
    return null;
  }
}

export default async function WebStoryPage({ params }) {
  const resolvedParams = await params;
  const post = await getPostById(resolvedParams.slug);

  if (!post) {
    const moved = await getStoryByPreviousSlug(resolvedParams.slug);
    if (moved?.slug && moved.slug !== resolvedParams.slug) {
      permanentRedirect(`/web-stories/${encodeURIComponent(String(moved.slug))}`);
    }
    notFound();
  }

  const cleanType = String(post?.type || '').toLowerCase().trim();
  const isWebStory = cleanType === 'web story' || cleanType === 'web-story' || cleanType === 'story';

  if (!isWebStory) {
    notFound(); 
  }

  let storyImages = webStorySlidesOf(post);

  // A story with no slides saved at all still shows its cover picture, title and
  // summary rather than an empty page.
  if (storyImages.length === 0) {
    const cover = post.featuredImage?.url || post.featuredImage || post.banner_image || post.coverImage;
    if (!cover || typeof cover !== 'string') notFound();
    storyImages = [{ url: cover, caption: post.title || '', description: post.summary || post.excerpt || '' }];
  }

  return (
      <WebStoryViewer 
          images={storyImages} 
          postTitle={post.title}
          author={post.author?.name || post.authorName}
          date={post.publishedAt}
      />
  );
}
