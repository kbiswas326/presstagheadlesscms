/// app/posts/published/page.js | Published Posts Management Page — server-side pagination
"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { MoreVertical, TrendingUp, Eye, Loader, BarChart3, FileText, Film, Image as ImageIcon, Smartphone, CircleDot, Pencil, Link2, Send, Undo2, Trash2 } from "lucide-react";
import { useRouter } from 'next/navigation';
import { getEditPath } from '@/utils/getEditPath';
import { buildPostUrl } from '@/utils/buildPostUrl';
import { useTheme } from "../../context/ThemeContext";
import { useUser } from "../../context/UserContext";
import { getCategories, getLayoutConfig, getTenantId, getUsers, posts as postsAPI } from "../../../lib/api";
import { canDeletePost, canEditPost, canPublishPost, normalizeRole } from "../../../utils/permissions";
import DistributeModal from "../../../components/DistributeModal";
import { PhonePostList, copyWithToast, phoneDate } from "../../../components/phone/PhoneUI";
import SponsoredBadge from '../../../components/SponsoredBadge';

const LIMIT = 20;

export default function PublishedPosts() {
  const router = useRouter();
  const { isDark } = useTheme();
  const { user } = useUser();
  const role = normalizeRole(user?.role);

  const BASE = '/api/backend';

  function handleEdit(post) {
    if (!canEditPost(role, post, user?._id)) {
      setError('You can only edit your own posts');
      setOpenMenuIndex(null);
      return;
    }
    const path = getEditPath(post);
    if (path) router.push(path);
  }

  const [posts, setPosts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  // ✅ Total comes from /api/posts/stats — not from posts.length
  const [totalPublished, setTotalPublished] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [currentPage, setCurrentPage] = useState(1);
  const [publishedTypeTotals, setPublishedTypeTotals] = useState({
    article: 0,
    video: 0,
    gallery: 0,
    webStory: 0,
    liveBlog: 0,
  });

  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState("All");
  const [filterCategory, setFilterCategory] = useState("All");
  const [filterAuthor, setFilterAuthor] = useState("All");
  const [availableCategories, setAvailableCategories] = useState([]);
  const [availableAuthors, setAvailableAuthors] = useState([]);

  const [openMenuIndex, setOpenMenuIndex] = useState(null);
  const [confirmDeleteIndex, setConfirmDeleteIndex] = useState(null);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });
  const [distributePost, setDistributePost] = useState(null);

  const [publicOrigin, setPublicOrigin] = useState('');
  const [urlStructure, setUrlStructure] = useState('/{category}/{slug}');

  useEffect(() => {
    const normalizeOrigin = (raw) => String(raw || '').trim().replace(/\/+$/, '');
    const inferFromHost = () => {
      if (typeof window === 'undefined') return '';
      const host = window.location.hostname.toLowerCase();
      if (host.includes('localhost') || host.includes('127.0.0.1')) return 'http://localhost:3001';
      if (host.includes('-admin-')) return `https://${host.replace('-admin-', '-frontend-')}`;
      if (host.includes('sportzpoint-admin')) return `https://${host.replace('sportzpoint-admin', 'sportzpoint-frontend')}`;
      if (host.startsWith('admin.')) return `https://${host.slice(6)}`;
      if (host.startsWith('cms.')) return `https://${host.slice(4)}`;
      return '';
    };

    Promise.allSettled([getLayoutConfig(), getCategories({ withCounts: false }), getUsers()]).then((results) => {
      const [layoutRes, categoriesRes, usersRes] = results;
      const cfg = layoutRes.status === 'fulfilled' ? layoutRes.value : null;

      setUrlStructure(cfg?.seo?.postUrlStructure || '/{category}/{slug}');

      const fromConfig = normalizeOrigin(
        cfg?.seo?.publicOrigin ||
        cfg?.seo?.publicOriginUrl ||
        cfg?.seo?.siteUrl ||
        cfg?.seo?.frontendUrl ||
        cfg?.branding?.siteUrl
      );
      const fromEnv = normalizeOrigin(process.env.NEXT_PUBLIC_PUBLIC_ORIGIN);
      const rawOrigin = fromConfig || fromEnv || inferFromHost();
      const origin = rawOrigin.includes('-admin-')
        ? rawOrigin.replace('-admin-', '-frontend-')
        : (rawOrigin.includes('sportzpoint-admin') ? rawOrigin.replace('sportzpoint-admin', 'sportzpoint-frontend') : rawOrigin);
      setPublicOrigin(origin);

      const categoriesJson = categoriesRes.status === 'fulfilled' ? categoriesRes.value : null;
      if (categoriesJson) setAvailableCategories(categoriesJson.categories || categoriesJson || []);

      const users = usersRes.status === 'fulfilled' ? usersRes.value : null;
      const rows = Array.isArray(users) ? users : (users?.users || []);
      const normalized = rows
        .map((u) => ({ _id: u?._id || u?.id, name: u?.name, email: u?.email || '' }))
        .filter((u) => u._id && u.name);
      const byId = new Map(normalized.map((u) => [String(u._id), u]));
      setAvailableAuthors(Array.from(byId.values()).sort((a, b) => String(a.name).localeCompare(String(b.name))));
    });
  }, []);

  const getCategoryNames = (categoriesArray) => {
    if (!Array.isArray(categoriesArray)) return 'Uncategorized';
    return categoriesArray
      .map(cat => {
        if (typeof cat === 'object' && cat) return cat.name || cat.title || cat.slug || '';
        return String(cat || '');
      })
      .filter(Boolean)
      .join(', ') || 'Uncategorized';
  };

  const getCategoryLabel = (post) => {
    const fromCategories = getCategoryNames(post?.categories);
    if (fromCategories !== 'Uncategorized') return fromCategories;
    const primaryIds = Array.isArray(post?.primary_category) ? post.primary_category : (post?.primary_category ? [post.primary_category] : []);
    if (primaryIds.length === 0) return 'Uncategorized';
    const map = new Map((availableCategories || []).map((c) => [String(c._id), c.name || c.slug || String(c._id)]));
    const labels = primaryIds.map((id) => map.get(String(id)) || String(id)).filter(Boolean);
    return labels.join(', ') || 'Uncategorized';
  };

  const fetchTypeTotals = useCallback(async () => {
    const getTotalForType = async (typeVariants) => {
      const results = await Promise.all(
        typeVariants.map(async (type) => {
          const res = await postsAPI.getByStatus('published', { page: 1, limit: 1, type });
          if (res?.error) return 0;
          return res?.pagination?.total ?? 0;
        })
      );
      return Math.max(0, ...results);
    };

    try {
      const [article, video, gallery, webStory, liveBlog] = await Promise.all([
        getTotalForType(['article']),
        getTotalForType(['video']),
        getTotalForType(['photo-gallery', 'photo gallery']),
        getTotalForType(['web-story', 'web story']),
        getTotalForType(['live-blog', 'live blog']),
      ]);

      setPublishedTypeTotals({ article, video, gallery, webStory, liveBlog });
    } catch {
      setPublishedTypeTotals({ article: 0, video: 0, gallery: 0, webStory: 0, liveBlog: 0 });
    }
  }, []);

  const fetchOverallTotal = useCallback(async () => {
    try {
      const res = await postsAPI.getByStatus('published', { page: 1, limit: 1 });
      if (res?.error) return;
      setTotalPublished(res?.pagination?.total ?? 0);
    } catch {}
  }, []);

  useEffect(() => {
    fetchTypeTotals();
    fetchOverallTotal();
  }, [fetchTypeTotals, fetchOverallTotal]);

  // ✅ Fetch one page at a time from backend
  const fetchPage = useCallback(async (page) => {
    try {
      setIsLoading(true);
      setError(null);

      const res = await postsAPI.getByStatus('published', {
        page,
        limit: LIMIT,
        search,
        type: filterType,
        category: filterCategory,
        author: filterAuthor,
        lite: true,
      });

      if (res?.error) throw new Error(res.error);

      const fetchedPosts = res?.posts || (Array.isArray(res) ? res : []);
      setPosts(fetchedPosts);

      const pages = res?.pagination?.totalPages ?? 1;
      setTotalPages(pages);
    } catch (err) {
      console.error('❌ Fetch error:', err);
      setError('Failed to fetch posts: ' + err.message);
      setPosts([]);
    } finally {
      setIsLoading(false);
    }
  }, [filterType, filterCategory, filterAuthor, search]);

  useEffect(() => {
    fetchPage(currentPage);
  }, [currentPage, fetchPage]);

  // Reset to page 1 when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [filterType, filterCategory, filterAuthor]);

  // Client-side search and author filter on current page only
  const filtered = posts.filter(p => {
    const title = p.title || '';
    const authorId = (p.author && typeof p.author === 'object') ? (p.author._id || p.author.id) : p.author;
    const authorMatch = filterAuthor === 'All' || String(authorId || '') === String(filterAuthor);
    const searchMatch = title.toLowerCase().includes(search.toLowerCase());
    return searchMatch && authorMatch;
  });

  const categoryOptions = useMemo(() => {
    const slugify = (value) =>
      String(value || '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');

    const map = new Map();

    for (const c of (availableCategories || [])) {
      const slug = c?.slug || slugify(c?.name);
      if (!slug) continue;
      map.set(slug, { _id: c?._id || slug, slug, name: c?.name || slug });
    }

    for (const p of (posts || [])) {
      const cats = Array.isArray(p?.categories) ? p.categories : [];
      for (const cat of cats) {
        if (!cat) continue;
        if (typeof cat === 'string') {
          const slug = slugify(cat);
          if (!slug) continue;
          if (!map.has(slug)) map.set(slug, { _id: slug, slug, name: cat });
          continue;
        }
        const name = cat?.name || cat?.title || cat?.slug;
        const slug = cat?.slug || slugify(name);
        if (!slug) continue;
        if (!map.has(slug)) map.set(slug, { _id: cat?._id || slug, slug, name: name || slug });
      }
    }

    return Array.from(map.values()).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  }, [availableCategories, posts]);

  const handleMenuClick = (e, key) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const menuHeight = 260;
    const spaceBelow = window.innerHeight - rect.bottom;
    const topPosition = spaceBelow < menuHeight ? rect.top - menuHeight - 8 : rect.bottom + 8;
    setMenuPosition({ top: Math.max(8, topPosition), left: rect.left - 200 });
    setOpenMenuIndex(openMenuIndex === key ? null : key);
    setConfirmDeleteIndex(null);
  };

  useEffect(() => {
    function handleClickOutside(e) {
      if (e.target.closest("button[data-menu-button]")) return;
      if (e.target.closest(".menu-dropdown")) return;
      setOpenMenuIndex(null);
      setConfirmDeleteIndex(null);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const getPublicUrl = (post) => {
    return buildPostUrl(post, urlStructure);
  };

  const getTypeBucket = (type) => {
    const t = String(type || '').toLowerCase().trim();
    if (t === 'article') return 'article';
    if (t === 'video') return 'video';
    if (t === 'photo-gallery' || t === 'photo gallery') return 'gallery';
    if (t === 'web-story' || t === 'web story' || t === 'story') return 'webStory';
    if (t === 'live-blog' || t === 'live blog') return 'liveBlog';
    return null;
  };

  const handleDelete = async (post) => {
    try {
      const token = localStorage.getItem('token') || '';
      const target = post._id;
      const res = await fetch(`${BASE}/api/posts/${encodeURIComponent(String(target))}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}`, 'x-tenant-id': getTenantId() },
      });
      if (res.ok) {
        setPosts(posts.filter(p => p._id !== post._id));
        setTotalPublished(t => t - 1);
        const bucket = getTypeBucket(post.type);
        if (bucket) {
          setPublishedTypeTotals((prev) => ({ ...prev, [bucket]: Math.max(0, (prev[bucket] || 0) - 1) }));
        }
        setOpenMenuIndex(null);
        setConfirmDeleteIndex(null);
      }
    } catch (err) {
      console.error('Delete error:', err);
    }
  };

  const handleUnpublish = async (post) => {
    try {
      const token = localStorage.getItem('token') || '';
      const target = post._id;
      const res = await fetch(`${BASE}/api/posts/${encodeURIComponent(String(target))}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, 'x-tenant-id': getTenantId() },
        body: JSON.stringify({ status: 'draft' }),
      });
      if (res.ok) {
        setPosts(posts.filter(p => p._id !== post._id));
        setTotalPublished(t => t - 1);
        const bucket = getTypeBucket(post.type);
        if (bucket) {
          setPublishedTypeTotals((prev) => ({ ...prev, [bucket]: Math.max(0, (prev[bucket] || 0) - 1) }));
        }
        setOpenMenuIndex(null);
      }
    } catch (err) {
      console.error('Unpublish error:', err);
    }
  };

  const handleCopyLink = (post) => {
    const origin = String(publicOrigin || '').trim();
    const url = getPublicUrl(post);
    const full = /^https?:\/\//i.test(String(url || '')) ? url : (origin ? `${origin}${url}` : url);
    navigator.clipboard.writeText(full).catch(() => {});
  };

  const handleView = (post) => {
    const origin = String(publicOrigin || '').trim();
    const url = getPublicUrl(post);
    const full = /^https?:\/\//i.test(String(url || '')) ? url : (origin ? `${origin}${url}` : url);
    window.open(full, '_blank', 'noopener,noreferrer');
  };

  const phoneActions = (post) => [
    { label: 'Edit', icon: Pencil, tone: 'primary', onClick: () => handleEdit(post), hidden: !canEditPost(role, post, user?._id) },
    { label: 'View on site', icon: Eye, onClick: () => handleView(post) },
    {
      label: 'Copy link', icon: Link2, onClick: () => {
        const origin = String(publicOrigin || '').trim();
        const url = getPublicUrl(post);
        copyWithToast(/^https?:\/\//i.test(String(url || '')) ? url : (origin ? `${origin}${url}` : url));
      },
    },
    { label: 'Push, email & social', icon: Send, onClick: () => setDistributePost(post), hidden: !canPublishPost(role) },
    { label: 'Unpublish', icon: Undo2, tone: 'warn', onClick: () => handleUnpublish(post), hidden: !canDeletePost(role), confirm: 'Move this post back to drafts? It disappears from the site.', confirmLabel: 'Unpublish' },
    { label: 'Delete', icon: Trash2, tone: 'danger', onClick: () => handleDelete(post), hidden: !canDeletePost(role), confirm: 'Delete this post for good?', confirmLabel: 'Delete' },
  ];

  // Pagination buttons — show max 7 page numbers around current
  const getPageNumbers = () => {
    const pages = [];
    const delta = 3;
    const left = Math.max(1, currentPage - delta);
    const right = Math.min(totalPages, currentPage + delta);
    for (let i = left; i <= right; i++) pages.push(i);
    return pages;
  };

  return (
    <div className="pb-8">
      <div className="pt-2 pb-8 max-md:pt-0">

        {/* Breadcrumb */}
        <nav className="text-[13px] text-gray-500 dark:text-gray-400 mb-4 max-md:hidden">
          <ol className="flex items-center space-x-2">
            <li><a href="/" className="text-blue-600 hover:text-blue-700 dark:text-blue-400 font-medium">Home</a></li>
            <li className="text-gray-400">/</li>
            <li><a href="/posts" className="text-blue-600 hover:text-blue-700 dark:text-blue-400 font-medium">Posts</a></li>
            <li className="text-gray-400">/</li>
            <li className="text-gray-900 dark:text-white font-semibold">Published</li>
          </ol>
        </nav>

        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 bg-green-50 dark:bg-green-500/10 rounded-lg ring-1 ring-inset ring-green-600/10">
              <TrendingUp className="text-green-600 dark:text-green-400" size={24} />
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-white">Published Posts</h1>
          </div>
          <p className="text-gray-500 dark:text-gray-400 ml-12 text-sm">
            {/* ✅ Shows real total from stats endpoint */}
            {totalPublished.toLocaleString()} total published articles
          </p>
        </div>

        {error && (
          <div className="mb-8 p-4 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 rounded-xl text-red-700 dark:text-red-400">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 mb-6 max-md:grid-cols-3 max-md:gap-2 max-md:mb-4">
          <StatCard label="Total Published" value={totalPublished.toLocaleString()} icon={<BarChart3 size={16} />} bgColor="bg-gray-100 dark:bg-gray-800" textColor="text-gray-700 dark:text-gray-300" iconClass="p-2 rounded-lg bg-gradient-to-br from-blue-500 to-blue-600 text-white shadow-sm" />
          <StatCard label="Articles" value={publishedTypeTotals.article.toLocaleString()} icon={<FileText size={16} />} bgColor="bg-green-50 dark:bg-green-900/20" textColor="text-green-700 dark:text-green-400" iconClass="p-2 rounded-lg bg-gradient-to-br from-blue-500 to-blue-600 text-white shadow-sm" />
          <StatCard label="Videos" value={publishedTypeTotals.video.toLocaleString()} icon={<Film size={16} />} bgColor="bg-purple-50 dark:bg-purple-900/20" textColor="text-purple-700 dark:text-purple-400" iconClass="p-2 rounded-lg bg-gradient-to-br from-purple-500 to-violet-600 text-white shadow-sm" />
          <StatCard label="Galleries" value={publishedTypeTotals.gallery.toLocaleString()} icon={<ImageIcon size={16} />} bgColor="bg-blue-50 dark:bg-blue-900/20" textColor="text-blue-700 dark:text-blue-400" iconClass="p-2 rounded-lg bg-gradient-to-br from-pink-500 to-rose-600 text-white shadow-sm" />
          <StatCard label="Web Stories" value={publishedTypeTotals.webStory.toLocaleString()} icon={<Smartphone size={16} />} bgColor="bg-amber-50 dark:bg-amber-900/20" textColor="text-amber-700 dark:text-amber-400" iconClass="p-2 rounded-lg bg-gradient-to-br from-amber-500 to-amber-600 text-white shadow-sm" />
          <StatCard label="Live Blogs" value={publishedTypeTotals.liveBlog.toLocaleString()} icon={<CircleDot size={16} />} bgColor="bg-red-50 dark:bg-red-900/20" textColor="text-red-700 dark:text-red-400" iconClass="p-2 rounded-lg bg-gradient-to-br from-red-500 to-red-600 text-white shadow-sm" />
        </div>

        {/* Filters */}
        <div className="bg-white dark:bg-gray-900 rounded-xl shadow-sm border border-gray-200 dark:border-white/10 p-4 mb-4 max-md:p-3">
          <div className="flex flex-wrap gap-4 max-md:grid max-md:grid-cols-2 max-md:gap-2">
            <div className="flex-1 min-w-64 max-md:col-span-2 max-md:min-w-0">
              <input
                className="w-full px-3 py-2 text-sm bg-white dark:bg-gray-800 border border-gray-300 dark:border-white/10 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-900 dark:text-white"
                placeholder="Search in current page..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select value={filterType} onChange={(e) => setFilterType(e.target.value)}
              className="px-3 py-2 text-sm bg-white dark:bg-gray-800 border border-gray-300 dark:border-white/10 rounded-lg shadow-sm text-gray-900 dark:text-white">
              <option value="All">All Types</option>
              <option value="article">Article</option>
              <option value="video">Video</option>
              <option value="photo-gallery">Gallery</option>
              <option value="web-story">Web Story</option>
              <option value="live-blog">Live Blog</option>
            </select>
            <select value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)}
              className="px-3 py-2 text-sm bg-white dark:bg-gray-800 border border-gray-300 dark:border-white/10 rounded-lg shadow-sm text-gray-900 dark:text-white">
              <option value="All">All Categories</option>
              {categoryOptions.map(cat => (
                <option key={cat._id} value={cat.slug}>{cat.name}</option>
              ))}
            </select>
            <select value={filterAuthor} onChange={(e) => setFilterAuthor(e.target.value)}
              className="px-3 py-2 text-sm bg-white dark:bg-gray-800 border border-gray-300 dark:border-white/10 rounded-lg shadow-sm text-gray-900 dark:text-white">
              <option value="All">All Authors</option>
              {availableAuthors.map(a => (
                <option key={a._id} value={a._id}>{a.email ? `${a.name} — ${a.email}` : a.name}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="bg-white dark:bg-gray-900 rounded-xl shadow-sm border border-gray-200 dark:border-white/10 overflow-hidden">
          {isLoading ? (
            <div className="flex items-center justify-center py-20">
              <Loader size={32} className="animate-spin text-blue-600" />
              <span className="ml-3 text-gray-600 dark:text-gray-400">Loading page {currentPage}...</span>
            </div>
          ) : (
            <>
            <PhonePostList
              posts={filtered}
              onOpen={(post) => (canEditPost(role, post, user?._id) ? handleEdit(post) : handleView(post))}
              getActions={phoneActions}
              badge={(post) => <span className={`px-1.5 py-0.5 rounded text-[11px] font-medium ${tagClass(post.type)}`}>{post.type || 'article'}</span>}
              meta={(post) => [getCategoryLabel(post), phoneDate(post.publishedAt)].filter(Boolean).join(' · ')}
              emptyText="No posts on this page match your search"
            />
            <table className="w-full max-md:hidden">
              <thead>
                <tr className="bg-gray-50 dark:bg-white/[0.03] border-b border-gray-200 dark:border-white/10">
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">Title</th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">Type</th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">Category</th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">Author</th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">Published</th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">SEO</th>
                  <th className="px-6 py-3 text-right text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-white/[0.06]">
                {filtered.map((post) => (
                  <tr key={post._id} className="hover:bg-gray-50 dark:hover:bg-white/[0.03] transition-colors">
                    <td className="px-6 py-3.5 font-medium text-gray-900 dark:text-white min-w-[16rem]">{post.title} <SponsoredBadge post={post} className="ml-1" /></td>
                    <td className="px-6 py-3.5">
                      <span className={`px-2 py-0.5 rounded-md text-xs font-medium inline-block ${tagClass(post.type)}`}>
                        {post.type || 'Article'}
                      </span>
                    </td>
                    <td className="px-6 py-3.5 text-gray-700 dark:text-gray-300 text-sm">{getCategoryLabel(post)}</td>
                    <td className="px-6 py-3.5 text-gray-700 dark:text-gray-300 text-sm whitespace-nowrap">{(post.author && typeof post.author === 'object' ? post.author.name : post.authorName) || 'Unknown'}</td>
                    <td className="px-6 py-3.5 text-gray-600 dark:text-gray-400 text-sm whitespace-nowrap">
                      {post.publishedAt
                        ? new Date(post.publishedAt).toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: '2-digit' })
                        : 'N/A'}
                    </td>
                    <td className="px-6 py-3.5">
                      <span className={`px-2 py-0.5 rounded-md text-xs font-medium inline-block tabular-nums ${seoClass(post.seoScore || 0)}`}>
                        {post.seoScore || 0}
                      </span>
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <button data-menu-button onClick={(e) => handleMenuClick(e, `post-${post._id}`)}
                        className="p-2.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition text-gray-600 dark:text-gray-400">
                        <MoreVertical size={18} />
                      </button>
                      {openMenuIndex === `post-${post._id}` && (
                        <div className="fixed bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-lg z-50 w-48 overflow-hidden menu-dropdown"
                          style={{ top: `${menuPosition.top}px`, left: `${menuPosition.left}px` }}>
                          <ul className="py-1">
                            {canEditPost(role, post, user?._id) ? (
                              <li><button onClick={() => handleEdit(post)} className="px-4 py-3 w-full hover:bg-blue-50 dark:hover:bg-blue-900/30 text-left text-gray-700 dark:text-gray-300 font-medium text-sm">Edit</button></li>
                            ) : null}
                            <li><button onClick={() => handleView(post)} className="px-4 py-3 w-full hover:bg-gray-50 dark:hover:bg-white/[0.03] text-left text-gray-700 dark:text-gray-300 text-sm flex items-center gap-2"><Eye size={16} /> View</button></li>
                            {canPublishPost(role) ? (
                              <li><button onClick={() => { setDistributePost(post); setOpenMenuIndex(null); }} className="px-4 py-3 w-full hover:bg-blue-50 dark:hover:bg-blue-900/30 text-left text-gray-700 dark:text-gray-300 text-sm">Push, email &amp; social…</button></li>
                            ) : null}
                            <li><button onClick={() => handleCopyLink(post)} className="px-4 py-3 w-full hover:bg-gray-50 dark:hover:bg-white/[0.03] text-left text-gray-700 dark:text-gray-300 text-sm">Copy Link</button></li>
                            {canDeletePost(role) ? (
                              <>
                                <li><button onClick={() => handleUnpublish(post)} className="px-4 py-3 w-full hover:bg-yellow-50 dark:hover:bg-yellow-900/20 text-left text-yellow-700 dark:text-yellow-400 text-sm">Unpublish</button></li>
                                <li>
                                  {confirmDeleteIndex === `post-${post._id}` ? (
                                    <div className="px-4 py-3">
                                      <p className="text-xs text-red-600 dark:text-red-400 mb-2 font-medium">Confirm delete?</p>
                                      <div className="flex gap-2">
                                        <button onClick={() => handleDelete(post)} className="flex-1 bg-red-600 text-white px-2.5 py-1.5 rounded-lg text-xs">Delete</button>
                                        <button onClick={() => setConfirmDeleteIndex(null)} className="flex-1 bg-gray-100 dark:bg-gray-700 px-2.5 py-1.5 rounded-lg text-xs">Cancel</button>
                                      </div>
                                    </div>
                                  ) : (
                                    <button onClick={() => setConfirmDeleteIndex(`post-${post._id}`)} className="px-4 py-3 w-full hover:bg-red-50 dark:hover:bg-red-900/20 text-left text-red-600 dark:text-red-400 text-sm">Delete</button>
                                  )}
                                </li>
                              </>
                            ) : null}
                          </ul>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && !isLoading && (
                  <tr><td colSpan="7" className="text-center py-12 text-gray-500 dark:text-gray-400">No posts on this page match your search</td></tr>
                )}
              </tbody>
            </table>
            </>
          )}
        </div>

        {/* ✅ Server-side pagination — navigates to next batch from backend */}
        {totalPages > 1 && (
          <div className="flex justify-center items-center gap-2 mt-6 flex-wrap">
            <button disabled={currentPage === 1} onClick={() => setCurrentPage(1)}
              className="px-3 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg disabled:opacity-50 text-gray-700 dark:text-gray-300 text-sm">
              «
            </button>
            <button disabled={currentPage === 1} onClick={() => setCurrentPage(p => p - 1)}
              className="px-4 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg disabled:opacity-50 text-gray-700 dark:text-gray-300">
              Previous
            </button>
            {getPageNumbers().map(n => (
              <button key={n} onClick={() => setCurrentPage(n)}
                className={`px-4 py-2.5 rounded-lg font-medium transition ${
                  currentPage === n
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50'
                }`}>
                {n}
              </button>
            ))}
            <button disabled={currentPage === totalPages} onClick={() => setCurrentPage(p => p + 1)}
              className="px-4 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg disabled:opacity-50 text-gray-700 dark:text-gray-300">
              Next
            </button>
            <button disabled={currentPage === totalPages} onClick={() => setCurrentPage(totalPages)}
              className="px-3 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg disabled:opacity-50 text-gray-700 dark:text-gray-300 text-sm">
              »
            </button>
            <span className="text-sm text-gray-500 dark:text-gray-400 ml-2">
              Page {currentPage} of {totalPages.toLocaleString()} ({totalPublished.toLocaleString()} total)
            </span>
          </div>
        )}

      </div>
      {distributePost ? <DistributeModal post={distributePost} onClose={() => setDistributePost(null)} /> : null}
    </div>
  );
}

function tagClass(type) {
  const t = type?.toLowerCase() || '';
  if (t === "article") return "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400";
  if (t === "live-blog") return "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400";
  if (t === "video") return "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400";
  if (t === "photo-gallery") return "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400";
  if (t === "web-story") return "bg-yellow-200 text-yellow-900 dark:bg-yellow-900/30 dark:text-yellow-400";
  return "bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300";
}

function seoClass(score) {
  if (score > 80) return "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400";
  if (score >= 60) return "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400";
  return "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400";
}

function StatCard({ label, value, icon, bgColor, textColor, iconClass }) {
  return (
    <div className="bg-white dark:bg-gray-900 rounded-xl p-4 max-md:p-2.5 border border-gray-200 dark:border-white/10 shadow-sm">
      <div className="flex items-center justify-between mb-3 max-md:mb-1">
        <span className="text-sm max-md:text-[11px] max-md:leading-tight font-medium text-gray-500 dark:text-gray-400">{label}</span>
        <div className={`${iconClass} max-md:hidden`}>{icon}</div>
      </div>
      <span className="text-2xl max-md:text-lg font-semibold tracking-tight text-gray-900 dark:text-white tabular-nums">{value}</span>
    </div>
  );
}
