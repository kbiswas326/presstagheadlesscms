"use client";

// Phones only: keeps a copy of what you are writing in this phone's storage every
// few seconds. Phone browsers often reload a tab after you switch to the camera or
// another app; when that happens, the editor offers to bring the writing back.
// Nothing is sent anywhere: the copy stays on the phone until you save.
import { useEffect, useRef, useState } from "react";
import { RotateCcw, X } from "lucide-react";
import useIsPhone from "../../lib/useIsPhone";
import { posts as postsAPI } from "../../lib/api";

const PREFIX = "pt-phone-draft:";
const MAX_AGE_MS = 3 * 24 * 3600 * 1000;

export function draftKeyFor(postId) {
  if (typeof window === "undefined") return "";
  const m = window.location.pathname.match(/^\/posts\/([^/]+)\/edit/);
  return `${PREFIX}${m ? m[1] : "post"}:${postId || "new"}`;
}

function read(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

// Called when Save, Publish, Update or Send for approval is pressed on a phone.
export function markSaveAttempt(postId) {
  const key = draftKeyFor(postId);
  const cur = read(key);
  if (cur) write(key, { ...cur, saveAttemptAt: Date.now() });
  else write(key, { at: 0, saveAttemptAt: Date.now(), data: null });
}

const hasText = (v) => {
  if (v == null) return false;
  if (typeof v === "string") return v.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim().length > 0;
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === "object") return Object.values(v).some(hasText);
  return Boolean(v);
};

// data: plain object of the editor's text fields. apply(data): puts them back.
export default function PhoneDraftGuard({ postId, data, apply, label = "writing" }) {
  const isPhone = useIsPhone();
  const key = draftKeyFor(postId);
  const stash = useRef(undefined); // the copy found when the page opened
  const serverAt = useRef(null);
  const [offer, setOffer] = useState(null);
  const decided = useRef(false);
  const [, setTick] = useState(0);
  const json = JSON.stringify(data ?? null);

  // On open: remember any earlier copy, and when the saved post was last changed.
  useEffect(() => {
    if (!isPhone || !key) return;
    stash.current = read(key);
    decided.current = false;
    setOffer(null);
    if (postId && postId !== "new") {
      postsAPI
        .getById(postId)
        .then((p) => {
          const t = Date.parse(p?.updatedAt || "");
          serverAt.current = Number.isFinite(t) ? t : 0;
          setTick((n) => n + 1);
        })
        .catch(() => {
          serverAt.current = 0;
          setTick((n) => n + 1);
        });
    } else {
      serverAt.current = 0;
      setTick((n) => n + 1);
    }
  }, [isPhone, key, postId]);

  // Decide once whether to offer the earlier copy back (runs each render until decided).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!isPhone || decided.current || serverAt.current === null) return;
    const s = stash.current;
    if (!s || !s.data || !hasText(s.data)) {
      decided.current = true;
      return;
    }
    const tooOld = Date.now() - (s.at || 0) > MAX_AGE_MS;
    const savedSince = (s.saveAttemptAt || 0) >= (s.at || 0) || (serverAt.current && serverAt.current >= (s.at || 0));
    if (tooOld || savedSince) {
      decided.current = true;
      return;
    }
    // Wait until the editor has filled in the saved post (title arrives with it).
    const editorLoaded = postId === "new" || hasText(data?.title) || hasText(data?.content);
    if (!editorLoaded) return;
    decided.current = true;
    if (JSON.stringify(s.data) !== json) setOffer(s);
  });

  // Keep a copy every few seconds while the text changes.
  useEffect(() => {
    if (!isPhone || !key || !hasText(data)) return;
    const t = setTimeout(() => {
      const cur = read(key) || {};
      write(key, { ...cur, at: Date.now(), data });
    }, 2500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPhone, key, json]);

  if (!isPhone || !offer) return null;

  const when = new Date(offer.at).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

  return (
    <div className="md:hidden mb-3 rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-500/10 dark:border-amber-500/30 p-3">
      <div className="flex items-start gap-2">
        <p className="flex-1 text-sm text-amber-900 dark:text-amber-200">
          This phone kept unsaved {label} from {when}. Bring it back?
        </p>
        <button onClick={() => setOffer(null)} className="w-8 h-8 -m-1 flex items-center justify-center text-amber-700" aria-label="Dismiss">
          <X size={16} />
        </button>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button
          onClick={() => {
            apply(offer.data);
            setOffer(null);
          }}
          className="h-10 rounded-lg bg-amber-600 text-white text-sm font-semibold flex items-center justify-center gap-1.5"
        >
          <RotateCcw size={15} /> Restore
        </button>
        <button
          onClick={() => {
            const cur = read(key) || {};
            write(key, { ...cur, at: Date.now(), data, saveAttemptAt: Date.now() });
            setOffer(null);
          }}
          className="h-10 rounded-lg border border-amber-300 text-amber-900 dark:text-amber-200 text-sm font-medium"
        >
          Discard
        </button>
      </div>
    </div>
  );
}
