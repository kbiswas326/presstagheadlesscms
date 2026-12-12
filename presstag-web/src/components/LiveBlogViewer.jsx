"use client";
import React, { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import Script from 'next/script';
import { FaShareAlt, FaLinkedin, FaMapPin, FaSync } from 'react-icons/fa';
import { inter } from '../lib/fonts';
import Sidebar from './Sidebar';
import AdSpot from './AdSpot';
import SocialShareButtons from './SocialShareButtons';
import ArticleGridCard from './ArticleGridCard';
import { fetchWithTenant } from '@/lib/fetchWithTenant';
import { fixPublivePath } from '@/lib/imageHelper';
import repairFigures from '@/lib/repairFigures';
import cleanPastedHtml from '@/lib/cleanPastedHtml';
import wrapTables from '@/lib/wrapTables';
import StickyRail from '../themes/StickyRail';


const LiveBlogViewer = ({ post, tagPrefix = 'tag', templateId = 'classic' }) => {
    const [livePost, setLivePost] = useState(post);
    const embedsRootRef = useRef(null);
    const [readMorePosts, setReadMorePosts] = useState([]);
    const tpl = String(templateId || 'classic').trim().toLowerCase();
    const isModern = tpl === 'modern';
    const isEditorial = tpl === 'editorial';

    useEffect(() => {
        setLivePost(post);
    }, [post]);

    const { 
        title, 
        summary,
        liveUpdates = [], 
        isLive = false, 
        updatedAt,
        publishedAt,
        authorName,
        author,
        authors,
        editor,
        categories = [],
        featuredImage,
        featuredImageCaption,
        content, // Main content before updates
        tags = []
    } = livePost || {};

    const resolvedTagPrefix = String(tagPrefix || 'tag').trim() === 'tags' ? 'tags' : 'tag';
    const readMoreCategorySlug = (() => {
        const first = Array.isArray(livePost?.categories) ? livePost.categories[0] : null;
        if (!first) return '';
        if (typeof first === 'string') return first;
        return String(first?.slug || first?.name || first?.title || '').trim();
    })();
    const readMoreExcludeKey = String(livePost?.slug || livePost?._id || '').trim();

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            try {
                const params = readMoreCategorySlug
                    ? `status=published&excludeType=custompage&category=${encodeURIComponent(readMoreCategorySlug)}&limit=12&lite=1`
                    : 'status=published&excludeType=custompage&limit=12&lite=1';
                const res = await fetchWithTenant(`/posts?${params}`, { cache: 'no-store' });
                if (!res.ok) return;
                const data = await res.json();
                const list = Array.isArray(data) ? data : (data.posts || []);
                const next = list
                    .filter((p) => p && String(p.slug || p._id || '') !== readMoreExcludeKey)
                    .slice(0, 6);
                if (cancelled) return;
                setReadMorePosts(next);
            } catch {}
        };
        load();
        return () => {
            cancelled = true;
        };
    }, [readMoreCategorySlug, readMoreExcludeKey]);

    const { hasTwitterEmbeds, hasInstagramEmbeds } = useMemo(() => {
        const combined = [
            typeof content === 'string' ? content : '',
            ...(Array.isArray(liveUpdates) ? liveUpdates.map((u) => (typeof u?.content === 'string' ? u.content : '')) : []),
        ].join(' ');

        const twitter = /twitter-tweet|platform\.twitter\.com|t\.co\//i.test(combined);
        const instagram = /instagram-media|www\.instagram\.com\/p\/|data-instgrm-permalink|instagram\.com\/p\//i.test(combined);
        return { hasTwitterEmbeds: twitter, hasInstagramEmbeds: instagram };
    }, [content, liveUpdates]);

    useEffect(() => {
        const root = embedsRootRef.current;
        if (!root) return;

        const processEmbeds = () => {
            try {
                if (window.twttr?.widgets?.load) window.twttr.widgets.load(root);
            } catch {}
            try {
                if (window.instgrm?.Embeds?.process) window.instgrm.Embeds.process();
            } catch {}
        };

        const t1 = setTimeout(processEmbeds, 0);
        const t2 = setTimeout(processEmbeds, 1000);
        return () => {
            clearTimeout(t1);
            clearTimeout(t2);
        };
    }, [updatedAt, liveUpdates?.length]);

    useEffect(() => {
        const slug = livePost?.slug;
        if (!slug) return;
        let cancelled = false;

        const tick = async () => {
            try {
                let res = null;
                try {
                    res = await fetch(`/_live/posts/slug/${encodeURIComponent(String(slug))}`, { cache: 'no-store' });
                } catch {}
                if (!res || !res.ok) {
                    res = await fetchWithTenant(`/posts/slug/${encodeURIComponent(String(slug))}`, { cache: 'no-store' });
                }
                if (!res.ok) return;
                const latest = await res.json();
                if (cancelled || !latest) return;
                setLivePost((prev) => {
                    if (!prev) return latest;

                    const prevTitle = String(prev?.title || '');
                    const nextTitle = String(latest?.title || '');
                    if (prevTitle && nextTitle && prevTitle !== nextTitle) {
                        if (typeof window !== 'undefined') window.location.reload();
                        return prev;
                    }

                    const prevKey = String(prev?.updatedAt || '');
                    const nextKey = String(latest?.updatedAt || '');
                    const prevUpdatesCount = Array.isArray(prev?.liveUpdates) ? prev.liveUpdates.length : 0;
                    const nextUpdatesCount = Array.isArray(latest?.liveUpdates) ? latest.liveUpdates.length : 0;
                    if (prevKey === nextKey && prevUpdatesCount === nextUpdatesCount) return prev;

                    return {
                        ...prev,
                        isLive: !!latest?.isLive,
                        publishedAt: latest?.publishedAt || prev?.publishedAt,
                        publishDate: latest?.publishDate || prev?.publishDate,
                        publishTime: latest?.publishTime || prev?.publishTime,
                        updatedAt: latest?.updatedAt || prev?.updatedAt,
                        liveUpdates: Array.isArray(latest?.liveUpdates) ? latest.liveUpdates : [],
                    };
                });
            } catch {}
        };

        tick();
        const intervalId = setInterval(tick, 20000);
        return () => {
            cancelled = true;
            clearInterval(intervalId);
        };
    }, [livePost?.isLive, livePost?.slug]);

    const resolveImageUrl = (img) => {
        if (!img) return null;
        const url = typeof img === 'string' ? img : img?.url;
        
        if (!url || typeof url !== 'string') return null;

        if (url.startsWith('http')) {
            // Fix port compatibility: replace localhost:5000 with localhost:5001
            return fixPublivePath(url.replace('localhost:5000', 'localhost:5001'));
        }
        
        // Base URL handling
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';
        const baseUrl = apiUrl.endsWith('/api') ? apiUrl.slice(0, -4) : apiUrl;
        
        let path = url.startsWith('/') ? url : `/${url}`;
        if (!path.startsWith('/uploads/')) {
            path = `/uploads${path}`;
        }
        
        return `${baseUrl}${path}`;
    };

    const heroImage = featuredImage ? resolveImageUrl(featuredImage) : null;

    const formatUpdateTimestamp = useMemo(() => {
        const formatInTimeZone = (date, timeZone) => {
            try {
                return new Intl.DateTimeFormat('en-GB', {
                    timeZone,
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: true,
                }).format(date);
            } catch {
                return date.toLocaleString('en-GB', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: true,
                });
            }
        };

        return (timestamp) => {
            const date = timestamp ? new Date(timestamp) : null;
            if (!date || Number.isNaN(date.getTime())) return '';
            const ist = `${formatInTimeZone(date, 'Asia/Kolkata')} IST`;
            const gmt = `${formatInTimeZone(date, 'UTC')} GMT`;
            return `${ist} • ${gmt}`;
        };
    }, []);

    // Sort updates: Pinned first, then Newest first
    const sortedUpdates = [...liveUpdates].sort((a, b) => {
        if (a.pinned && !b.pinned) return -1;
        if (!a.pinned && b.pinned) return 1;
        return new Date(b.timestamp) - new Date(a.timestamp);
    });

    const authorsList = Array.isArray(authors) && authors.length > 0
      ? authors
      : (author ? [author] : []);
    const primaryAuthor = authorsList[0] || author || null;
    const safeAuthors = authorsList.filter((a) => a && typeof a === 'object' && (a._id || a.id));
    const editorUser = editor && typeof editor === 'object' ? editor : null;
    const editorDisplayName = (editorUser?.name || (typeof post?.editorName === 'string' ? post.editorName : '')).trim();
    const editorId = editorUser?._id ? String(editorUser._id) : (typeof editor === 'string' ? editor : '');
    const showEditor = !!(editorDisplayName && primaryAuthor && String(editorId) !== String(primaryAuthor?._id || ''));
    const bylineNodes = safeAuthors.length > 0
      ? safeAuthors
        .map((a) => {
          if (!a) return null;
          const name = String(a?.name || '').trim();
          if (!name) return null;
          const slug = String(a?.slug || '').trim();
          if (slug) return <Link key={String(a?._id || a?.id || slug)} href={`/author/${slug}`} className="hover:text-[var(--primary-color)] transition-colors">{name}</Link>;
          return <span key={String(a?._id || a?.id || name)}>{name}</span>;
        })
        .filter(Boolean)
      : [<span key="desk">{authorName || 'SportzPoint Desk'}</span>];

    return (
        <div className={`min-h-screen ${isModern ? 'bg-white' : 'bg-gray-50'} ${isEditorial ? '' : inter.className}`}>
            <div className="w-full pb-16 flex flex-col lg:flex-row gap-5 items-start">
                    <main className={`${isModern ? 'bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden' : 'bg-white rounded-xl shadow-sm border border-gray-100'} w-full lg:w-[72%] ${isModern ? '' : 'p-4 lg:p-8'}`} ref={embedsRootRef}>
                        {hasTwitterEmbeds && (
                            <Script
                                src="https://platform.twitter.com/widgets.js"
                                strategy="lazyOnload"
                                async
                                charSet="utf-8"
                                onLoad={() => {
                                    try {
                                        const root = embedsRootRef.current;
                                        if (window.twttr?.widgets?.load) window.twttr.widgets.load(root || undefined);
                                    } catch {}
                                }}
                            />
                        )}
                        {hasInstagramEmbeds && (
                            <Script
                                src="https://www.instagram.com/embed.js"
                                strategy="lazyOnload"
                                async
                                onLoad={() => {
                                    try {
                                        if (window.instgrm?.Embeds?.process) window.instgrm.Embeds.process();
                                    } catch {}
                                }}
                            />
                        )}
                        {isModern ? (
                            <header className="w-full">
                                <div className="relative px-4 lg:px-8 pt-10 pb-12 md:pt-14 md:pb-14 bg-gray-950">
                                    {heroImage ? (
                                        <>
                                            <Image
                                                src={heroImage}
                                                alt={title || 'Live Blog'}
                                                fill
                                                sizes="(max-width: 1024px) 100vw, 66vw"
                                                className="object-cover object-center opacity-80"
                                                priority
                                            />
                                            <div className="absolute inset-0 bg-gradient-to-t from-gray-950 via-gray-950/70 to-gray-950/20" />
                                        </>
                                    ) : (
                                        <div className="absolute inset-0 bg-gradient-to-br from-gray-950 via-gray-900 to-gray-800" />
                                    )}

                                    <div className="relative max-w-3xl">
                                        <nav className="flex items-center text-xs text-white/70 mb-5 whitespace-nowrap overflow-hidden">
                                            <Link href="/" className="hover:underline flex-shrink-0 text-white/80">
                                                Home
                                            </Link>
                                            {categories?.[0] ? (
                                                <>
                                                    <span className="mx-2 text-white/30 flex-shrink-0">/</span>
                                                    <Link
                                                        href={`/category/${typeof categories[0] === 'string' ? categories[0] : (categories[0]?.slug || categories[0]?.name || categories[0]?.title || '')}`}
                                                        className="font-medium hover:underline flex-shrink-0 text-white/80"
                                                    >
                                                        {String(typeof categories[0] === 'string' ? categories[0] : (categories[0]?.name || categories[0]?.title || categories[0]?.slug || '')).trim()}
                                                    </Link>
                                                </>
                                            ) : null}
                                        </nav>

                                        <div className="flex flex-wrap gap-2 mb-5 items-center">
                                            {isLive ? (
                                                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-500/15 text-red-200 text-xs font-semibold uppercase tracking-wider">
                                                    <span className="relative flex h-2 w-2">
                                                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                                                        <span className="relative inline-flex rounded-full h-2 w-2 bg-red-400"></span>
                                                    </span>
                                                    Live Updates
                                                </div>
                                            ) : (
                                                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-white/80 text-xs font-semibold uppercase tracking-wider">
                                                    Updates
                                                </div>
                                            )}

                                            {categories && categories.length > 0
                                                ? categories.slice(0, 2).map((cat, index) => (
                                                    <Link
                                                        key={index}
                                                        href={`/category/${typeof cat === 'string' ? cat : (cat?.slug || cat?.name || cat?.title || '')}`}
                                                        className="px-3 py-1 rounded-full text-xs font-semibold text-white"
                                                        style={{ backgroundColor: 'color-mix(in srgb, var(--primary-color) 22%, rgba(255,255,255,0.12))' }}
                                                    >
                                                        {String(typeof cat === 'string' ? cat : (cat?.name || cat?.title || cat?.slug || '')).trim()}
                                                    </Link>
                                                ))
                                                : null}
                                        </div>

                                        <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight text-white leading-[1.05]">
                                            {title}
                                        </h1>

                                        {summary ? (
                                            <p className="mt-5 text-base md:text-lg text-white/70 leading-relaxed">
                                                {summary}
                                            </p>
                                        ) : null}
                                    </div>
                                </div>

                                <div className="-mt-6 relative z-10 px-4 lg:px-8">
                                    <div className="rounded-2xl border border-gray-100 bg-white shadow-sm px-4 py-4 md:px-5 md:py-5 flex items-center justify-between gap-4">
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className="w-11 h-11 bg-gray-200 rounded-full overflow-hidden shrink-0 ring-4 ring-white flex items-center justify-center">
                                                <svg className="w-6 h-6 text-gray-400" fill="currentColor" viewBox="0 0 24 24">
                                                    <path d="M24 20.993V24H0v-2.996A14.977 14.977 0 0112.004 15c4.904 0 9.26 2.354 11.996 5.993zM16.002 8.999a4 4 0 11-8 0 4 4 0 018 0z" />
                                                </svg>
                                            </div>
                                            <div className="min-w-0">
                                                <div className="font-semibold text-gray-900 text-sm truncate">
                                                    {bylineNodes.reduce((acc, node, idx) => {
                                                        if (idx === 0) return [node];
                                                        return acc.concat([<span key={`sep-${idx}`}>, </span>, node]);
                                                    }, [])}
                                                </div>
                                                <div className="text-xs text-gray-500 truncate" suppressHydrationWarning>
                                                    {publishedAt ? new Intl.DateTimeFormat('en-US', {
                                                        timeZone: 'Asia/Kolkata',
                                                        year: 'numeric',
                                                        month: 'long',
                                                        day: 'numeric',
                                                        hour: '2-digit',
                                                        minute: '2-digit',
                                                        hour12: true,
                                                    }).format(new Date(publishedAt)) : 'Just Now'}{showEditor ? ` • Edited by ${editorDisplayName}` : ''}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="shrink-0">
                                            <SocialShareButtons title={title} />
                                        </div>
                                    </div>
                                </div>
                            </header>
                        ) : (
                        <header className="w-full pt-4 pb-6">
                            <nav className="flex items-center text-xs text-gray-500 mb-4 whitespace-nowrap overflow-hidden">
                                <Link
                                    href="/"
                                    className="transition-colors hover:text-[var(--primary-color)] flex-shrink-0"
                                    style={{ '--primary-color': 'var(--primary-color)' }}
                                >
                                    Home
                                </Link>
                                {categories?.[0] ? (
                                    <>
                                        <span className="mx-2 text-gray-300 flex-shrink-0">/</span>
                                        <Link
                                            href={`/category/${typeof categories[0] === 'string' ? categories[0] : (categories[0]?.slug || categories[0]?.name || categories[0]?.title || '')}`}
                                            className="transition-colors font-medium hover:text-[var(--primary-color)] flex-shrink-0"
                                        >
                                            {String(typeof categories[0] === 'string' ? categories[0] : (categories[0]?.name || categories[0]?.title || categories[0]?.slug || ''))
                                                .replace(/Ãƒâ€”/g, "")
                                                .replace(/Ã—/g, "")
                                                .trim()}
                                        </Link>
                                    </>
                                ) : null}
                                <span className="mx-2 text-gray-300 flex-shrink-0">/</span>
                                <span className="text-gray-400 truncate min-w-0 flex-1">
                                    {title}
                                </span>
                            </nav>

                            <div className="flex flex-wrap gap-2 mb-4 items-center">
                                {isLive ? (
                                    <div className="flex items-center gap-2 mr-1">
                                        <span className="relative flex h-2 w-2">
                                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-600 opacity-75"></span>
                                            <span className="relative inline-flex rounded-full h-2 w-2 bg-red-600"></span>
                                        </span>
                                        <span className="text-red-600 font-bold uppercase tracking-wider text-xs">Live Blog</span>
                                    </div>
                                ) : null}

                                {categories && categories.length > 0 ? (
                                    categories.map((cat, index) => (
                                        <Link
                                            key={index}
                                            href={`/category/${typeof cat === 'string' ? cat : (cat?.slug || cat?.name || cat?.title || '')}`}
                                            className="px-3 py-1 bg-gray-50 text-xs font-bold uppercase tracking-wider rounded-sm hover:bg-gray-100 transition-colors cursor-pointer"
                                            style={{ color: 'var(--primary-color)' }}
                                        >
                                            {String(typeof cat === 'string' ? cat : (cat?.name || cat?.title || cat?.slug || ''))
                                                .replace(/Ãƒâ€”/g, "")
                                                .replace(/Ã—/g, "")
                                                .trim()}
                                        </Link>
                                    ))
                                ) : (
                                    <span className="px-3 py-1 bg-gray-50 text-xs font-bold uppercase tracking-wider rounded-sm" style={{ color: 'var(--primary-color)' }}>
                                        Live Blog
                                    </span>
                                )}
                            </div>

                            <h1 className={isEditorial ? "editorial-display text-gray-900 leading-tight mb-4" : "text-3xl md:text-5xl font-black text-gray-900 leading-tight mb-4"}>
                                {title}
                            </h1>

                            {summary && (
                                <p
                                    className={isEditorial ? "editorial-excerpt text-gray-600 mb-6 leading-relaxed border-l-4 pl-4" : "text-lg md:text-xl text-gray-600 mb-6 leading-relaxed border-l-4 pl-4"}
                                    style={{ borderLeftColor: 'var(--primary-color)' }}
                                >
                                    {summary}
                                </p>
                            )}

                            <div className="flex items-center justify-between border-b border-gray-100 pb-6 mb-6">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 bg-gray-200 rounded-full overflow-hidden">
                                         <svg className="w-full h-full text-gray-400" fill="currentColor" viewBox="0 0 24 24">
                                             <path d="M24 20.993V24H0v-2.996A14.977 14.977 0 0112.004 15c4.904 0 9.26 2.354 11.996 5.993zM16.002 8.999a4 4 0 11-8 0 4 4 0 018 0z" />
                                         </svg>
                                    </div>
                                    <div className="flex flex-col">
                                        <span className="font-bold text-gray-900 text-sm">
                                            {bylineNodes.reduce((acc, node, idx) => {
                                                if (idx === 0) return [node];
                                                return acc.concat([<span key={`sep-${idx}`}>, </span>, node]);
                                            }, [])}
                                        </span>
                                        <span className="text-xs text-gray-500" suppressHydrationWarning>
                                            {publishedAt ? new Intl.DateTimeFormat('en-US', {
                                                timeZone: 'Asia/Kolkata',
                                                year: 'numeric',
                                                month: 'long',
                                                day: 'numeric',
                                                hour: '2-digit',
                                                minute: '2-digit',
                                                hour12: true,
                                            }).format(new Date(publishedAt)) : 'Just Now'}{showEditor ? ` • Edited by ${editorDisplayName}` : ''}
                                        </span>
                                    </div>
                                </div>

                                <SocialShareButtons title={title} />
                            </div>
                        </header>
                        )}

                        {/* Featured Image - 16:9 988x556 with Caption Below */}
                        {!isModern && featuredImage && resolveImageUrl(featuredImage) && (
                            <figure className="w-full mb-8 rounded-xl overflow-hidden shadow-md bg-white border border-gray-100">
                                <div className="relative w-full" style={{ aspectRatio: '16/9' }}>
                                    <img
                                        src={resolveImageUrl(featuredImage)}
                                        alt={title}
                                        className="w-full h-full object-cover"
                                    />
                                </div>
                                {(featuredImageCaption || featuredImage?.caption) && (
                                     <figcaption className="p-3 text-center text-sm text-gray-800 border-t border-gray-100 bg-white">
                                         {featuredImageCaption || featuredImage?.caption}
                                     </figcaption>
                                )}
                            </figure>
                        )}

                        <div className={isModern ? "px-4 lg:px-8 pt-8" : "flex flex-col gap-12"}>
                             {/* Main Body */}
                             <div className="flex-1 min-w-0">
                                
                                {/* 1. Main Content (Before Updates) */}
                                {content && (
                                    <div 
                                        className={`prose prose-lg max-w-none ${isEditorial ? '' : inter.className} prose-headings:font-sans prose-headings:text-gray-900 prose-img:rounded-xl prose-a:text-[var(--primary-color)] mb-12`}
                                        style={{ '--tw-prose-links': 'var(--primary-color)' }}
                                        dangerouslySetInnerHTML={{ __html: wrapTables(repairFigures(cleanPastedHtml(content.replace(/http:\/\/localhost:5000/g, 'http://localhost:5001')))) }}
                                    />
                                )}

                                {/* 2. Live Updates Section */}
                                <div
                                    className={`pt-8 mt-8 ${isLive ? 'border-t-2' : 'border-t-4 border-gray-900'}`}
                                    style={isLive ? { borderTopColor: 'var(--primary-color)' } : undefined}
                                >
                                    <AdSpot position="article_top" />
                                    {/* Live Header */}
                                    <div className="flex items-center justify-between mb-8">
                                        <div className="flex items-center gap-3">
                                            {isLive ? (
                                                <div className="flex items-center gap-2">
                                                    <span className="relative flex h-3 w-3">
                                                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-600 opacity-75"></span>
                                                      <span className="relative inline-flex rounded-full h-3 w-3 bg-red-600"></span>
                                                    </span>
                                                    <h2 className="text-2xl font-black text-gray-900 uppercase tracking-tight">
                                                        Live Updates
                                                    </h2>
                                                </div>
                                            ) : (
                                                <h2 className="text-2xl font-black text-gray-900 uppercase tracking-tight">
                                                    Updates
                                                </h2>
                                            )}
                                        </div>
                                        
                                        {isLive && (
                                            <div className="flex items-center gap-2 text-xs font-bold text-red-600 bg-red-50 px-3 py-1 rounded-full animate-pulse">
                                                <FaSync className="animate-spin" />
                                                <span>LIVE</span>
                                            </div>
                                        )}
                                    </div>

                                    {/* Updates List */}
                                    {isModern ? (
                                        <div className="relative pl-8">
                                            <div className="absolute left-3 top-0 bottom-0 w-px bg-gray-200" />
                                            <div className="space-y-8">
                                                {sortedUpdates.map((update, idx) => {
                                                    const dateTimeString = formatUpdateTimestamp(update?.timestamp);
                                                    const dotColor = update?.pinned ? 'var(--primary-color)' : '#e5e7eb';

                                                    return (
                                                        <React.Fragment key={idx}>
                                                            {idx === 3 && <AdSpot position="article_middle" />}
                                                            <div className="relative">
                                                                <div className="absolute left-3 top-7 -translate-x-1/2 h-3 w-3 rounded-full" style={{ backgroundColor: dotColor }} />
                                                                <div className={`ml-4 bg-white border border-gray-100 shadow-sm p-6 rounded-2xl ${update.pinned ? 'ring-1 ring-[var(--primary-color)]/20' : ''}`}>
                                                                    <div className="flex items-start justify-between gap-4 mb-3">
                                                                        <div className="text-xs font-semibold text-gray-500 uppercase tracking-wider" suppressHydrationWarning>
                                                                            {dateTimeString}
                                                                        </div>
                                                                        {update.pinned ? (
                                                                            <div className="flex items-center gap-2 text-xs font-bold uppercase" style={{ color: 'var(--primary-color)' }}>
                                                                                <FaMapPin size={14} />
                                                                                Pinned
                                                                            </div>
                                                                        ) : null}
                                                                    </div>

                                                                    {update.title ? (
                                                                        <h3 className="text-xl font-bold text-gray-950 mb-3">
                                                                            {update.title}
                                                                        </h3>
                                                                    ) : null}

                                                                    <div
                                                                        className={`prose max-w-none text-gray-800 leading-relaxed ${isEditorial ? '' : inter.className} prose-headings:text-gray-950`}
                                                                        style={{ '--tw-prose-links': 'var(--primary-color)' }}
                                                                        dangerouslySetInnerHTML={{ __html: wrapTables(repairFigures(cleanPastedHtml(update.content?.replace(/http:\/\/localhost:5000/g, 'http://localhost:5001') || ''))) }}
                                                                    />
                                                                </div>
                                                            </div>
                                                        </React.Fragment>
                                                    );
                                                })}

                                                <AdSpot position="article_bottom" />

                                                {sortedUpdates.length === 0 && (
                                                    <div className="text-center text-gray-500 italic py-10 bg-gray-50 rounded-lg">
                                                        No updates yet. Stay tuned!
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="space-y-8">
                                            {sortedUpdates.map((update, idx) => {
                                                const dateTimeString = formatUpdateTimestamp(update?.timestamp);

                                                return (
                                                    <React.Fragment key={idx}>
                                                        {idx === 3 && <AdSpot position="article_middle" />}
                                                        <div
                                                            className={`relative bg-white p-6 transition-shadow ${update.pinned ? 'bg-gray-50/60' : ''} ${isEditorial ? 'rounded-xl border border-gray-100 shadow-sm hover:shadow-md' : 'rounded-lg shadow-sm border-l-4 hover:shadow-md'}`}
                                                            style={isEditorial ? undefined : { borderLeftColor: 'var(--primary-color)' }}
                                                        >
                                                            {update.pinned && (
                                                                <div className="absolute top-4 right-4" style={{ color: 'var(--primary-color)' }}>
                                                                    <FaMapPin size={18} />
                                                                </div>
                                                            )}

                                                            <div className="text-sm text-gray-500 italic mb-3 flex items-center gap-2" suppressHydrationWarning>
                                                                {dateTimeString}
                                                                {update.pinned && (
                                                                    <span className="text-xs font-bold uppercase bg-gray-100 px-2 py-0.5 rounded" style={{ color: 'var(--primary-color)' }}>
                                                                        Pinned
                                                                    </span>
                                                                )}
                                                            </div>

                                                            {update.title && (
                                                                <h3 className="text-xl font-bold text-gray-900 mb-3">
                                                                    {update.title}
                                                                </h3>
                                                            )}

                                                            <div
                                                                className={`prose max-w-none text-gray-700 leading-relaxed ${isEditorial ? '' : inter.className} prose-headings:text-gray-900`}
                                                                style={{ '--tw-prose-links': 'var(--primary-color)' }}
                                                                dangerouslySetInnerHTML={{ __html: wrapTables(repairFigures(cleanPastedHtml(update.content?.replace(/http:\/\/localhost:5000/g, 'http://localhost:5001') || ''))) }}
                                                            />
                                                        </div>
                                                    </React.Fragment>
                                                );
                                            })}

                                            <AdSpot position="article_bottom" />

                                            {sortedUpdates.length === 0 && (
                                                <div className="text-center text-gray-500 italic py-10 bg-gray-50 rounded-lg">
                                                    No updates yet. Stay tuned!
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>

                                {/* Tags (Bottom) */}
                                {tags && tags.length > 0 && (
                                    <div className="mt-12 pt-8 border-t border-gray-100">
                                        <h3 className="text-sm font-bold text-gray-400 uppercase mb-4">Tags :</h3>
                                        <div className="flex flex-wrap gap-2">
                                            {tags.map((tag, idx) => {
                                                const value = typeof tag === 'string'
                                                    ? String(tag || '').trim()
                                                    : String(tag?.slug || tag?.name || tag?.title || '').trim();
                                                const label = typeof tag === 'string'
                                                    ? String(tag || '').trim()
                                                    : String(tag?.name || tag?.title || tag?.slug || 'Tag').trim();
                                                if (!value) return null;
                                                const href = `/${resolvedTagPrefix}/${encodeURIComponent(value)}`;
                                                return (
                                                    <Link
                                                        key={`${value}-${idx}`}
                                                        href={href}
                                                        className="px-3 py-1 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-full text-sm transition"
                                                    >
                                                        #{label}
                                                    </Link>
                                                );
                                            }).filter(Boolean)}
                                        </div>
                                    </div>
                                )}

                                {readMorePosts.length > 0 ? (
                                    <section className="mt-10 pt-8 border-t border-gray-100">
                                        <h2 className="text-2xl font-bold text-gray-900 mb-6 border-l-4 pl-3" style={{ borderColor: 'var(--primary-color)' }}>
                                            Read More
                                        </h2>
                                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                            {readMorePosts.map((p, i) => (
                                                <ArticleGridCard key={String(p?.slug || p?._id || i)} post={p} variant={isModern || isEditorial ? tpl : undefined} />
                                            ))}
                                        </div>
                                    </section>
                                ) : null}
                             </div>
                        </div>
                    </main>

                    {/* Sidebar */}
                    <aside className="w-full lg:w-[28%] lg:self-stretch">
                      <StickyRail className="space-y-8">
                        <Sidebar
                            currentPostId={String(livePost?.slug || livePost?._id || '') || undefined}
                            categorySlug={(() => {
                                const first = Array.isArray(livePost?.categories) ? livePost.categories[0] : null;
                                if (!first) return undefined;
                                if (typeof first === 'string') return first;
                                return first?.slug || first?.name || first?.title || undefined;
                            })()}
                            authorId={(() => {
                                const candidate = primaryAuthor || author || null;
                                if (!candidate) return undefined;
                                if (typeof candidate === 'string') return candidate;
                                return candidate?._id || candidate?.id || undefined;
                            })()}
                            excludePostKeys={[String(livePost?.slug || livePost?._id || '')].filter(Boolean)}
                        />
                      </StickyRail>
                    </aside>
                </div>
        </div>
    );
};

export default LiveBlogViewer;
