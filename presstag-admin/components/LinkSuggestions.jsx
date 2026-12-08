'use client';
// Tag and internal-link suggestions for the article and video editors.
// It looks for this site's tag names in the title and text. A name that is
// not yet a tag of the post can be added with one click. Each name found can
// be linked to its tag page or to an article about it: "OK" puts the link on
// the first place the name appears in the text, "Copy" copies the address.
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Copy, Link2, Plus, Tag } from 'lucide-react';
import {
  absoluteUrl, copyText, findTagMentions, isPhraseLinked, linkPhraseInHtml, postPath,
  searchPosts, stripHtml, tagPath, useSiteLinks,
} from '../lib/linkTools';

const MAX_TAGS = 12;
const MAX_LINKS = 12;

export default function LinkSuggestions({ title = '', content = '', setContent, tags = [], availableTags = [], onAddTag, onAddReadAlso, readAlsoIds = [], postId, isDark }) {
  const cfg = useSiteLinks();
  const deferredContent = useDeferredValue(content);
  const deferredTitle = useDeferredValue(title);
  const [open, setOpen] = useState(null); // phrase whose articles are shown
  const [articles, setArticles] = useState({}); // tag id -> posts | 'loading'
  const [flash, setFlash] = useState('');

  const mentions = useMemo(
    () => findTagMentions(`${deferredTitle}\n${stripHtml(deferredContent)}`, availableTags),
    [deferredTitle, deferredContent, availableTags],
  );
  const tagSet = useMemo(() => new Set((Array.isArray(tags) ? tags : []).map(String)), [tags]);
  const newTags = mentions.filter((m) => !tagSet.has(String(m.tag._id))).slice(0, MAX_TAGS);
  // Only names that appear in the text itself can be linked.
  const bodyText = useMemo(() => stripHtml(deferredContent), [deferredContent]);
  const linkable = useMemo(
    () => findTagMentions(bodyText, availableTags).slice(0, MAX_LINKS),
    [bodyText, availableTags],
  );

  useEffect(() => {
    if (!flash) return undefined;
    const t = setTimeout(() => setFlash(''), 2200);
    return () => clearTimeout(t);
  }, [flash]);

  const loadArticles = async (tag) => {
    const id = String(tag._id);
    if (articles[id]) return;
    setArticles((a) => ({ ...a, [id]: 'loading' }));
    try {
      const list = await searchPosts({ tag: id, limit: 4 });
      setArticles((a) => ({ ...a, [id]: list.filter((p) => String(p._id) !== String(postId)).slice(0, 3) }));
    } catch {
      setArticles((a) => ({ ...a, [id]: [] }));
    }
  };

  const linkIt = (phrase, href) => {
    const next = linkPhraseInHtml(content, phrase, href);
    if (next) { setContent(next); setFlash(`Linked "${phrase}"`); }
    else setFlash(`"${phrase}" is only in a heading, caption, quote or link, so it was not linked`);
  };
  const copyIt = async (path) => {
    const ok = await copyText(absoluteUrl(path, cfg));
    setFlash(ok ? 'Link copied' : 'Could not copy the link');
  };

  const muted = isDark ? 'text-gray-400' : 'text-gray-500';
  const strong = isDark ? 'text-white' : 'text-gray-900';
  const card = `rounded-2xl border p-3 ${isDark ? 'border-gray-700/70 bg-gray-800/60' : 'border-slate-200 bg-white/80'}`;
  const btn = `inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs ${isDark ? 'border-gray-600 text-gray-200 hover:bg-gray-700' : 'border-gray-200 text-gray-700 hover:bg-gray-50'}`;
  const okBtn = 'inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-0.5 text-xs font-medium text-white hover:bg-emerald-700';

  return (
    <div className="mt-6 space-y-4">
      <div>
        <h3 className={`mb-1 flex items-center gap-2 font-medium ${strong}`}><Tag size={16} />Tag suggestions</h3>
        <p className={`mb-3 text-xs ${muted}`}>Tags of this site whose names appear in the title or text.</p>
        {newTags.length ? (
          <div className="flex flex-wrap gap-2">
            {newTags.map((m) => (
              <button key={m.tag._id} type="button" onClick={() => onAddTag?.(m.tag._id)} className={`${btn} rounded-full px-3 py-1`} title={`Mentioned ${m.count} time${m.count === 1 ? '' : 's'}`}>
                <Plus size={12} />{m.tag.name}<span className={muted}>{m.count > 1 ? ` ${m.count}×` : ''}</span>
              </button>
            ))}
            {newTags.length > 1 ? (
              <button type="button" onClick={() => newTags.forEach((m) => onAddTag?.(m.tag._id))} className={`${okBtn} rounded-full px-3 py-1`}>Add all</button>
            ) : null}
          </div>
        ) : (
          <p className={`text-xs ${muted}`}>{mentions.length ? 'All matching tags are added.' : 'No tag names found in the text yet.'}</p>
        )}
      </div>

      <div>
        <h3 className={`mb-1 flex items-center gap-2 font-medium ${strong}`}><Link2 size={16} />Internal link suggestions</h3>
        <p className={`mb-3 text-xs ${muted}`}>
          Names in the text that have a page on this site. OK links the first place the name appears (not in headings, captions, quotes or existing links).
        </p>
        {flash ? <div className="mb-2 rounded-md bg-emerald-50 px-3 py-1.5 text-xs text-emerald-800">{flash}</div> : null}
        {linkable.length ? (
          <ul className="space-y-2">
            {linkable.map((m) => {
              const phrase = m.tag.name;
              const linked = isPhraseLinked(content, phrase);
              const tPath = tagPath(m.tag, cfg);
              const id = String(m.tag._id);
              const isOpen = open === id;
              const list = articles[id];
              return (
                <li key={id} className={card}>
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" onClick={() => { setOpen(isOpen ? null : id); if (!isOpen) loadArticles(m.tag); }} className={`flex min-w-0 flex-1 items-center gap-1 text-left text-sm font-medium ${strong}`}>
                      {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      <span className="truncate">{phrase}</span>
                      <span className={`text-xs font-normal ${muted}`}>{m.count}×</span>
                    </button>
                    {linked ? (
                      <span className="inline-flex items-center gap-1 text-xs text-emerald-600"><Check size={12} />Linked</span>
                    ) : tPath ? (
                      <>
                        <button type="button" onClick={() => linkIt(phrase, tPath)} className={okBtn} title={`Link to ${tPath}`}>OK</button>
                        <button type="button" onClick={() => copyIt(tPath)} className={btn} title="Copy the tag page link"><Copy size={12} />Copy</button>
                      </>
                    ) : null}
                  </div>
                  {!linked && tPath ? <div className={`mt-1 truncate pl-5 text-xs ${muted}`}>Tag page: {tPath}</div> : null}
                  {isOpen ? (
                    <div className="mt-2 space-y-2 pl-5">
                      <div className={`text-xs font-semibold uppercase tracking-wide ${muted}`}>Or link an article about it</div>
                      {list === 'loading' ? <div className={`text-xs ${muted}`}>Loading...</div> : null}
                      {Array.isArray(list) && !list.length ? <div className={`text-xs ${muted}`}>No other articles with this tag.</div> : null}
                      {Array.isArray(list) ? list.map((p) => {
                        const path = postPath(p, cfg);
                        const inReadAlso = readAlsoIds.map(String).includes(String(p._id));
                        return (
                          <div key={p._id} className="text-xs">
                            <div className={`line-clamp-2 ${isDark ? 'text-gray-200' : 'text-gray-800'}`}>{p.title}</div>
                            <div className="mt-1 flex flex-wrap gap-1">
                              {!linked ? <button type="button" onClick={() => linkIt(phrase, path)} className={okBtn}>OK</button> : null}
                              <button type="button" onClick={() => copyIt(path)} className={btn}><Copy size={12} />Copy</button>
                              {onAddReadAlso ? (
                                <button type="button" disabled={inReadAlso} onClick={() => { onAddReadAlso(p); setFlash('Added to Read Also (see Properties)'); }} className={`${btn} disabled:opacity-40`}>
                                  <Plus size={12} />{inReadAlso ? 'In Read Also' : 'Read Also'}
                                </button>
                              ) : null}
                            </div>
                          </div>
                        );
                      }) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className={`text-xs ${muted}`}>No names with a page on this site found in the text yet.</p>
        )}
      </div>
    </div>
  );
}
