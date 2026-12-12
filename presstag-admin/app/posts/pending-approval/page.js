///admin/app/posts/pending-approval/page.js | Pending Approval Posts Management Page ///
"use client";

import { useState, useEffect, useMemo } from "react";
import { MoreVertical, Clock, Eye, Loader, CheckCircle, BarChart3, Film, Image as ImageIcon, Smartphone, CircleDot, FileText, Pencil, Trash2 } from "lucide-react";
import { getTenantId, getUsers, posts as postsAPI } from "../../../lib/api";
import { useRouter } from 'next/navigation';
import { getEditPath } from '@/utils/getEditPath';
import { buildPostUrl } from '@/utils/buildPostUrl';
import { useTheme } from "../../context/ThemeContext";
import { PhonePostList, phoneDate } from "../../../components/phone/PhoneUI";
import { useUser } from "../../context/UserContext";
import { canDeletePost, canEditPost, canPublishPost, normalizeRole } from "../../../utils/permissions";
import SponsoredBadge from '../../../components/SponsoredBadge';

export default function PendingPosts() {
  const router = useRouter();
  const { isDark } = useTheme();
  const { user } = useUser();
  const role = normalizeRole(user?.role);
  const BASE = '/api/backend';
  
  const [publicOrigin, setPublicOrigin] = useState('');
  const [urlStructure, setUrlStructure] = useState('/{category}/{slug}');

  // Helper to generate public URLs
  const getPublicUrl = (post) => {
    return buildPostUrl(post, urlStructure);
  };

  const handleView = (post) => {
    const url = getPublicUrl(post);
    const origin = String(publicOrigin || '').trim();
    const full = /^https?:\/\//i.test(String(url || '')) ? url : (origin ? `${origin}${url}` : url);
    window.open(full, '_blank', 'noopener,noreferrer');
  };

  function handleEdit(post) {
    if (!canEditPost(role, post, user?._id)) {
      setError('You can only edit your own posts');
      setOpenMenuIndex(null);
      return;
    }
    const path = getEditPath(post);
    if (path) {
      router.push(path);
    }
  }

  const [posts, setPosts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState("All");
  const [filterCategory, setFilterCategory] = useState("All");
  const [filterAuthor, setFilterAuthor] = useState("All");
  const [availableCategories, setAvailableCategories] = useState([]);
  const [availableAuthors, setAvailableAuthors] = useState([]);

  const postsPerPage = 15;
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalPending, setTotalPending] = useState(0);

  const [openMenuIndex, setOpenMenuIndex] = useState(null);
  const [confirmDeleteIndex, setConfirmDeleteIndex] = useState(null);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });

  // =====================================================
  // HELPER: Get category names from array
  // =====================================================
  const getCategoryNames = (categoriesArray) => {
    if (!Array.isArray(categoriesArray)) return 'Uncategorized';
    return categoriesArray
      .map(cat => {
        if (typeof cat === 'string') {
          const found = availableCategories.find(c => c._id === cat || c.id === cat);
          return found ? found.name : cat;
        }
        return cat?.name || cat?.title || cat?.slug || 'Uncategorized';
      })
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

  useEffect(() => {
    const fetchData = async () => {
      try {
        setIsLoading(true);
        setError(null);
        
        // 1. Fetch Categories
        const token = localStorage.getItem('token');
        const headers = { 'Authorization': `Bearer ${token}`, 'x-tenant-id': getTenantId() };
        try {
          const catRes = await fetch(`${BASE}/api/categories?withCounts=0`, { headers });
          if (catRes.ok) {
            const catData = await catRes.json();
            setAvailableCategories(catData.categories || catData || []);
          }
        } catch (catErr) {
          console.error('Failed to fetch categories:', catErr);
        }

        fetch(`${BASE}/api/layout-config`, { headers })
          .then((r) => (r.ok ? r.json() : null))
          .then((cfg) => {
            const normalizeOrigin = (raw) => String(raw || '').trim().replace(/\/+$/, '');
            const inferFromHost = () => {
              const host = window.location.hostname.toLowerCase();
              if (host.includes('localhost') || host.includes('127.0.0.1')) return 'http://localhost:3001';
              if (host.includes('-admin-')) return `https://${host.replace('-admin-', '-frontend-')}`;
              if (host.includes('sportzpoint-admin')) return `https://${host.replace('sportzpoint-admin', 'sportzpoint-frontend')}`;
              if (host.startsWith('admin.')) return `https://${host.slice(6)}`;
              if (host.startsWith('cms.')) return `https://${host.slice(4)}`;
              return '';
            };
            const fromConfig = normalizeOrigin(
              cfg?.seo?.publicOrigin ||
              cfg?.seo?.publicOriginUrl ||
              cfg?.seo?.siteUrl ||
              cfg?.seo?.frontendUrl ||
              cfg?.branding?.siteUrl
            );
            const fromEnv = normalizeOrigin(process.env.NEXT_PUBLIC_PUBLIC_ORIGIN);
            setPublicOrigin(fromConfig || fromEnv || inferFromHost());
            setUrlStructure(cfg?.seo?.postUrlStructure || '/{category}/{slug}');
          })
          .catch(() => {});

        getUsers()
          .then((users) => {
            const rows = Array.isArray(users) ? users : (users?.users || []);
            const normalized = rows
              .map((u) => ({ _id: u?._id || u?.id, name: u?.name, email: u?.email || '' }))
              .filter((u) => u._id && u.name);
            const byId = new Map(normalized.map((u) => [String(u._id), u]));
            setAvailableAuthors(Array.from(byId.values()).sort((a, b) => String(a.name).localeCompare(String(b.name))));
          })
          .catch(() => {});

      } catch (err) {
        console.error('❌ Fetch error:', err);
        setError('Failed to fetch pending posts: ' + err.message);
        setPosts([]);
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, []);

  useEffect(() => {
    const fetchOverallTotal = async () => {
      try {
        const res = await postsAPI.getByStatus('pending', { page: 1, limit: 1 });
        if (res?.error) return;
        setTotalPending(res?.pagination?.total ?? 0);
      } catch {}
    };
    fetchOverallTotal();
  }, []);

  useEffect(() => {
    const fetchPage = async () => {
      try {
        setIsLoading(true);
        setError(null);

        const response = await postsAPI.getByStatus('pending', {
          page: currentPage,
          limit: postsPerPage,
          search,
          type: filterType,
          category: filterCategory,
          author: filterAuthor,
          lite: true,
        });

        if (response?.error) {
          setError(response.error);
          setPosts([]);
          setTotalPages(1);
          return;
        }

        const fetchedPosts = response?.posts || (Array.isArray(response) ? response : []);
        setPosts(fetchedPosts);

        const pages = response?.pagination?.totalPages ?? 1;
        setTotalPages(pages);
      } catch (err) {
        console.error('❌ Fetch error:', err);
        setError('Failed to fetch pending posts: ' + err.message);
        setPosts([]);
        setTotalPages(1);
      } finally {
        setIsLoading(false);
      }
    };

    fetchPage();
  }, [currentPage, postsPerPage, search, filterType, filterCategory, filterAuthor]);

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

  useEffect(() => {
    setCurrentPage(1);
  }, [search, filterType, filterCategory]);

  // Count posts by type
  const countByType = (type) => {
    const normalizeType = (t) => String(t || '').toLowerCase().replace(/-/g, ' ').trim();
    return posts.filter((p) => normalizeType(p.type) === normalizeType(type)).length;
  };

  const filtered = posts.filter((p) => {
    const normalizeType = (t) => String(t || '').toLowerCase().replace(/-/g, ' ').trim();
    const categoryNames = getCategoryLabel(p);
    const title = p.title || "";
    const authorId = (p.author && typeof p.author === 'object') ? (p.author._id || p.author.id) : p.author;
    return (
      title.toLowerCase().includes(search.toLowerCase()) &&
      (filterType === "All" || normalizeType(p.type) === normalizeType(filterType)) &&
      (filterCategory === "All" || categoryNames.toLowerCase().includes(filterCategory.toLowerCase())) &&
      (filterAuthor === "All" || String(authorId || '') === String(filterAuthor))
    );
  });

  const paginated = filtered;

  const handleMenuClick = (e, key) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const menuHeight = 250; // Slightly taller for approve button
    const viewportHeight = window.innerHeight;
    const spaceBelow = viewportHeight - rect.bottom;
    
    let topPosition;
    if (spaceBelow < menuHeight) {
      topPosition = rect.top - menuHeight - 8;
    } else {
      topPosition = rect.bottom + 8;
    }
    
    setMenuPosition({
      top: Math.max(8, topPosition),
      left: rect.left - 200
    });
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

  const handleDelete = async (postId) => {
    try {
      const response = await postsAPI.remove(postId);
      if (!response.error) {
        setPosts(posts.filter(p => p._id !== postId));
        setTotalPending((prev) => Math.max(0, (prev || 0) - 1));
        setOpenMenuIndex(null);
        setConfirmDeleteIndex(null);
      }
    } catch (err) {
      console.error('Delete error:', err);
    }
  };

  const handleApprove = async (post) => {
    if(!confirm("Are you sure you want to approve this post?")) return;
    try {
      const res = await fetch(
          `/api/backend/posts/${post._id}/status`,
          {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${localStorage.getItem("token")}`,
            },
            body: JSON.stringify({ status: 'published' })
          }
        );

        if (!res.ok) throw new Error("Failed to approve post");
        
        // Remove from list
        setPosts(prev => prev.filter(p => p._id !== post._id));
        setTotalPending((prev) => Math.max(0, (prev || 0) - 1));
        setOpenMenuIndex(null);
    } catch (err) {
        console.error(err);
        alert('Failed to approve post');
    }
  };

  const phoneActions = (post) => [
    { label: 'Open and edit', icon: Pencil, tone: 'primary', onClick: () => handleEdit(post), hidden: !canEditPost(role, post, user?._id) },
    { label: 'Approve and publish', icon: CheckCircle, onClick: () => handleApprove(post), hidden: !canPublishPost(role) },
    { label: 'Delete', icon: Trash2, tone: 'danger', onClick: () => handleDelete(post._id), hidden: !canDeletePost(role), confirm: 'Delete this post for good?', confirmLabel: 'Delete' },
  ];

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 transition-colors">
        <div className="flex flex-col items-center gap-4">
          <Loader size={32} className="animate-spin text-amber-600 dark:text-amber-500" />
          <p className="text-gray-600 dark:text-gray-400">Loading pending posts...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-8">
      <div className="pt-2 pb-8 max-md:pt-0">
        {/* Breadcrumb */}
        <nav className="text-sm text-gray-600 dark:text-gray-400 mb-8 max-md:hidden" aria-label="Breadcrumb">
          <ol className="flex items-center space-x-2">
            <li><a href="/" className="text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 font-medium transition">Home</a></li>
            <li className="text-gray-400 dark:text-gray-600">/</li>
            <li><a href="/posts" className="text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 font-medium transition">Posts</a></li>
            <li className="text-gray-400 dark:text-gray-600">/</li>
            <li className="text-gray-900 dark:text-white font-semibold">Pending</li>
          </ol>
        </nav>

        {/* Header with Icon */}
        <div className="mb-6">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 bg-amber-50 dark:bg-amber-500/10 rounded-lg ring-1 ring-inset ring-amber-600/10">
              <Clock className="text-amber-600 dark:text-amber-400" size={24} />
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-white">Pending Approval</h1>
          </div>
          <p className="text-gray-500 dark:text-gray-400 ml-12 text-sm">Review and approve submitted content</p>
        </div>

        {/* Error Message */}
        {error && (
          <div className="mb-8 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl text-red-700 dark:text-red-400">
            {error}
          </div>
        )}

        {/* Stats Section */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 mb-6 max-md:grid-cols-3 max-md:gap-2 max-md:mb-4">
          <StatCard label="Total Pending" value={totalPending.toLocaleString()} icon={<BarChart3 size={16} />} bgColor="bg-gray-100 dark:bg-gray-800" textColor="text-gray-700 dark:text-gray-300" iconClass="p-2 rounded-lg bg-gradient-to-br from-blue-500 to-blue-600 text-white shadow-sm" />
          <StatCard label="Articles" value={countByType("article")} icon={<FileText size={16} />} bgColor="bg-green-50 dark:bg-green-900/20" textColor="text-green-700 dark:text-green-400" iconClass="p-2 rounded-lg bg-gradient-to-br from-blue-500 to-blue-600 text-white shadow-sm" />
          <StatCard label="Videos" value={countByType("video")} icon={<Film size={16} />} bgColor="bg-purple-50 dark:bg-purple-900/20" textColor="text-purple-700 dark:text-purple-400" iconClass="p-2 rounded-lg bg-gradient-to-br from-purple-500 to-violet-600 text-white shadow-sm" />
          <StatCard label="Galleries" value={countByType("photo-gallery")} icon={<ImageIcon size={16} />} bgColor="bg-blue-50 dark:bg-blue-900/20" textColor="text-blue-700 dark:text-blue-400" iconClass="p-2 rounded-lg bg-gradient-to-br from-pink-500 to-rose-600 text-white shadow-sm" />
          <StatCard label="Web Stories" value={countByType("web-story")} icon={<Smartphone size={16} />} bgColor="bg-amber-50 dark:bg-amber-900/20" textColor="text-amber-700 dark:text-amber-400" iconClass="p-2 rounded-lg bg-gradient-to-br from-amber-500 to-amber-600 text-white shadow-sm" />
          <StatCard label="Live Blogs" value={countByType("live-blog")} icon={<CircleDot size={16} />} bgColor="bg-red-50 dark:bg-red-900/20" textColor="text-red-700 dark:text-red-400" iconClass="p-2 rounded-lg bg-gradient-to-br from-red-500 to-red-600 text-white shadow-sm" />
        </div>

        {/* Filters */}
        <div className="bg-white dark:bg-gray-900 rounded-xl shadow-sm border border-gray-200 dark:border-white/10 p-4 mb-4 transition-colors">
          <div className="flex flex-wrap gap-4 max-md:grid max-md:grid-cols-2 max-md:gap-2">
            <div className="flex-1 min-w-64 max-md:col-span-2 max-md:min-w-0">
              <input
                className="w-full px-3 py-2 text-sm bg-white dark:bg-gray-800 border border-gray-300 dark:border-white/10 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-amber-500 focus:bg-white dark:focus:bg-gray-700 transition text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-400"
                placeholder="Search pending posts..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="px-3 py-2 text-sm bg-white dark:bg-gray-800 border border-gray-300 dark:border-white/10 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-amber-500 text-gray-900 dark:text-white font-medium transition cursor-pointer"
            >
              <option value="All">All Types</option>
              <option value="article">Article</option>
              <option value="video">Video</option>
              <option value="photo gallery">Gallery</option>
              <option value="web story">Web Story</option>
              <option value="live blog">Live Blog</option>
            </select>

            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="px-3 py-2 text-sm bg-white dark:bg-gray-800 border border-gray-300 dark:border-white/10 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-amber-500 text-gray-900 dark:text-white font-medium transition cursor-pointer"
            >
              <option value="All">All Categories</option>
              {categoryOptions.map((cat) => (
                <option key={cat._id} value={cat.slug}>{cat.name}</option>
              ))}
            </select>

            <select
              value={filterAuthor}
              onChange={(e) => setFilterAuthor(e.target.value)}
              className="px-3 py-2 text-sm bg-white dark:bg-gray-800 border border-gray-300 dark:border-white/10 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-amber-500 text-gray-900 dark:text-white font-medium transition cursor-pointer"
            >
              <option value="All">All Authors</option>
              {availableAuthors.map((a) => (
                <option key={a._id} value={a._id}>{a.email ? `${a.name} — ${a.email}` : a.name}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="bg-white dark:bg-gray-900 rounded-xl shadow-sm border border-gray-200 dark:border-white/10 overflow-hidden transition-colors">
          <PhonePostList
            posts={paginated}
            onOpen={(post) => handleEdit(post)}
            getActions={phoneActions}
            badge={(post) => <span className={`px-1.5 py-0.5 rounded text-[11px] font-medium ${tagClass(post.type)}`}>{post.type || 'article'}</span>}
            meta={(post) => [getCategoryLabel(post), (post.author && typeof post.author === 'object' ? post.author.name : post.authorName), phoneDate(post.updatedAt || post.createdAt)].filter(Boolean).join(' · ')}
            emptyText={posts.length === 0 ? 'No pending posts' : 'No posts match your filters'}
          />
          <table className="w-full max-md:hidden">
            <thead>
              <tr className="bg-gradient-to-r from-gray-50 to-gray-100 dark:from-gray-700 dark:to-gray-800 border-b border-gray-200 dark:border-gray-700">
                <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">Title</th>
                <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">Type</th>
                <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">Category</th>
                <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">Author</th>
                <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">Submitted</th>
                <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">SEO Score</th>
                <th className="px-6 py-3 text-right text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-200 dark:divide-white/[0.06]">
              {paginated.map((post) => (
                <tr key={post._id} className="hover:bg-gray-50 dark:hover:bg-white/[0.03] transition-colors">
                  <td className="px-6 py-3.5 font-semibold text-gray-900 dark:text-white min-w-[16rem]">{post.title} <SponsoredBadge post={post} className="ml-1" /></td>

                  <td className="px-6 py-3.5">
                    <span className={`px-2 py-0.5 rounded-md text-xs font-medium inline-block ${tagClass(post.type)}`}>
                      {post.type || 'Article'}
                    </span>
                  </td>

                  <td className="px-6 py-3.5 text-gray-700 dark:text-gray-300">{getCategoryLabel(post)}</td>
                  <td className="px-6 py-3.5 text-gray-700 dark:text-gray-300 whitespace-nowrap">{(post.author && typeof post.author === 'object' ? post.author.name : post.authorName) || 'Unknown'}</td>
                  
                  <td className="px-6 py-3.5 text-gray-600 dark:text-gray-400 text-sm whitespace-nowrap">
                    {(() => {
                      const date = post.updatedAt || post.createdAt;
                      return date ? (
                        <div className="flex flex-col">
                          <span>
                            {new Date(date).toLocaleDateString('en-GB', {
                              year: 'numeric',
                              month: 'short',
                              day: '2-digit',
                            })}
                          </span>
                          <span className="text-xs text-gray-500 dark:text-gray-500">
                            {new Date(date).toLocaleTimeString('en-GB', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                      ) : (
                        'N/A'
                      );
                    })()}
                  </td>

                  <td className="px-6 py-3.5">
                    <span className={`px-2 py-0.5 rounded-md text-xs font-medium inline-block tabular-nums ${seoClass(post.seoScore || 0)}`}>
                      {post.seoScore || 0}
                    </span>
                  </td>

                  <td className="px-6 py-3.5 text-right">
                    <button
                      data-menu-button
                      onClick={(e) => handleMenuClick(e, `post-${post._id}`)}
                      className="p-2.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
                      aria-haspopup="true"
                      aria-expanded={openMenuIndex === `post-${post._id}`}
                      aria-label="Actions"
                    >
                      <MoreVertical size={18} />
                    </button>

                    {openMenuIndex === `post-${post._id}` && (
                      <div 
                        className="fixed bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-lg z-50 w-48 overflow-hidden menu-dropdown"
                        style={{
                          top: `${menuPosition.top}px`,
                          left: `${menuPosition.left}px`
                        }}
                      >
                        <ul className="py-1">
                          {canPublishPost(role) ? (
                            <li>
                              <button
                                onClick={() => handleApprove(post)}
                                className="px-4 py-3 w-full hover:bg-green-50 dark:hover:bg-green-900/20 text-left text-green-700 dark:text-green-400 font-medium text-sm flex items-center gap-2 transition"
                              >
                                <CheckCircle size={16} /> Approve
                              </button>
                            </li>
                          ) : null}
                          
                          {canEditPost(role, post, user?._id) ? (
                            <li>
                              <button
                                onClick={() => handleEdit(post)}
                                className="px-4 py-3 w-full hover:bg-blue-50 dark:hover:bg-blue-900/20 text-left text-gray-700 dark:text-gray-300 font-medium text-sm transition"
                              >
                                Edit
                              </button>
                            </li>
                          ) : null}

                          {canDeletePost(role) ? (
                            <li>
                              {confirmDeleteIndex === `post-${post._id}` ? (
                                <div className="px-4 py-3">
                                  <p className="text-xs text-red-600 dark:text-red-400 mb-2.5 font-medium">Confirm delete?</p>
                                  <div className="flex gap-2">
                                    <button
                                      onClick={() => handleDelete(post._id)}
                                      className="flex-1 bg-red-600 text-white px-2.5 py-1.5 rounded-lg text-xs font-medium hover:bg-red-700 transition"
                                    >
                                      Delete
                                    </button>
                                    <button
                                      onClick={() => setConfirmDeleteIndex(null)}
                                      className="flex-1 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 px-2.5 py-1.5 rounded-lg text-xs font-medium hover:bg-gray-200 dark:hover:bg-gray-600 transition"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <button
                                  onClick={() => setConfirmDeleteIndex(`post-${post._id}`)}
                                  className="px-4 py-3 w-full hover:bg-red-50 dark:hover:bg-red-900/20 text-left text-red-600 dark:text-red-400 font-medium text-sm transition"
                                >
                                  Delete
                                </button>
                              )}
                            </li>
                          ) : null}

                          <li>
                            <button 
                              onClick={() => handleView(post)}
                              className="px-4 py-3 w-full hover:bg-gray-50 dark:hover:bg-gray-700 text-left text-gray-700 dark:text-gray-300 font-medium text-sm flex items-center gap-2 transition"
                            >
                              <Eye size={16} />
                              View
                            </button>
                          </li>
                        </ul>
                      </div>
                    )}
                  </td>
                </tr>
              ))}

              {paginated.length === 0 && (
                <tr>
                  <td colSpan="7" className="text-center py-12 text-gray-500 dark:text-gray-400">
                    {posts.length === 0 ? 'No pending posts' : 'No posts match your filters'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex justify-center items-center gap-2 mt-10 max-md:mt-6 max-md:flex-wrap">
            <button
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((p) => p - 1)}
              className="px-4 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 font-medium transition"
            >
              Previous
            </button>

            <div className="flex gap-1">
              {[...Array(totalPages)].map((_, i) => (
                <button
                  key={i}
                  onClick={() => setCurrentPage(i + 1)}
                  className={`px-4 py-2.5 rounded-lg font-medium transition ${
                    currentPage === i + 1 
                      ? "bg-gradient-to-r from-blue-600 to-blue-700 text-white shadow-md" 
                      : "bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
                  }`}
                >
                  {i + 1}
                </button>
              ))}
            </div>

            <button
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage((p) => p + 1)}
              className="px-4 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 font-medium transition"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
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

function tagClass(type) {
  const typeStr = type?.toLowerCase() || '';
  return (
    "px-3 py-1 rounded-full text-xs font-semibold " +
    (typeStr === "article"
      ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400"
      : typeStr === "live-blog"
      ? "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400"
      : typeStr === "video"
      ? "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400"
      : typeStr === "photo-gallery"
      ? "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400"
      : typeStr === "web-story"
      ? "bg-amber-100 text-amber-900 dark:bg-amber-900/30 dark:text-amber-400"
      : "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300")
  );
}

function seoClass(score) {
  if (score >= 80) return "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400";
  if (score >= 50) return "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400";
  return "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400";
}
