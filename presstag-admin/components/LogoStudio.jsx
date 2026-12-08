'use client';
// Logo tools for Settings > Customization > Branding:
// - trims the empty space around an uploaded logo (done automatically on upload),
// - lets the admin fine-tune the crop on each side,
// - sets the logo size (Small / Medium / Large), which every site template
//   applies to its own header height,
// - takes an optional second logo for light backgrounds (a dark version of a
//   white logo), used by the templates with white or cream headers,
// - previews the result on a light header and on a brand-colour header.
// Everything runs in the browser; the result is saved as a PNG like before.
import React, { useEffect, useRef, useState } from 'react';
import HeaderPreview from './HeaderPreview';

export const LOGO_SIZES = [
  { id: 'small', label: 'Small', scale: 0.8 },
  { id: 'medium', label: 'Medium', scale: 1 },
  { id: 'large', label: 'Large', scale: 1.25 },
];

const MAX_HEIGHT = 240; // px; keeps the saved logo small without losing sharpness

// Decoded pictures are kept, so cropping the same logo again is quick.
const imageCache = new Map();
const loadImage = (src) => {
  if (imageCache.has(src)) return imageCache.get(src);
  const p = new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (e) => { imageCache.delete(src); reject(e); };
    img.src = src;
  });
  if (imageCache.size > 8) imageCache.delete(imageCache.keys().next().value);
  imageCache.set(src, p);
  return p;
};

const isSvg = (src) => /^data:image\/svg/i.test(String(src || '')) || /\.svg(\?|$)/i.test(String(src || ''));

// Finds the box around the visible part of the logo: non-transparent pixels,
// or, for images without transparency, pixels that differ from the corner colour.
export async function findLogoBounds(src) {
  const img = await loadImage(src);
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const { data } = ctx.getImageData(0, 0, w, h);
  const at = (x, y) => (y * w + x) * 4;
  const corner = at(0, 0);
  const hasAlpha = data[corner + 3] < 250 || data[at(w - 1, h - 1) + 3] < 250;
  const [cr, cg, cb] = [data[corner], data[corner + 1], data[corner + 2]];
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = at(x, y);
      const visible = hasAlpha
        ? data[i + 3] > 16
        : Math.abs(data[i] - cr) + Math.abs(data[i + 1] - cg) + Math.abs(data[i + 2] - cb) > 36;
      if (visible) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return { w, h, crop: { top: 0, right: 0, bottom: 0, left: 0 } };
  // A little breathing room: 4% of the logo's own height on every side.
  const pad = Math.round((y1 - y0 + 1) * 0.04);
  const pct = (n, of) => Math.max(0, Math.round((n / of) * 1000) / 10);
  return {
    w, h,
    crop: {
      top: pct(y0 - pad, h),
      bottom: pct(h - 1 - y1 - pad, h),
      left: pct(x0 - pad, w),
      right: pct(w - 1 - x1 - pad, w),
    },
  };
}

// Cuts the given percentages off each side and returns a PNG data URL.
export async function cropLogo(src, crop) {
  const img = await loadImage(src);
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const sx = Math.round((crop.left / 100) * w);
  const sy = Math.round((crop.top / 100) * h);
  const sw = Math.max(1, w - sx - Math.round((crop.right / 100) * w));
  const sh = Math.max(1, h - sy - Math.round((crop.bottom / 100) * h));
  const scale = Math.min(1, MAX_HEIGHT / sh);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(sw * scale));
  canvas.height = Math.max(1, Math.round(sh * scale));
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}

// Trims the empty space around a logo. SVGs and failures come back unchanged.
export async function autoTrimLogo(src) {
  if (!src || isSvg(src)) return src;
  try {
    const { crop } = await findLogoBounds(src);
    if (crop.top + crop.bottom + crop.left + crop.right < 2) return src;
    return await cropLogo(src, crop);
  } catch {
    return src;
  }
}

const SIDES = [['top', 'Top'], ['bottom', 'Bottom'], ['left', 'Left'], ['right', 'Right']];

export default function LogoStudio({ logo, logoLight = '', logoSize = 'medium', onLogoChange, onLogoLightChange, onSizeChange, siteTitle = '', primaryColor = '#006356', isDark = false, templateId = 'classic', navItems = [], displayMode = 'both' }) {
  const lightInput = useRef(null);
  const uploadLight = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => onLogoLightChange(await autoTrimLogo(ev.target?.result));
    reader.readAsDataURL(file);
  };
  // The picture the crop is taken from: the logo as it was when the admin
  // started adjusting, so moving a slider back restores what was cut.
  const [source, setSource] = useState(null);
  const [crop, setCrop] = useState({ top: 0, right: 0, bottom: 0, left: 0 });
  const [busy, setBusy] = useState(false);
  const lastOut = useRef(null);
  const timer = useRef(null);
  const dragToken = useRef(0);
  // While a slider moves, the preview shows the crop straight away (`view`);
  // the cropped PNG is made once the slider rests.
  const [view, setView] = useState(null);
  const svg = isSvg(logo);
  useEffect(() => () => clearTimeout(timer.current), []);

  // A new logo from outside (upload, remove, load) resets the crop tools.
  useEffect(() => {
    if (logo && logo === lastOut.current) return;
    setSource(null);
    setView(null);
    setCrop({ top: 0, right: 0, bottom: 0, left: 0 });
  }, [logo]);

  const apply = async (nextCrop, from) => {
    const base = from || source || logo;
    if (!base) return;
    setBusy(true);
    try {
      const out = await cropLogo(base, nextCrop);
      lastOut.current = out;
      onLogoChange(out);
    } finally {
      setBusy(false);
    }
  };

  const setSide = (side, value) => {
    const base = source || logo;
    if (!source) setSource(logo);
    const next = { ...crop, [side]: Number(value) };
    // Never cut away more than 90% across or down.
    if (next.left + next.right > 90 || next.top + next.bottom > 90) return;
    setCrop(next);
    loadImage(base).then((img) => setView({ src: base, crop: next, w: img.naturalWidth, h: img.naturalHeight })).catch(() => {});
    clearTimeout(timer.current);
    const token = (dragToken.current += 1);
    timer.current = setTimeout(async () => {
      await apply(next, base);
      // Only clear the live view if no newer slider move happened meanwhile.
      if (token === dragToken.current) setView(null);
    }, 300);
  };

  const trim = async () => {
    const base = source || logo;
    if (!base) return;
    if (!source) setSource(logo);
    setBusy(true);
    try {
      const { crop: found } = await findLogoBounds(base);
      setCrop(found);
      await apply(found, base);
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    if (!source) return;
    setCrop({ top: 0, right: 0, bottom: 0, left: 0 });
    lastOut.current = source;
    onLogoChange(source);
  };

  const box = isDark ? 'border-gray-700 bg-gray-800/50 text-gray-300' : 'border-gray-200 bg-white text-gray-700';
  const muted = isDark ? 'text-gray-400' : 'text-gray-500';
  const headerPreview = (
    <div>
      <div className="text-sm font-medium">Header preview</div>
      <p className={`text-xs mt-1 ${muted}`}>The whole header of the chosen site template, with the logo, size, colour and menu set on this page. Save to put it on the site.</p>
      <div className="mt-2">
        <HeaderPreview templateId={templateId} logo={logo} logoView={view} logoLight={logoLight} logoSize={logoSize} displayMode={displayMode} siteTitle={siteTitle} primaryColor={primaryColor} navItems={navItems} />
      </div>
      {logo && !logoLight ? <p className={`text-xs mt-2 ${muted}`}>On light headers the logo sits on a small brand-colour block. Upload a logo for light backgrounds below to show it without the block.</p> : null}
    </div>
  );

  if (!logo) return <div className={`mt-4 rounded-xl border p-4 ${box}`}>{headerPreview}</div>;

  return (
    <div className={`mt-4 rounded-xl border p-4 space-y-5 ${box}`}>
      {headerPreview}

      <div>
        <div className="text-sm font-medium">Logo size in the site header</div>
        <p className={`text-xs mt-1 ${muted}`}>Each site template has its own header height; this makes the logo smaller or larger in all of them.</p>
        <div className="flex flex-wrap gap-4 mt-2">
          {LOGO_SIZES.map((s) => (
            <label key={s.id} className="flex items-center gap-2 cursor-pointer text-sm">
              <input type="radio" name="logoSize" checked={logoSize === s.id} onChange={() => onSizeChange(s.id)} />
              {s.label}
            </label>
          ))}
        </div>
      </div>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-medium">Crop</div>
          {!svg ? (
            <div className="flex gap-2">
              <button type="button" onClick={trim} disabled={busy} className="px-3 py-1.5 text-xs rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50">Trim empty space</button>
              {source ? <button type="button" onClick={reset} disabled={busy} className="px-3 py-1.5 text-xs rounded-lg border border-gray-300 hover:bg-gray-100 disabled:opacity-50">Undo crop</button> : null}
            </div>
          ) : null}
        </div>
        {svg ? (
          <p className={`text-xs mt-1 ${muted}`}>SVG logos are shown as they are; crop them before uploading.</p>
        ) : (
          <>
            <p className={`text-xs mt-1 ${muted}`}>New uploads are trimmed automatically. Fine-tune each side here if needed.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 mt-3">
              {SIDES.map(([side, label]) => (
                <label key={side} className="flex items-center gap-3 text-xs">
                  <span className="w-12">{label}</span>
                  <input type="range" min="0" max="45" step="0.5" value={crop[side]} onChange={(e) => setSide(side, e.target.value)} className="flex-1" aria-label={`Crop ${label.toLowerCase()}`} />
                  <span className="w-10 text-right tabular-nums">{crop[side]}%</span>
                </label>
              ))}
            </div>
          </>
        )}
      </div>

      <div>
        <div className="text-sm font-medium">Logo for light backgrounds (optional)</div>
        <p className={`text-xs mt-1 ${muted}`}>For a white or very light logo: upload a dark version and the templates with white or cream headers use it instead.</p>
        <div className="flex flex-wrap items-center gap-3 mt-2">
          {logoLight ? (
            <span className="inline-flex items-center rounded-lg border border-gray-200 bg-white p-2">
              <img src={logoLight} alt="Logo for light backgrounds" className="h-10 w-auto max-w-[200px] object-contain" />
            </span>
          ) : null}
          <button type="button" onClick={() => lightInput.current?.click()} className="px-3 py-1.5 text-xs rounded-lg bg-blue-600 text-white hover:bg-blue-700">{logoLight ? 'Change' : 'Upload'}</button>
          {logoLight ? <button type="button" onClick={() => onLogoLightChange('')} className="px-3 py-1.5 text-xs rounded-lg bg-red-500/10 text-red-500 border border-red-500/20 hover:bg-red-500/20">Remove</button> : null}
          <input ref={lightInput} type="file" accept="image/*" className="hidden" onChange={uploadLight} />
        </div>
      </div>

    </div>
  );
}
