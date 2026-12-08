'use client';
// Properties > Read Also: pick other posts of this site to show as a preview
// box (picture, title, summary) inside the article, after a chosen paragraph.
// Links with the same paragraph number show together in one box.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Search, X } from 'lucide-react';
import { imageOf, paragraphCount, searchPosts, toReadAlsoItem } from '../lib/linkTools';

const MAX_ITEMS = 10;

export function nextParagraphFor(list) {
  const items = Array.isArray(list) ? list : [];
  if (!items.length) return 2;
  return Math.min(200, Math.max(...items.map((i) => Number(i.afterParagraph) || 2)) + 1);
}

export default function ReadAlsoPicker({ value, onChange, isDark, postId, tags = [], content = '' }) {
  const items = Array.isArray(value) ? value : [];
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [suggested, setSuggested] = useState([]);
  const timer = useRef(null);
  const paras = paragraphCount(content);

  const takenIds = useMemo(() => new Set([String(postId || ''), ...items.map((i) => String(i?.post?._id || ''))]), [items, postId]);

  // Search as the editor types.
  useEffect(() => {
    clearTimeout(timer.current);
    const q = query.trim();
    if (q.length < 2) { setResults([]); setSearching(false); return undefined; }
    setSearching(true);
    timer.current = setTimeout(async () => {
      try { setResults(await searchPosts({ search: q, limit: 8 })); } catch { setResults([]); }
      setSearching(false);
    }, 350);
    return () => clearTimeout(timer.current);
  }, [query]);

  // Suggestions: recent posts that share this post's tags, most shared first.
  const tagKey = (Array.isArray(tags) ? tags : []).slice(0, 3).join(',');
  useEffect(() => {
    if (!tagKey) { setSuggested([]); return undefined; }
    let cancelled = false;
    (async () => {
      const lists = await Promise.all(tagKey.split(',').map((t) => searchPosts({ tag: t, limit: 6 }).catch(() => [])));
      const score = new Map();
      lists.flat().forEach((p) => {
        const id = String(p._id);
        const prev = score.get(id);
        score.set(id, { post: p, n: (prev?.n || 0) + 1 });
      });
      const sorted = [...score.values()]
        .sort((a, b) => (b.n - a.n) || (new Date(b.post.publishedAt || 0) - new Date(a.post.publishedAt || 0)))
        .map((s) => s.post);
      if (!cancelled) setSuggested(sorted);
    })();
    return () => { cancelled = true; };
  }, [tagKey]);

  const add = (post) => {
    if (!post || takenIds.has(String(post._id)) || items.length >= MAX_ITEMS) return;
    onChange([...items, toReadAlsoItem(post, nextParagraphFor(items))]);
    setQuery('');
    setResults([]);
  };
  const remove = (idx) => onChange(items.filter((_, i) => i !== idx));
  const setAfter = (idx, n) => onChange(items.map((it, i) => (i === idx ? { ...it, afterParagraph: n } : it)));
  const move = (idx, dir) => {
    const j = idx + dir;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[idx], next[j]] = [next[j], next[idx]];
    onChange(next);
  };

  const box = isDark ? 'bg-gray-700 border-gray-600 text-white' : 'bg-white border-gray-200 text-gray-900';
  const muted = isDark ? 'text-gray-400' : 'text-gray-500';
  const row = `flex items-center gap-3 rounded-lg border p-2 ${isDark ? 'border-gray-600 bg-gray-800/60' : 'border-gray-100 bg-gray-50'}`;
  const suggestions = suggested.filter((p) => !takenIds.has(String(p._id))).slice(0, 5);

  const Thumb = ({ post }) => {
    const src = imageOf(post);
    return src ? <img src={src} alt="" className="h-10 w-16 flex-none rounded object-cover" loading="lazy" /> : <span className={`h-10 w-16 flex-none rounded ${isDark ? 'bg-gray-600' : 'bg-gray-200'}`} />;
  };

  return (
    <div>
      <label className={`text-sm font-medium ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>Read Also</label>
      <p className={`mt-1 text-xs ${muted}`}>
        Shows a preview (picture, title and summary) of another article inside this one, after the paragraph you choose.
        Links with the same paragraph number show together.{paras ? ` This article has ${paras} paragraph${paras === 1 ? '' : 's'}.` : ''}
      </p>

      {items.length ? (
        <ul className="mt-3 space-y-2">
          {items.map((it, idx) => (
            <li key={`${it.post?._id}-${idx}`} className={row}>
              <Thumb post={{ featuredImage: it.post?.image }} />
              <div className="min-w-0 flex-1">
                <div className={`truncate text-sm font-medium ${isDark ? 'text-white' : 'text-gray-900'}`}>{it.post?.title}</div>
                <div className={`mt-1 flex items-center gap-2 text-xs ${muted}`}>
                  <span>After paragraph</span>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={it.afterParagraph}
                    onChange={(e) => setAfter(idx, Math.max(1, Math.min(200, parseInt(e.target.value, 10) || 1)))}
                    className={`w-16 rounded border px-2 py-0.5 ${box}`}
                    aria-label="After paragraph number"
                  />
                  {paras && it.afterParagraph > paras ? <span className="text-amber-600">shows at the end</span> : null}
                </div>
              </div>
              <div className="flex flex-none items-center gap-1">
                <button type="button" onClick={() => move(idx, -1)} disabled={idx === 0} className={`rounded p-1 disabled:opacity-30 ${muted}`} aria-label="Move up"><ArrowUp size={14} /></button>
                <button type="button" onClick={() => move(idx, 1)} disabled={idx === items.length - 1} className={`rounded p-1 disabled:opacity-30 ${muted}`} aria-label="Move down"><ArrowDown size={14} /></button>
                <button type="button" onClick={() => remove(idx)} className="rounded p-1 text-red-500 hover:bg-red-50" aria-label="Remove"><X size={16} /></button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {items.length < MAX_ITEMS ? (
        <div className="relative mt-3">
          <Search size={14} className={`pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 ${muted}`} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search this site's articles by title..."
            className={`w-full rounded-lg border py-2 pl-8 pr-3 text-sm ${box}`}
          />
          {query.trim().length >= 2 ? (
            <div className={`absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border shadow-lg ${box}`}>
              {searching ? <div className={`p-3 text-sm ${muted}`}>Searching...</div> : null}
              {!searching && !results.length ? <div className={`p-3 text-sm ${muted}`}>No articles found</div> : null}
              {!searching && results.map((p) => {
                const taken = takenIds.has(String(p._id));
                return (
                  <button key={p._id} type="button" disabled={taken} onClick={() => add(p)} className={`flex w-full items-center gap-3 p-2 text-left text-sm disabled:opacity-40 ${isDark ? 'hover:bg-gray-600' : 'hover:bg-gray-50'}`}>
                    <Thumb post={p} />
                    <span className="line-clamp-2">{p.title}</span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}

      {suggestions.length && items.length < MAX_ITEMS ? (
        <div className="mt-4">
          <div className={`mb-2 text-xs font-semibold uppercase tracking-wide ${muted}`}>Suggested from this article&apos;s tags</div>
          <ul className="space-y-2">
            {suggestions.map((p) => (
              <li key={p._id} className={row}>
                <Thumb post={p} />
                <span className={`min-w-0 flex-1 line-clamp-2 text-sm ${isDark ? 'text-gray-200' : 'text-gray-800'}`}>{p.title}</span>
                <button type="button" onClick={() => add(p)} className="inline-flex flex-none items-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-xs font-medium text-white hover:bg-emerald-700"><Plus size={12} />Add</button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
