"use client";

// Phones only: the live desk at the top of a live blog's updates. Type, add a photo,
// tap Post. Shows whether every update has reached the website, and if one has not
// (weak signal, offline), says so and keeps retrying until it has.
import { useEffect, useRef, useState } from "react";
import { Camera, Send, X, CheckCircle2, Loader2, AlertTriangle, WifiOff, RotateCw } from "lucide-react";
import MediaImagesSelector from "../../app/media/MediaImagesSelector";

const esc = (s) =>
  String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// Plain text to the same simple HTML the update editor makes: one <p> per paragraph.
export function textToHtml(text) {
  return String(text || "")
    .trim()
    .split(/\n\s*\n/)
    .map((para) => para.trim())
    .filter(Boolean)
    .map((para) => `<p>${esc(para).replace(/\n/g, "<br />")}</p>`)
    .join("");
}

function ago(ts) {
  if (!ts) return "";
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (s < 10) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
}

export default function PhoneLiveDesk({ postId, published, liveStatus, sync, onRetry, onPost }) {
  const key = `pt-live-desk:${postId || "new"}`;
  const [headline, setHeadline] = useState("");
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState(null);
  const [picking, setPicking] = useState(false);
  const [online, setOnline] = useState(true);
  const [, tick] = useState(0);
  const areaRef = useRef(null);
  const loaded = useRef(false);

  // Keep what is being typed on this phone until it is posted.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || "null");
      if (saved) {
        setHeadline(saved.headline || "");
        setText(saved.text || "");
        setPhoto(saved.photo || null);
      }
    } catch {}
    loaded.current = true;
  }, [key]);
  useEffect(() => {
    if (!loaded.current) return;
    try {
      if (headline || text || photo) localStorage.setItem(key, JSON.stringify({ headline, text, photo }));
      else localStorage.removeItem(key);
    } catch {}
  }, [key, headline, text, photo]);

  useEffect(() => {
    const set = () => setOnline(navigator.onLine !== false);
    set();
    window.addEventListener("online", set);
    window.addEventListener("offline", set);
    const t = setInterval(() => tick((n) => n + 1), 30000);
    return () => {
      window.removeEventListener("online", set);
      window.removeEventListener("offline", set);
      clearInterval(t);
    };
  }, []);

  // Grow the box with the text.
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 320)}px`;
  }, [text]);

  const canPost = published && (text.trim() || photo);

  const post = () => {
    if (!canPost) return;
    let html = "";
    if (photo) {
      html += `<img src="${esc(photo.url)}" alt="${esc(photo.alt)}" title="${esc(photo.title)}" />`;
      if (photo.caption) html += `<p><em>${esc(photo.caption)}</em></p>`;
    }
    html += textToHtml(text);
    onPost({ title: headline.trim(), content: html });
    setHeadline("");
    setText("");
    setPhoto(null);
  };

  let status = null;
  if (!published) {
    status = { tone: "gray", icon: AlertTriangle, text: "Publish the live blog once, then updates go live from here." };
  } else if (!online) {
    status = { tone: "amber", icon: WifiOff, text: "You're offline. Updates will be sent when you're back online." };
  } else if (sync.state === "blocked") {
    status = { tone: "red", icon: AlertTriangle, text: `The website refused this update: ${sync.error}`, retry: true };
  } else if (sync.state === "failed") {
    status = { tone: "red", icon: AlertTriangle, text: "Not on the website yet. Retrying…", retry: true };
  } else if (sync.state === "saving") {
    status = { tone: "blue", icon: Loader2, spin: true, text: "Sending to the website…" };
  } else if (sync.state === "saved") {
    status = { tone: "green", icon: CheckCircle2, text: `All updates are on the website · ${ago(sync.at)}` };
  } else if (!online) {
    status = { tone: "amber", icon: WifiOff, text: "You're offline. New updates will wait here until you're back." };
  }
  const tones = {
    gray: "bg-gray-50 text-gray-600 border-gray-200 dark:bg-white/5 dark:text-gray-300 dark:border-white/10",
    amber: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/10 dark:text-amber-200 dark:border-amber-500/30",
    red: "bg-red-50 text-red-700 border-red-200 dark:bg-red-500/10 dark:text-red-200 dark:border-red-500/30",
    blue: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-200 dark:border-blue-500/30",
    green: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-200 dark:border-emerald-500/30",
  };

  return (
    <div className="md:hidden mb-4 scroll-mt-4" data-live-desk>
      {status ? (
        <div className={`mb-3 flex items-center gap-2 rounded-lg border px-3 py-2 text-[13px] ${tones[status.tone]}`} role="status" aria-live="polite">
          <status.icon size={16} className={`shrink-0 ${status.spin ? "animate-spin" : ""}`} />
          <span className="flex-1">{status.text}</span>
          {status.retry ? (
            <button onClick={onRetry} className="shrink-0 flex items-center gap-1 font-semibold underline-offset-2">
              <RotateCw size={14} /> Retry now
            </button>
          ) : null}
        </div>
      ) : null}

      <div className={`rounded-xl border bg-white dark:bg-gray-900 dark:border-white/10 ${published ? "border-gray-200" : "border-gray-200 opacity-60"}`}>
        <div className="flex items-center gap-2 px-3 pt-3">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-bold tracking-wide ${
              liveStatus === "live" ? "bg-red-600 text-white" : "bg-gray-200 text-gray-600 dark:bg-white/10 dark:text-gray-300"
            }`}
          >
            {liveStatus === "live" ? <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" /> : null}
            {liveStatus === "live" ? "LIVE" : liveStatus === "paused" ? "PAUSED" : "NOT LIVE"}
          </span>
          <span className="text-xs text-gray-500">New update</span>
        </div>
        <input
          value={headline}
          onChange={(e) => setHeadline(e.target.value)}
          disabled={!published}
          placeholder="Headline (optional)"
          className="w-full bg-transparent px-3 pt-2 font-semibold text-gray-900 dark:text-white placeholder-gray-400 outline-none"
        />
        <textarea
          ref={areaRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={!published}
          rows={3}
          placeholder="What's happening?"
          className="w-full resize-none bg-transparent px-3 py-2 text-gray-800 dark:text-gray-100 placeholder-gray-400 outline-none"
        />
        {photo ? (
          <div className="relative mx-3 mb-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo.url} alt={photo.alt || ""} className="w-full max-h-56 object-cover rounded-lg" />
            <button
              onClick={() => setPhoto(null)}
              aria-label="Remove photo"
              className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center"
            >
              <X size={16} />
            </button>
          </div>
        ) : null}
        <div className="flex items-center gap-2 border-t border-gray-100 dark:border-white/10 p-2">
          <button
            type="button"
            onClick={() => setPicking(true)}
            disabled={!published}
            className="h-10 px-3 rounded-lg flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-200 active:bg-gray-100 disabled:opacity-50"
          >
            <Camera size={18} /> Photo
          </button>
          <div className="flex-1" />
          <button
            type="button"
            onClick={post}
            disabled={!canPost}
            className="h-10 px-5 rounded-lg flex items-center gap-2 text-sm font-semibold bg-blue-600 text-white disabled:bg-gray-200 disabled:text-gray-400 dark:disabled:bg-white/10"
          >
            <Send size={16} /> Post update
          </button>
        </div>
      </div>

      {picking ? (
        <MediaImagesSelector
          onSelect={(img) => {
            setPhoto({
              url: img.url || img.src,
              alt: img.altText || img.alt || "",
              title: img.title || "",
              caption: img.caption || "",
            });
            setPicking(false);
          }}
          onClose={() => setPicking(false)}
        />
      ) : null}
    </div>
  );
}
