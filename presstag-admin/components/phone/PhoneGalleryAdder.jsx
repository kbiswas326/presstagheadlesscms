"use client";

// Phones only: add many photos to a gallery at once. Pick several from the phone
// (or take one with the camera); each is shrunk, uploaded with progress, and added
// to the gallery in the order picked. A photo that fails to upload can be retried.
import { useRef, useState } from "react";
import { Camera, ImagePlus, RotateCw, X } from "lucide-react";
import { uploadMediaWithProgress } from "../../lib/api";
import { shrinkImage } from "../../lib/shrinkImage";

const fullUrl = (url) => {
  if (!url) return "";
  if (/^https?:/i.test(url)) return url;
  return `${process.env.NEXT_PUBLIC_API_URL_IMG || ""}${url}`;
};

const titleFromFile = (name) =>
  String(name || "")
    .replace(/\.[^.]+$/, "")
    .replace(/[-_]+/g, " ")
    .trim();

export default function PhoneGalleryAdder({ onAdd, galleryTitle = "" }) {
  const [job, setJob] = useState(null); // { done, total, pct }
  const [failed, setFailed] = useState([]); // File[]
  const busy = Boolean(job);
  const pickRef = useRef(null);
  const camRef = useRef(null);

  const run = async (files) => {
    if (!files.length || busy) return;
    setFailed([]);
    const bad = [];
    setJob({ done: 0, total: files.length, pct: 0 });
    for (let i = 0; i < files.length; i++) {
      const original = files[i];
      try {
        const shrunk = await shrinkImage(original).catch(() => null);
        const file = shrunk?.changed ? shrunk.file : original;
        const saved = await uploadMediaWithProgress(
          file,
          { title: galleryTitle || titleFromFile(original.name) },
          (pct) => setJob({ done: i, total: files.length, pct })
        );
        onAdd({
          url: fullUrl(saved.url),
          heading: "",
          caption: "",
          description: "",
          altText: "",
        });
      } catch {
        bad.push(original);
      }
      setJob({ done: i + 1, total: files.length, pct: 0 });
    }
    setJob(null);
    setFailed(bad);
  };

  const onPick = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    run(files);
  };

  return (
    <div className="md:hidden mt-3">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => pickRef.current?.click()}
          className="h-12 rounded-xl bg-blue-600 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
        >
          <ImagePlus size={18} /> Add photos
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => camRef.current?.click()}
          className="h-12 rounded-xl border border-gray-300 dark:border-white/15 text-sm font-semibold text-gray-800 dark:text-gray-100 flex items-center justify-center gap-2 disabled:opacity-60"
        >
          <Camera size={18} /> Take photo
        </button>
      </div>
      <input ref={pickRef} type="file" accept="image/*" multiple hidden onChange={onPick} />
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={onPick} />

      {job ? (
        <div className="mt-3" aria-live="polite">
          <div className="h-2 rounded-full bg-gray-100 dark:bg-white/10 overflow-hidden">
            <div
              className="h-full bg-blue-600 transition-all"
              style={{ width: `${Math.round(((job.done + job.pct / 100) / job.total) * 100)}%` }}
            />
          </div>
          <p className="mt-1 text-xs text-gray-500">
            Uploading photo {Math.min(job.done + 1, job.total)} of {job.total}… Keep this page open.
          </p>
        </div>
      ) : null}

      {failed.length ? (
        <div className="mt-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 dark:bg-red-500/10 dark:border-red-500/30 px-3 py-2 text-[13px] text-red-700 dark:text-red-200" role="status">
          <span className="flex-1">
            {failed.length === 1 ? "1 photo didn't upload." : `${failed.length} photos didn't upload.`}
          </span>
          <button type="button" onClick={() => run(failed)} className="flex items-center gap-1 font-semibold">
            <RotateCw size={14} /> Retry
          </button>
          <button type="button" onClick={() => setFailed([])} aria-label="Dismiss" className="w-7 h-7 flex items-center justify-center">
            <X size={14} />
          </button>
        </div>
      ) : null}
    </div>
  );
}
