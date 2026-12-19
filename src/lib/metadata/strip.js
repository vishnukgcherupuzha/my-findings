// Photo metadata remover. Works on the file bytes directly, never through a canvas, so the picture is not re-encoded:
// the compressed image data in the output is byte-for-byte the same as the input.
//
// Orientation: phones store rotation as an EXIF tag instead of rotating the pixels. Stripping all EXIF would make
// portrait photos show sideways. Rotating the pixels would need a decode and re-encode (quality loss), so instead we
// write back a tiny new EXIF block that holds ONLY the orientation tag, and only when the photo isn't already upright.
// It carries no location, camera, date or software, just a number from 2 to 8.

const u8 = (b) => (b instanceof Uint8Array ? b : new Uint8Array(b));
const ascii = (b, o, n) => String.fromCharCode(...b.subarray(o, o + n));

/** @returns {"jpeg"|"png"|"webp"|"heic"|null} */
export function detectFormat(buf) {
  const b = u8(buf);
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b.length > 8 && b[0] === 0x89 && ascii(b, 1, 3) === "PNG") return "png";
  if (b.length > 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") return "webp";
  if (b.length > 12 && ascii(b, 4, 4) === "ftyp" && /^(heic|heix|hevc|heim|heis|hevm|hevs|mif1|msf1|avif)$/.test(ascii(b, 8, 4))) return "heic";
  return null;
}

// ---------- Minimal TIFF (EXIF) reading and writing, just for the orientation tag ----------

/** Orientation (1-8) from a TIFF block, or 1 if missing. Accepts an optional "Exif\0\0" prefix. */
export function readOrientation(tiff) {
  let b = u8(tiff);
  if (ascii(b, 0, 4) === "Exif") b = b.subarray(6);
  if (b.length < 8) return 1;
  const le = b[0] === 0x49;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const r16 = (o) => dv.getUint16(o, le), r32 = (o) => dv.getUint32(o, le);
  try {
    const ifd = r32(4), n = r16(ifd);
    for (let i = 0; i < n; i++) {
      const e = ifd + 2 + i * 12;
      if (r16(e) === 0x0112) { const v = r16(e + 8); return v >= 1 && v <= 8 ? v : 1; }
    }
  } catch { /* malformed: treat as upright */ }
  return 1;
}

/** A 26-byte big-endian TIFF with one IFD0 entry: Orientation. */
export function orientationTiff(o) {
  const b = new Uint8Array(26), dv = new DataView(b.buffer);
  b.set([0x4d, 0x4d, 0x00, 0x2a]); dv.setUint32(4, 8);
  dv.setUint16(8, 1); // one entry
  dv.setUint16(10, 0x0112); dv.setUint16(12, 3); dv.setUint32(14, 1); dv.setUint16(18, o);
  dv.setUint32(22, 0); // no next IFD
  return b;
}

const concat = (parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};

// ---------- JPEG ----------

const JPEG_NAMES = { 0xe1: "EXIF / XMP", 0xed: "IPTC / Photoshop", 0xfe: "Comment" };

/**
 * Remove APP1 (EXIF, XMP), APP13 (IPTC/Photoshop), COM, and APP2 blocks other than the ICC colour profile.
 * Anything after the end-of-image marker (e.g. MPF second images, which carry their own EXIF) is dropped too.
 * Keeps APP0 (JFIF), the ICC profile, Adobe APP14 (needed for colour decoding), quantisation/Huffman tables and image data.
 */
export function stripJpeg(buf) {
  const b = u8(buf);
  const keep = [b.subarray(0, 2)], removed = [];
  let orientation = 1, i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) throw new Error("This JPEG looks damaged.");
    const m = b[i + 1];
    if (m === 0xff) { i++; continue; } // fill byte
    if (m === 0xd9) { keep.push(b.subarray(i, i + 2)); i += 2; break; }
    if ((m >= 0xd0 && m <= 0xd7) || m === 0x01) { keep.push(b.subarray(i, i + 2)); i += 2; continue; }
    const len = (b[i + 2] << 8) | b[i + 3];
    const seg = b.subarray(i, i + 2 + len);
    if (m === 0xda) {
      // Start of scan: copy header + entropy-coded data up to the next real marker (not FF00 or RSTn).
      let j = i + 2 + len;
      while (j < b.length && !(b[j] === 0xff && b[j + 1] !== 0x00 && !(b[j + 1] >= 0xd0 && b[j + 1] <= 0xd7))) j++;
      keep.push(b.subarray(i, j)); i = j; continue;
    }
    const id = ascii(b, i + 4, Math.min(12, len - 2));
    let drop = false, name = JPEG_NAMES[m];
    if (m === 0xe1) { drop = true; if (id.startsWith("Exif")) { orientation = readOrientation(b.subarray(i + 4, i + 2 + len)); name = "EXIF"; } else if (id.startsWith("http")) name = "XMP"; }
    else if (m === 0xed || m === 0xfe) drop = true;
    else if (m === 0xe2 && !id.startsWith("ICC_PROFILE")) { drop = true; name = id.startsWith("MPF") ? "Multi-picture info" : "FlashPix / other"; }
    if (drop) removed.push({ name, bytes: seg.length }); else keep.push(seg);
    i += 2 + len;
  }
  if (i < b.length) removed.push({ name: "Data after the image", bytes: b.length - i });
  if (orientation !== 1) {
    const tiff = orientationTiff(orientation);
    const app1 = concat([new Uint8Array([0xff, 0xe1, 0, 0]), new TextEncoder().encode("Exif\0\0"), tiff]);
    app1[2] = (app1.length - 2) >> 8; app1[3] = (app1.length - 2) & 0xff;
    // After SOI and APP0 (JFIF) if present, which must come first.
    const at = keep[1] && keep[1][1] === 0xe0 ? 2 : 1;
    keep.splice(at, 0, app1);
  }
  return { bytes: concat(keep), removed, orientation };
}

// ---------- PNG ----------

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (u) => { let c = 0xffffffff; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const PNG_DROP = { tEXt: "Text", iTXt: "Text / XMP", zTXt: "Compressed text", eXIf: "EXIF", tIME: "Last modified time" };

/** Remove tEXt, iTXt, zTXt, eXIf and tIME chunks. Everything else (IHDR, PLTE, IDAT, colour chunks, pHYs...) is copied as is. */
export function stripPng(buf) {
  const b = u8(buf), dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const keep = [b.subarray(0, 8)], removed = [];
  let orientation = 1, i = 8;
  while (i + 8 <= b.length) {
    const len = dv.getUint32(i), type = ascii(b, i + 4, 4), end = i + 12 + len;
    const chunk = b.subarray(i, end);
    if (PNG_DROP[type]) {
      if (type === "eXIf") orientation = readOrientation(b.subarray(i + 8, i + 8 + len));
      removed.push({ name: PNG_DROP[type], bytes: chunk.length });
    } else keep.push(chunk);
    i = end;
    if (type === "IEND") break;
  }
  if (i < b.length) removed.push({ name: "Data after the image", bytes: b.length - i });
  if (orientation !== 1) {
    const data = orientationTiff(orientation);
    const c = new Uint8Array(12 + data.length), cv = new DataView(c.buffer);
    cv.setUint32(0, data.length); c.set(new TextEncoder().encode("eXIf"), 4); c.set(data, 8);
    cv.setUint32(8 + data.length, crc32(c.subarray(4, 8 + data.length)));
    keep.splice(2, 0, c); // right after IHDR, before IDAT
  }
  return { bytes: concat(keep), removed, orientation };
}

// ---------- WebP ----------

/** Remove EXIF and XMP chunks, clear their VP8X flags and fix the RIFF size. */
export function stripWebp(buf) {
  const b = u8(buf), dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const chunks = [], removed = [];
  let orientation = 1, i = 12;
  const riffEnd = Math.min(b.length, 8 + dv.getUint32(4, true));
  while (i + 8 <= riffEnd) {
    const id = ascii(b, i, 4), size = dv.getUint32(i + 4, true), end = i + 8 + size + (size & 1);
    if (id === "EXIF" || id === "XMP ") {
      if (id === "EXIF") orientation = readOrientation(b.subarray(i + 8, i + 8 + size));
      removed.push({ name: id === "EXIF" ? "EXIF" : "XMP", bytes: end - i });
    } else chunks.push(b.slice(i, end));
    i = end;
  }
  if (riffEnd < b.length) removed.push({ name: "Data after the image", bytes: b.length - riffEnd });
  const vp8x = chunks.find((c) => ascii(c, 0, 4) === "VP8X");
  if (vp8x) vp8x[8] &= ~(0x08 | 0x04); // clear EXIF and XMP flags
  if (orientation !== 1 && vp8x) {
    const data = orientationTiff(orientation);
    const c = new Uint8Array(8 + data.length + (data.length & 1)), cv = new DataView(c.buffer);
    c.set(new TextEncoder().encode("EXIF")); cv.setUint32(4, data.length, true); c.set(data, 8);
    chunks.push(c); vp8x[8] |= 0x08;
  }
  const body = concat(chunks);
  const head = new Uint8Array(12), hv = new DataView(head.buffer);
  head.set(new TextEncoder().encode("RIFF")); hv.setUint32(4, 4 + body.length, true); head.set(new TextEncoder().encode("WEBP"), 8);
  return { bytes: concat([head, body]), removed, orientation: vp8x ? orientation : 1 };
}

/** Strip any supported format. Throws a friendly Error for HEIC and unknown files. */
export function stripMetadata(buf) {
  const f = detectFormat(buf);
  if (f === "jpeg") return { format: f, ...stripJpeg(buf) };
  if (f === "png") return { format: f, ...stripPng(buf) };
  if (f === "webp") return { format: f, ...stripWebp(buf) };
  if (f === "heic") throw new Error("HEIC/HEIF photos aren't supported yet. On iPhone, share or export the photo as JPEG (Settings › Camera › Formats › Most Compatible) and try again.");
  throw new Error("This isn't a JPEG, PNG or WebP image.");
}
