
import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import ArticleGridCard from '@/components/ArticleGridCard';
import HorizontalCard from '@/components/HorizontalCard';
import Pagination from '@/components/Pagination';
import { fetchWithTenant } from '@/lib/fetchWithTenant';
import { getImageUrl } from '@/lib/imageHelper';
import { buildOpenGraphImage, fillTemplate, resolveSiteAssetUrl } from '@/lib/seo';
import { resolveTemplateId } from '@/lib/templates';
import { headers } from 'next/headers';
import FollowNewsletter from '@/themes/FollowNewsletter';
import { notFound } from 'next/navigation';
import { jsonLdString, organizationId, siteOriginOf } from '@/lib/organization';

// What the author does here, from their admin role.
const ROLE_LABELS = { admin: 'Editor', editor: 'Editor', author: 'Writer', writer: 'Writer', contributor: 'Contributor' };
const roleLabelOf = (author) => ROLE_LABELS[String(author?.role || '').toLowerCase().trim()] || 'Writer';

export const revalidate = 60;

async function getAuthor(slug) {
    try {
        const res = await fetchWithTenant(`/users/public/${slug}`, { next: { revalidate: 300 } });
        if (!res.ok) return null;
        return await res.json();
    } catch (error) {
        console.error('Error fetching author:', error);
        return null;
    }
}

async function getLayoutConfig() {
    try {
        const res = await fetchWithTenant('/layout-config', { next: { revalidate: 300 } });
        if (!res.ok) return null;
        return await res.json();
    } catch {
        return null;
    }
}

async function getAuthorPosts(authorId, page = 1) {
    try {
        const res = await fetchWithTenant(
            `/posts?status=published&excludeType=custompage&author=${authorId}&limit=20&page=${page}&lite=1`,
            { next: { revalidate: 60 } }
        );
        if (!res.ok) throw new Error('Failed to fetch posts');
        const data = await res.json();
        
        let articles = [];
        let totalPages = 1;
        let totalCount = 0;

        if (Array.isArray(data)) {
            articles = data;
            // Client-side pagination logic if API returns all
             totalCount = articles.length;
             totalPages = Math.ceil(totalCount / 20);
             const startIndex = (page - 1) * 20;
             articles = articles.slice(startIndex, startIndex + 20);
        } else if (data.posts && Array.isArray(data.posts)) {
            articles = data.posts;
             if (data.pagination) {
                totalPages = data.pagination.totalPages;
            } else if (data.Count) {
                 totalCount = data.Count;
                 totalPages = Math.ceil(totalCount / 20);
            }
        }
        
        return { articles, totalPages };
    } catch (error) {
        console.error('Error fetching author posts:', error);
        return { articles: [], totalPages: 0 };
    }
}

export async function generateMetadata({ params }) {
    const resolvedParams = await params;
    const slug = resolvedParams?.slug;
    const [config, author] = await Promise.all([
        getLayoutConfig(),
        slug ? getAuthor(slug) : null,
    ]);

    const siteTitle = config?.branding?.siteTitle || 'PressTag';
    const authorName = author?.name || (slug || 'Author');

    const title = author?.seoTitle
        || fillTemplate(
            config?.seo?.authorMetaTitleTemplate || '{author} | {site}',
            { author: authorName, site: siteTitle }
        );
    const description = author?.seoDescription
        || fillTemplate(
            config?.seo?.authorMetaDescriptionTemplate || 'Read articles by {author} on {site}',
            { author: authorName, site: siteTitle }
        );

    const ogImage = resolveSiteAssetUrl(author?.image || config?.seo?.defaultOgImage || config?.branding?.fallbackImage || config?.branding?.logo || '/favicon.ico');

    return {
        // Absolute: the title template already ends with the site name, and the
        // root layout's "%s | site" would add it a second time.
        title: { absolute: title },
        description,
        alternates: slug
            ? { canonical: `/author/${encodeURIComponent(String(slug))}` }
            : undefined,
        openGraph: {
            title,
            description,
            siteName: siteTitle,
            images: buildOpenGraphImage(ogImage),
            type: 'profile',
        },
        twitter: {
            card: 'summary_large_image',
            title,
            description,
            images: ogImage ? [ogImage] : undefined,
        }
    };
}

// The stored image is a media object ({ url, ... }) when picked from the
// media library, a plain address, or missing / the text "None".
function authorImageSrcOf(author) {
    const image = author?.image;
    if (image && typeof image === 'object') return getImageUrl(image);
    const raw = String(image || '').trim();
    if (!raw || raw.toLowerCase() === 'none' || raw === 'null') return null;
    return getImageUrl(raw);
}

export default async function AuthorPage({ params, searchParams }) {
    const resolvedParams = await params;
    const resolvedSearchParams = await searchParams;
    const page = Number(resolvedSearchParams.page) || 1;
    const authorSlug = resolvedParams.slug; // Renamed from id to slug

    const author = await getAuthor(authorSlug);
    const config = await getLayoutConfig();
    const h = await headers();
    const templateOverride = h.get('x-template-id');
    const templateId = resolveTemplateId(templateOverride || config?.branding?.templateId);
    const primaryColor = config?.branding?.primaryColor || '#006356';
    const urlStructure = config?.seo?.postUrlStructure || '/{category}/{slug}';

    // A real 404, so search engines don't index empty author pages.
    if (!author) notFound();

    const siteTitle = config?.branding?.siteTitle || 'PressTag';
    const roleLabel = roleLabelOf(author);
    const origin = siteOriginOf(config, (() => {
        const host = String(h.get('x-forwarded-host') || h.get('host') || '').trim();
        return host ? `https://${host}` : '';
    })());
    const profileUrl = origin ? `${origin}/author/${encodeURIComponent(String(author.slug || authorSlug))}` : '';
    const profileImage = authorImageSrcOf(author);
    const profileJsonLd = origin ? jsonLdString({
        '@context': 'https://schema.org',
        '@type': 'ProfilePage',
        url: profileUrl,
        mainEntity: {
            '@type': 'Person',
            '@id': `${profileUrl}#person`,
            name: author.name,
            url: profileUrl,
            jobTitle: roleLabel,
            ...(author.bio ? { description: String(author.bio).slice(0, 500) } : {}),
            ...(profileImage && /^https?:\/\//i.test(profileImage) ? { image: profileImage } : {}),
            worksFor: { '@type': 'NewsMediaOrganization', '@id': organizationId(origin), name: siteTitle, url: `${origin}/` },
        },
    }) : null;

    // Now fetch posts using the Author ID we got from the author object
    const { articles, totalPages } = await getAuthorPosts(author._id, page);

    // Image logic
    const authorImageSrc = authorImageSrcOf(author);

    const isBold = false;
    const isNews = templateId === 'news';
    const isModern = templateId === 'modern';
    const isMagazine = templateId === 'magazine';

    return (
        <div className={`${isBold ? 'bg-slate-950 text-white' : 'bg-white'} min-h-screen pb-16`}>
            {profileJsonLd ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: profileJsonLd }} /> : null}
            <div className={`${isBold ? 'bg-slate-950' : 'bg-gray-50'} border-b ${isBold ? 'border-white/10' : 'border-gray-200'}`}>
                <div className="container mx-auto px-4 py-12 flex flex-col items-center text-center">
                    <div className="w-32 h-32 rounded-full overflow-hidden relative mb-6 border-4 border-white shadow-md bg-gray-200">
                         {authorImageSrc ? (
                            <Image 
                                src={authorImageSrc} 
                                alt={author.name} 
                                fill 
                                className="object-cover"
                            />
                        ) : (
                             <div className="w-full h-full flex items-center justify-center text-gray-400">
                                <svg className="w-20 h-20" fill="currentColor" viewBox="0 0 24 24">
                                    <path d="M24 20.993V24H0v-2.996A14.977 14.977 0 0112.004 15c4.904 0 9.26 2.354 11.996 5.993zM16.002 8.999a4 4 0 11-8 0 4 4 0 018 0z" />
                                </svg>
                             </div>
                        )}
                    </div>
                    <h1 className={`text-3xl font-bold mb-2 ${isBold ? 'text-white' : 'text-gray-900'}`}>{author.name}</h1>
                    <p className={`mb-4 text-sm font-medium uppercase tracking-wider ${isBold ? 'text-white/60' : 'text-gray-500'}`}>{roleLabel}, {siteTitle}</p>
                    {author.bio && (
                        <p className={`${isBold ? 'text-white/70' : 'text-gray-600'} max-w-2xl mx-auto mb-6 text-lg leading-relaxed`}>
                            {author.bio}
                        </p>
                    )}
                     {author.email && (
                        <a href={`mailto:${author.email}`} className="font-medium flex items-center gap-2 hover:opacity-90" style={{ color: primaryColor }}>
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                            </svg>
                            {author.email}
                        </a>
                    )}
                </div>
            </div>

            <div className="container mx-auto px-4 py-12">
                 <div className={`flex items-center justify-between mb-8 pb-4 border-b ${isBold ? 'border-white/10' : 'border-gray-100'}`}>
                    <h2 className={`text-2xl font-bold flex items-center gap-3 ${isBold ? 'text-white' : 'text-gray-900'}`}>
                        <span className="w-2 h-8 rounded-full" style={{ backgroundColor: primaryColor }}></span>
                        Stories by {author.name}
                    </h2>
                    <span className={`${isBold ? 'text-white/70' : 'text-gray-500'} text-sm font-medium`}>
                        Page {page} of {totalPages}
                    </span>
                </div>

                {articles.length > 0 ? (
                    isNews ? (
                        <div className="flex flex-col gap-5">
                            {articles.map((post, i) => (
                                <div key={post?._id || i} className={`${isBold ? 'border-white/10' : 'border-gray-100'} border-b pb-5 last:border-b-0 last:pb-0`}>
                                    <HorizontalCard post={post} urlStructure={urlStructure} priority={page === 1 && i === 0} />
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className={`grid grid-cols-1 md:grid-cols-2 ${isModern ? 'lg:grid-cols-3' : (isMagazine ? 'lg:grid-cols-3' : 'lg:grid-cols-3')} gap-6`}>
                            {articles.map((post, i) => (
                                <ArticleGridCard key={post?._id || i} post={post} urlStructure={urlStructure} priority={page === 1 && i < 2} />
                            ))}
                        </div>
                    )
                ) : (
                    <div className={`text-center py-20 ${isBold ? 'text-white/70' : 'text-gray-500'}`}>
                        No stories found for this author.
                    </div>
                )}

                {/* Pagination */}
                {totalPages > 1 && (
                    <div className="mt-12">
                        <Pagination 
                            currentPage={page} 
                            totalPages={totalPages} 
                            baseUrl={`/author/${authorSlug}`} 
                        />
                    </div>
                )}

                <FollowNewsletter tpl={templateId} className="mt-12" />
            </div>
        </div>
    );
}
