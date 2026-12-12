"use client";

// Phones only: a bar fixed to the bottom of the screen with Save draft and Publish,
// and a "More" sheet for the rest. It does not hold any save logic of its own:
// it presses the editor's existing desktop buttons (hidden on phones), found by
// their data-pa attribute, so phone and desktop always do exactly the same thing.
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Eye, Link2, MoreHorizontal, Send, Share2, ExternalLink, Globe } from "lucide-react";
import useIsPhone from "../../lib/useIsPhone";
import { publicLinkForId } from "../../lib/publicLink";
import { ActionSheet, copyWithToast } from "./PhoneUI";
import PhoneFormatBar from "./PhoneFormatBar";
import { markSaveAttempt } from "./PhoneDraftGuard";

const KEYS = ["save", "publish", "update", "approval", "preview", "distribute", "status"];

function readButtons() {
  const out = {};
  const root = document.querySelector("[data-phone-actions]");
  if (!root) return out;
  for (const key of KEYS) {
    const el = root.querySelector(`[data-pa="${key}"]`);
    if (el) out[key] = { label: (el.textContent || "").trim(), disabled: Boolean(el.disabled) };
  }
  return out;
}

const SAVES = new Set(["save", "publish", "update", "approval"]);

function press(key, postId) {
  const el = document.querySelector(`[data-phone-actions] [data-pa="${key}"]`);
  if (el && !el.disabled) {
    if (SAVES.has(key)) markSaveAttempt(postId);
    el.click();
  }
}

// postId: saved id or "new"; published: whether the post is live (enables Copy link / View).
export default function PhoneEditorBar({ postId, published }) {
  const isPhone = useIsPhone();
  const [btns, setBtns] = useState({});
  const [moreOpen, setMoreOpen] = useState(false);
  const [typing, setTyping] = useState(false);
  const press_ = (key) => press(key, postId);

  const refresh = useCallback(() => setBtns(readButtons()), []);

  useEffect(() => {
    if (!isPhone) return;
    refresh();
    const root = document.querySelector("[data-phone-actions]");
    const mo = new MutationObserver(refresh);
    mo.observe(root || document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["disabled"] });
    return () => mo.disconnect();
  }, [isPhone, refresh, postId, published]);

  if (!isPhone || typeof document === "undefined") return null;

  const saved = postId && postId !== "new";
  const live = saved && published;

  const openLink = async (copy) => {
    const url = await publicLinkForId(postId).catch(() => "");
    if (!url) {
      copyWithToast("");
      return;
    }
    if (copy) copyWithToast(url);
    else window.open(url, "_blank", "noopener,noreferrer");
  };

  // Main button: Update when the post is live, else Publish, else Send for approval (no publish rights).
  const primaryKey = live && btns.update ? "update" : btns.publish ? "publish" : btns.approval ? "approval" : null;
  const primary = primaryKey ? btns[primaryKey] : null;

  const moreActions = [
    { label: "Preview", icon: Eye, onClick: () => press_("preview"), hidden: !btns.preview },
    { label: "Copy link", icon: Link2, onClick: () => openLink(true), hidden: !live },
    { label: "View on site", icon: ExternalLink, onClick: () => openLink(false), hidden: !live },
    { label: "Push, email & social", icon: Share2, onClick: () => press_("distribute"), hidden: !btns.distribute },
    { label: btns.approval?.label || "Send for approval", icon: Send, onClick: () => press_("approval"), hidden: !btns.approval || primaryKey === "approval" },
    { label: btns.publish?.label || "Publish", icon: Globe, onClick: () => press_("publish"), hidden: !btns.publish || primaryKey === "publish", confirm: "Publish this post now?", confirmLabel: "Publish" },
  ];

  return createPortal(
    <>
      <PhoneFormatBar onActiveChange={setTyping} />
      <div className={`md:hidden fixed inset-x-0 bottom-0 z-40 ${typing ? "hidden" : ""} border-t border-gray-200 dark:border-white/10 bg-white/95 dark:bg-gray-900/95 backdrop-blur px-3 pt-2 pb-[max(8px,env(safe-area-inset-bottom))]`}>
        {btns.status?.label ? (
          <p className="text-[11px] text-gray-500 dark:text-gray-400 text-center -mt-0.5 mb-1.5">{btns.status.label}</p>
        ) : null}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className="w-11 h-11 shrink-0 flex items-center justify-center rounded-xl border border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-200"
            aria-label="More actions"
          >
            <MoreHorizontal size={20} />
          </button>
          {btns.save ? (
            <button
              type="button"
              onClick={() => press_("save")}
              disabled={btns.save.disabled}
              className="flex-1 h-11 rounded-xl bg-gray-100 dark:bg-white/10 text-gray-800 dark:text-gray-100 text-[15px] font-semibold disabled:opacity-50"
            >
              {btns.save.label || "Save draft"}
            </button>
          ) : null}
          {primary ? (
            <button
              type="button"
              onClick={() => press_(primaryKey)}
              disabled={primary.disabled}
              className="flex-1 h-11 rounded-xl bg-blue-600 active:bg-blue-700 text-white text-[15px] font-semibold disabled:opacity-50"
            >
              {primary.label}
            </button>
          ) : null}
        </div>
      </div>
      <ActionSheet open={moreOpen} title="More" actions={moreActions} onClose={() => setMoreOpen(false)} />
    </>,
    document.body
  );
}
