// utils/pngTrim.js
// Cuts the empty (transparent) border off a PNG, so a logo saved with lots of
// padding sits snugly in an email header. Handles the common case: 8-bit RGBA,
// not interlaced. Anything else comes back unchanged.

const zlib = require('zlib');

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};

const paeth = (a, b, c) => {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
};

const trimPng = (input, pad = 4) => {
  try {
    if (!Buffer.isBuffer(input) || !input.subarray(0, 8).equals(SIGNATURE)) return input;
    let pos = 8;
    let width = 0;
    let height = 0;
    let ok = false;
    const idat = [];
    while (pos < input.length) {
      const len = input.readUInt32BE(pos);
      const type = input.toString('ascii', pos + 4, pos + 8);
      const data = input.subarray(pos + 8, pos + 8 + len);
      if (type === 'IHDR') {
        width = data.readUInt32BE(0);
        height = data.readUInt32BE(4);
        // bit depth 8, colour type 6 (RGBA), no interlace
        ok = data[8] === 8 && data[9] === 6 && data[12] === 0;
      } else if (type === 'IDAT') idat.push(data);
      else if (type === 'IEND') break;
      pos += 12 + len;
    }
    if (!ok || !width || !height || width * height > 4096 * 4096) return input;

    const raw = zlib.inflateSync(Buffer.concat(idat));
    const bpp = 4;
    const stride = width * bpp;
    const px = Buffer.alloc(stride * height);
    for (let y = 0; y < height; y += 1) {
      const filter = raw[y * (stride + 1)];
      const src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
      const out = y * stride;
      for (let x = 0; x < stride; x += 1) {
        const a = x >= bpp ? px[out + x - bpp] : 0;
        const b = y > 0 ? px[out - stride + x] : 0;
        const c = x >= bpp && y > 0 ? px[out - stride + x - bpp] : 0;
        let v = src[x];
        if (filter === 1) v += a;
        else if (filter === 2) v += b;
        else if (filter === 3) v += (a + b) >> 1;
        else if (filter === 4) v += paeth(a, b, c);
        px[out + x] = v & 0xff;
      }
    }

    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (px[y * stride + x * bpp + 3] > 8) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return input; // fully transparent: leave it
    minX = Math.max(0, minX - pad);
    minY = Math.max(0, minY - pad);
    maxX = Math.min(width - 1, maxX + pad);
    maxY = Math.min(height - 1, maxY + pad);
    const w = maxX - minX + 1;
    const h = maxY - minY + 1;
    if (w === width && h === height) return input;

    const outRaw = Buffer.alloc((w * bpp + 1) * h);
    for (let y = 0; y < h; y += 1) {
      outRaw[y * (w * bpp + 1)] = 0;
      px.copy(outRaw, y * (w * bpp + 1) + 1, (minY + y) * stride + minX * bpp, (minY + y) * stride + (minX + w) * bpp);
    }
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(w, 0);
    ihdr.writeUInt32BE(h, 4);
    ihdr[8] = 8;
    ihdr[9] = 6;
    return Buffer.concat([
      SIGNATURE,
      chunk('IHDR', ihdr),
      chunk('IDAT', zlib.deflateSync(outRaw, { level: 9 })),
      chunk('IEND', Buffer.alloc(0)),
    ]);
  } catch {
    return input;
  }
};

module.exports = { trimPng };
