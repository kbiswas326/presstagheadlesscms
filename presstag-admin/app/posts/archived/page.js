///admin/app/posts/archived/page.js | Archived posts: taken off the site, kept in the database ///
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, Loader, Pencil, X } from "lucide-react";
import toast from "react-hot-toast";
import { posts as postsAPI } from "../../../lib/api";
import { useUser } from "../../context/UserContext";
import { normalizeRole } from "../../../utils/permissions";
import { getEditPath } from "../../../utils/getEditPath";
import { PhonePostList, phoneDate } from "../../../components/phone/PhoneUI";
import SponsoredBadge from "../../../components/SponsoredBadge";

const PAGE_SIZE = 20;

const formatDate = (value) => {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-GB", { year: "numeric", month: "short", day: "2-digit" });
};

const categoryName = (post) => {
  const c = Array.isArray(post?.categories) ? post.categories[0] : null;
  return c && typeof c === "object" ? c.name || c.slug || "" : "";
};

export default function ArchivedPostsPage() {
  const router = useRouter();
  const { user } = useUser();
  const role = normalizeRole(user?.role);
  const allowed = role === "admin" || role === "editor";

  const [list, setList] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  // Desktop confirm box: the post being restored and the sponsored choice.
  const [confirmPost, setConfirmPost] = useState(null);
  const [markSponsored, setMarkSponsored] = useState(true);
  const [busyId, setBusyId] = useState(null);

  // Search waits for typing to pause.
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  const load = useCallback(async () => {
    if (!allowed) return;
    setIsLoading(true);
    setError("");
    const res = await postsAPI.getArchived({ page, limit: PAGE_SIZE, search });
    if (res?.error) {
      setError(res.error);
      setList([]);
    } else {
      setList(Array.isArray(res?.posts) ? res.posts : []);
      setTotal(res?.pagination?.total || 0);
      setTotalPages(Math.max(1, res?.pagination?.totalPages || 1));
    }
    setIsLoading(false);
  }, [allowed, page, search]);

  useEffect(() => { load(); }, [load]);

  const restore = async (post, sponsored) => {
    setBusyId(post._id);
    const res = await postsAPI.restoreArchived(post._id, { sponsored });
    setBusyId(null);
    setConfirmPost(null);
    if (res?.error) {
      toast.error(res.error);
      return;
    }
    toast.success(sponsored ? "Restored as a sponsored post" : "Restored");
    setList((prev) => prev.filter((p) => p._id !== post._id));
    setTotal((n) => Math.max(0, n - 1));
  };

  const openConfirm = (post) => {
    setMarkSponsored(true);
    setConfirmPost(post);
  };

  const phoneActions = (post) => [
    { label: "Restore as sponsored", icon: ArchiveRestore, tone: "primary", onClick: () => restore(post, true), confirm: "Put this post back on the site with its original date, marked Sponsored with rel=\"sponsored\" links?", confirmLabel: "Restore" },
    { label: "Restore without sponsored", icon: ArchiveRestore, onClick: () => restore(post, false), confirm: "Put this post back on the site with its original date, links unchanged?", confirmLabel: "Restore" },
    { label: "Open in editor", icon: Pencil, onClick: () => router.push(getEditPath(post)) },
  ];

  if (user && !allowed) {
    return (
      <div className="py-20 text-center text-gray-600 dark:text-gray-400">Only admins and editors can see archived posts.</div>
    );
  }

  return (
    <div className="pb-8">
      <div className="pt-2 pb-8 max-md:pt-0">
        <nav className="text-sm text-gray-600 dark:text-gray-400 mb-8 max-md:hidden" aria-label="Breadcrumb">
          <ol className="flex items-center space-x-2">
            <li><a href="/" className="text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 font-medium transition">Home</a></li>
            <li className="text-gray-400 dark:text-gray-600">/</li>
            <li><a href="/posts" className="text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 font-medium transition">Posts</a></li>
            <li className="text-gray-400 dark:text-gray-600">/</li>
            <li className="text-gray-900 dark:text-white font-semibold">Archived</li>
          </ol>
        </nav>

        <div className="mb-6">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 bg-blue-50 dark:bg-blue-500/10 rounded-lg ring-1 ring-inset ring-blue-600/10">
              <Archive className="text-blue-600 dark:text-blue-400" size={24} />
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-white">Archived Posts</h1>
          </div>
          <p className="text-gray-500 dark:text-gray-400 ml-12 text-sm max-md:ml-0">
            Off the site (their pages show &ldquo;not found&rdquo;) but kept here. Restore puts a post back with its original date.
            {total ? ` ${total.toLocaleString()} archived.` : ""}
          </p>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl text-red-700 dark:text-red-400">{error}</div>
        )}

        <div className="bg-white dark:bg-gray-900 rounded-xl shadow-sm border border-gray-200 dark:border-white/10 p-4 mb-4 transition-colors">
          <input
            className="w-full px-3 py-2 text-sm bg-white dark:bg-gray-800 border border-gray-300 dark:border-white/10 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-400"
            placeholder="Search by title, link or post id…"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </div>

        <div className="bg-white dark:bg-gray-900 rounded-xl shadow-sm border border-gray-200 dark:border-white/10 overflow-hidden transition-colors">
          {isLoading ? (
            <div className="flex items-center justify-center py-16">
              <Loader size={28} className="animate-spin text-blue-600" />
              <span className="ml-3 text-sm text-gray-600 dark:text-gray-400">Loading archived posts…</span>
            </div>
          ) : (
            <>
              <PhonePostList
                posts={list}
                onOpen={(post) => router.push(getEditPath(post))}
                getActions={phoneActions}
                meta={(post) => [categoryName(post), `published ${phoneDate(post.archivedFrom?.publishedAt || post.publishedAt)}`].filter(Boolean).join(" · ")}
                emptyText={search ? "No archived posts match" : "No archived posts"}
              />
              <div className="overflow-x-auto max-md:hidden">
                <table className="w-full">
                  <thead>
                    <tr className="bg-gradient-to-r from-gray-50 to-gray-100 dark:from-gray-700 dark:to-gray-800 border-b border-gray-200 dark:border-gray-700">
                      <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">Title</th>
                      <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">Category</th>
                      <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">Published</th>
                      <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">Archived</th>
                      <th className="px-6 py-3 text-right text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 dark:divide-white/[0.06]">
                    {list.length === 0 ? (
                      <tr><td colSpan={5} className="px-6 py-12 text-center text-sm text-gray-500 dark:text-gray-400">{search ? "No archived posts match" : "No archived posts"}</td></tr>
                    ) : list.map((post) => (
                      <tr key={post._id} className="hover:bg-gray-50 dark:hover:bg-white/[0.03] transition-colors">
                        <td className="px-6 py-3.5 font-medium text-gray-900 dark:text-white min-w-[16rem]">
                          {post.title || "Untitled"} <SponsoredBadge post={post} className="ml-1" />
                          <div className="mt-0.5 text-xs font-normal text-gray-500 dark:text-gray-400 break-all">{post.originalUrl || post.slug}</div>
                        </td>
                        <td className="px-6 py-3.5 text-sm text-gray-700 dark:text-gray-300">{categoryName(post) || "—"}</td>
                        <td className="px-6 py-3.5 text-sm text-gray-600 dark:text-gray-400 whitespace-nowrap">{formatDate(post.archivedFrom?.publishedAt || post.publishedAt)}</td>
                        <td className="px-6 py-3.5 text-sm text-gray-600 dark:text-gray-400 whitespace-nowrap">{formatDate(post.archivedAt)}</td>
                        <td className="px-6 py-3.5 text-right whitespace-nowrap">
                          <button
                            onClick={() => router.push(getEditPath(post))}
                            className="mr-2 px-3 py-1.5 text-sm rounded-lg border border-gray-300 dark:border-white/10 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-white/5"
                          >
                            Open
                          </button>
                          <button
                            onClick={() => openConfirm(post)}
                            disabled={busyId === post._id}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60"
                          >
                            <ArchiveRestore size={15} /> Restore
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {totalPages > 1 && (
          <div className="mt-4 flex items-center justify-between text-sm text-gray-600 dark:text-gray-400">
            <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1} className="px-3 py-2 rounded-lg border border-gray-300 dark:border-white/10 disabled:opacity-40">Previous</button>
            <span>Page {page} of {totalPages}</span>
            <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page >= totalPages} className="px-3 py-2 rounded-lg border border-gray-300 dark:border-white/10 disabled:opacity-40">Next</button>
          </div>
        )}
      </div>

      {confirmPost && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" onClick={() => setConfirmPost(null)}>
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-white/10 shadow-xl p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-base font-semibold text-gray-900 dark:text-white">Restore this post?</h2>
              <button onClick={() => setConfirmPost(null)} className="text-gray-400 hover:text-gray-600" aria-label="Close"><X size={18} /></button>
            </div>
            <p className="mt-2 text-sm text-gray-700 dark:text-gray-300">{confirmPost.title}</p>
            <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
              It goes back on the site with its original date ({formatDate(confirmPost.archivedFrom?.publishedAt || confirmPost.publishedAt)}), so it won&rsquo;t show as a new story.
            </p>
            <label className="mt-4 flex items-start gap-3 rounded-lg border border-gray-200 dark:border-white/10 p-3 cursor-pointer">
              <input type="checkbox" checked={markSponsored} onChange={(e) => setMarkSponsored(e.target.checked)} className="mt-1 h-4 w-4 rounded" />
              <span className="text-sm text-gray-800 dark:text-gray-200">
                Mark as Sponsored
                <span className="block text-xs text-gray-500 dark:text-gray-400">&ldquo;Sponsored&rdquo; label and rel=&quot;sponsored&quot; on outbound links. You can change this later in the editor.</span>
              </span>
            </label>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setConfirmPost(null)} className="px-4 py-2 text-sm rounded-lg border border-gray-300 dark:border-white/10 text-gray-700 dark:text-gray-200">Cancel</button>
              <button
                onClick={() => restore(confirmPost, markSponsored)}
                disabled={busyId === confirmPost._id}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {busyId === confirmPost._id ? "Restoring…" : "Restore"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
