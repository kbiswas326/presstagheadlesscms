// Phones: shrink a photo before upload. A phone camera photo is often 3-12 MB and
// 4000+ px wide; the website never shows it wider than about 2000 px. Shrinking on
// the phone makes uploads on mobile data far faster. Desktop uploads are not touched.

const MAX_EDGE = 2000;
const QUALITY = 0.85;
const SKIP_BELOW_BYTES = 600 * 1024; // small files go up as they are

function baseName(name) {
  const n = String(name || "photo");
  const i = n.lastIndexOf(".");
  return (i > 0 ? n.slice(0, i) : n) || "photo";
}

async function decode(file) {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {}
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

// Returns { file, before, after, width, height, changed }.
export async function shrinkImage(file) {
  const before = file?.size || 0;
  const same = { file, before, after: before, changed: false };
  if (!file || !/^image\/(jpeg|jpg|png|webp|heic|heif)$/i.test(file.type || "")) return same;

  let bmp;
  try {
    bmp = await decode(file);
  } catch {
    return same;
  }
  const w0 = bmp.width || bmp.naturalWidth;
  const h0 = bmp.height || bmp.naturalHeight;
  if (!w0 || !h0) return same;
  const scale = Math.min(1, MAX_EDGE / Math.max(w0, h0));
  if (scale === 1 && before < SKIP_BELOW_BYTES) return same;

  const w = Math.round(w0 * scale);
  const h = Math.round(h0 * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  // PNGs may be see-through (logos); keep them PNG-like with WebP. Photos become JPEG.
  const keepAlpha = /png|webp/i.test(file.type);
  if (!keepAlpha) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(bmp, 0, 0, w, h);
  try { bmp.close?.(); } catch {}

  const type = keepAlpha ? "image/webp" : "image/jpeg";
  const blob = await new Promise((res) => canvas.toBlob(res, type, QUALITY));
  if (!blob || blob.size >= before) return { ...same, width: w0, height: h0 };
  const ext = type === "image/webp" ? ".webp" : ".jpg";
  const out = new File([blob], baseName(file.name) + ext, { type, lastModified: Date.now() });
  return { file: out, before, after: out.size, width: w, height: h, changed: true };
}

export function formatBytes(n) {
  if (!n && n !== 0) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
