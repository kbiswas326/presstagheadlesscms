"use client";

// Phone-only building blocks (shown below 768px). Desktop never renders these.
import { useEffect, useState } from "react";
import { MoreHorizontal, X } from "lucide-react";
import toast from "react-hot-toast";
import SponsoredBadge from '../SponsoredBadge';

// Copy text and say so: phones give no other sign that a copy worked.
export async function copyWithToast(text, okMessage = "Link copied") {
  const value = String(text || "");
  if (!value) {
    toast.error("No link to copy yet");
    return false;
  }
  try {
    await navigator.clipboard.writeText(value);
    toast.success(okMessage);
    return true;
  } catch {
    // Older iOS: fall back to a hidden textarea.
    try {
      const ta = document.createElement("textarea");
      ta.value = value;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      if (ok) {
        toast.success(okMessage);
        return true;
      }
    } catch {}
    toast.error("Could not copy. Long-press to copy: " + value, { duration: 6000 });
    return false;
  }
}

const TONES = {
  default: "text-gray-800 dark:text-gray-100",
  primary: "text-blue-600 dark:text-blue-400 font-semibold",
  warn: "text-amber-700 dark:text-amber-400",
  danger: "text-red-600 dark:text-red-400",
};

// Bottom sheet with a list of actions: [{ label, icon, onClick, tone, confirm, hidden }]
// An action with `confirm` asks once more inside the sheet before running.
export function ActionSheet({ open, title, subtitle, actions = [], onClose }) {
  const [confirming, setConfirming] = useState(null);
  useEffect(() => {
    if (!open) setConfirming(null);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose?.();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  const list = actions.filter((a) => a && !a.hidden);

  const run = async (a) => {
    if (a.confirm && confirming !== a) {
      setConfirming(a);
      return;
    }
    onClose?.();
    await a.onClick?.();
  };

  return (
    <div className="md:hidden fixed inset-0 z-[60]" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="absolute inset-x-0 bottom-0 bg-white dark:bg-gray-900 rounded-t-2xl shadow-2xl pb-[max(12px,env(safe-area-inset-bottom))] max-h-[85dvh] overflow-y-auto">
        <div className="w-10 h-1 rounded-full bg-gray-300 dark:bg-gray-700 mx-auto mt-2.5 mb-1" />
        <div className="flex items-start gap-3 px-4 pt-2 pb-3 border-b border-gray-100 dark:border-white/10">
          <div className="flex-1 min-w-0">
            {title ? <p className="text-[15px] font-semibold text-gray-900 dark:text-white line-clamp-2">{title}</p> : null}
            {subtitle ? <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{subtitle}</p> : null}
          </div>
          <button onClick={onClose} className="w-9 h-9 -mr-1 flex items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 dark:hover:bg-white/10" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        {confirming ? (
          <div className="p-4">
            <p className="text-[15px] text-gray-800 dark:text-gray-100 mb-4">{confirming.confirm}</p>
            <div className="grid grid-cols-2 gap-3">
              <button onClick={() => setConfirming(null)} className="h-12 rounded-xl bg-gray-100 dark:bg-white/10 text-gray-800 dark:text-gray-100 font-medium">
                Cancel
              </button>
              <button
                onClick={() => run(confirming)}
                className={`h-12 rounded-xl text-white font-semibold ${confirming.tone === "danger" ? "bg-red-600" : "bg-blue-600"}`}
              >
                {confirming.confirmLabel || confirming.label}
              </button>
            </div>
          </div>
        ) : (
          <ul className="py-1">
            {list.map((a) => (
              <li key={a.label}>
                <button
                  onClick={() => run(a)}
                  disabled={a.disabled}
                  className={`w-full flex items-center gap-3 px-4 h-[52px] text-left text-[15px] active:bg-gray-100 dark:active:bg-white/10 disabled:opacity-40 ${TONES[a.tone || "default"]}`}
                >
                  {a.icon ? <a.icon size={19} className="shrink-0 opacity-80" /> : null}
                  <span>{a.label}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// Card list of posts for phones. `meta(post)` returns small text; `badge(post)` a small element.
export function PhonePostList({ posts = [], onOpen, getActions, meta, badge, emptyText = "No posts", sheetSubtitle }) {
  const [active, setActive] = useState(null);
  return (
    <div className="md:hidden">
      {posts.length === 0 ? (
        <p className="text-center py-10 text-sm text-gray-500 dark:text-gray-400">{emptyText}</p>
      ) : (
        <ul className="divide-y divide-gray-100 dark:divide-white/[0.06]">
          {posts.map((post) => (
            <li key={post._id || post.id} className="flex items-stretch">
              <button onClick={() => onOpen?.(post)} className="flex-1 min-w-0 text-left px-4 py-3 active:bg-gray-50 dark:active:bg-white/[0.04]">
                <span className="block text-[15px] leading-snug font-medium text-gray-900 dark:text-white line-clamp-3">
                  {post.title || "Untitled"}
                </span>
                <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500 dark:text-gray-400">
                  <SponsoredBadge post={post} />
                  {badge ? badge(post) : null}
                  {meta ? <span>{meta(post)}</span> : null}
                </span>
              </button>
              {getActions ? (
                <button
                  onClick={() => setActive(post)}
                  className="w-12 shrink-0 flex items-center justify-center text-gray-500 dark:text-gray-400 active:bg-gray-100 dark:active:bg-white/10"
                  aria-label="Actions"
                >
                  <MoreHorizontal size={20} />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <ActionSheet
        open={Boolean(active)}
        title={active?.title || "Untitled"}
        subtitle={active && sheetSubtitle ? sheetSubtitle(active) : undefined}
        actions={active && getActions ? getActions(active) : []}
        onClose={() => setActive(null)}
      />
    </div>
  );
}

export function phoneDate(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}
