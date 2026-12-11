/// components/TopSearch.jsx | Search box in the top bar. Finds posts of every status by title (the same
/// search the post lists use) and opens the chosen one in its editor. Ctrl+K or "/" jumps to it.
"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Loader2 } from "lucide-react";
import { posts as postsApi } from "../lib/api";
import { getEditPath } from "../utils/getEditPath";

const STATUS_STYLE = {
  published: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400",
  pending: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400",
  draft: "bg-gray-100 text-gray-600 dark:bg-white/[0.06] dark:text-gray-300",
};

const formatDate = (post) => {
  const raw = post.publishedAt || post.published_at_datetime || post.updatedAt || post.createdAt;
  const d = raw ? new Date(raw) : null;
  return d && !Number.isNaN(d.getTime())
    ? d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
    : "";
};

export default function TopSearch({ theme, isDark }) {
  const router = useRouter();
  const inputRef = useRef(null);
  const boxRef = useRef(null);
  const requestId = useRef(0);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  // Ctrl+K / Cmd+K anywhere, or "/" when not typing in a field, focuses the search.
  useEffect(() => {
    const onKey = (e) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || "") || e.target?.isContentEditable;
      if ((e.key === "k" && (e.ctrlKey || e.metaKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Close when clicking outside.
  useEffect(() => {
    const onDown = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  // Search after a short pause; only the newest answer is shown.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      requestId.current += 1;
      setResults([]);
      setLoading(false);
      setError("");
      return;
    }
    const id = ++requestId.current;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const data = await postsApi.getByStatus("All", { page: 1, limit: 8, search: q, lite: true });
        if (id !== requestId.current) return;
        if (data?.error) throw new Error(data.error);
        const list = Array.isArray(data) ? data : data?.posts || [];
        setResults(list);
        setError("");
        setActive(0);
      } catch (err) {
        if (id !== requestId.current) return;
        setResults([]);
        setError("Search failed. Try again.");
      } finally {
        if (id === requestId.current) setLoading(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [query]);

  const openPost = (post) => {
    const path = getEditPath(post);
    if (!path) return;
    setOpen(false);
    setQuery("");
    inputRef.current?.blur();
    router.push(path);
  };

  const onKeyDown = (e) => {
    if (e.key === "Escape") {
      setOpen(false);
      inputRef.current?.blur();
    } else if (e.key === "ArrowDown" && results.length) {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % results.length);
    } else if (e.key === "ArrowUp" && results.length) {
      e.preventDefault();
      setActive((i) => (i - 1 + results.length) % results.length);
    } else if (e.key === "Enter" && results[active]) {
      e.preventDefault();
      openPost(results[active]);
    }
  };

  const q = query.trim();
  const showPanel = open && q.length >= 2;

  return (
    <div className="relative w-full" ref={boxRef}>
      {loading ? (
        <Loader2 size={16} className={`absolute left-3 top-1/2 -translate-y-1/2 animate-spin ${theme.iconColor}`} />
      ) : (
        <Search size={16} className={`absolute left-3 top-1/2 -translate-y-1/2 ${theme.iconColor}`} />
      )}
      <input
        ref={inputRef}
        type="search"
        value={query}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder="Search posts by title..."
        aria-label="Search posts by title"
        role="combobox"
        aria-expanded={showPanel}
        aria-controls="top-search-results"
        autoComplete="off"
        className={`w-full pl-9 pr-16 max-md:pr-3 h-9 max-md:h-10 ${theme.inputBg} border ${theme.inputBorder} ${theme.inputText} ${theme.inputPlaceholder} rounded-lg text-sm focus:outline-none focus:ring-4 focus:ring-blue-500/10 transition-colors [&::-webkit-search-cancel-button]:hidden`}
      />
      <kbd className={`hidden md:flex absolute right-2.5 top-1/2 -translate-y-1/2 items-center px-1.5 h-5 rounded border text-[11px] font-medium pointer-events-none ${isDark ? "border-white/10 text-gray-500" : "border-gray-200 text-gray-400 bg-white"}`}>
        Ctrl K
      </kbd>

      {showPanel && (
        <div
          id="top-search-results"
          role="listbox"
          className={`absolute left-0 right-0 mt-2 ${theme.dropdownBg} border ${theme.border} rounded-xl shadow-lg z-50 overflow-hidden`}
        >
          {error ? (
            <p className="px-4 py-3 text-sm text-red-600 dark:text-red-400">{error}</p>
          ) : results.length === 0 ? (
            <p className={`px-4 py-3 text-sm ${isDark ? "text-gray-400" : "text-gray-500"}`}>
              {loading ? "Searching..." : `No posts with "${q}" in the title.`}
            </p>
          ) : (
            <ul className="p-1.5 max-h-96 overflow-y-auto">
              {results.map((post, i) => {
                const status = String(post.status || "").toLowerCase();
                return (
                  <li key={post._id || i} role="option" aria-selected={i === active}>
                    <button
                      type="button"
                      onMouseEnter={() => setActive(i)}
                      onClick={() => openPost(post)}
                      className={`w-full text-left px-3 py-2 rounded-lg flex items-center gap-3 ${
                        i === active ? (isDark ? "bg-white/[0.06]" : "bg-gray-100") : ""
                      }`}
                    >
                      <span className="flex-1 min-w-0">
                        <span className={`block text-sm font-medium truncate ${isDark ? "text-white" : "text-gray-900"}`}>
                          {post.title || "Untitled"}
                        </span>
                        <span className={`block text-xs mt-0.5 ${isDark ? "text-gray-400" : "text-gray-500"}`}>
                          {[post.type, formatDate(post)].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      {status && (
                        <span className={`px-2 py-0.5 rounded-md text-xs font-medium capitalize ${STATUS_STYLE[status] || STATUS_STYLE.draft}`}>
                          {status}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
