// WebP orientation. Phones and editors can store rotation as an EXIF tag in a WebP, like in a JPG. Safari applies it
// when decoding, but Chrome and Firefox ignore it (even with imageOrientation: "from-image"), so the same file came
// out upright in one browser and sideways in another. uprightWebp() asks the browser once, with a tiny probe image,
// and turns the photo itself only when the browser didn't.
import { readOrientation } from "../../metadata/strip.js";

const tag = (b, i) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
const isWebp = (file) => /\.webp$/i.test(file?.name ?? "") || file?.type === "image/webp";

/** EXIF orientation (1-8) stored in a WebP file, or 1. Walks the chunk headers only. @param {ArrayBuffer|Uint8Array} buf */
export function webpOrientation(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (b.length < 16 || tag(b, 0) !== "RIFF" || tag(b, 8) !== "WEBP") return 1;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  for (let i = 12; i + 8 <= b.length;) {
    const size = dv.getUint32(i + 4, true);
    if (tag(b, i) === "EXIF") return readOrientation(b.subarray(i + 8, Math.min(b.length, i + 8 + size)));
    i += 8 + size + (size & 1);
  }
  return 1;
}

// A 2×1 lossless WebP whose EXIF says "rotate 90°" (orientation 6). A browser that applies it decodes it as 1×2.
export function webpProbe() {
  const enc = (s) => [...s].map((c) => c.charCodeAt(0));
  const u32 = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, n >>> 24];
  const chunk = (id, d) => [...enc(id), ...u32(d.length), ...d, ...(d.length & 1 ? [0] : [])];
  const exif = [0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0];
  const body = [...enc("WEBP"),
    ...chunk("VP8X", [0x08, 0, 0, 0, 1, 0, 0, 0, 0, 0]), // EXIF flag, canvas 2×1
    ...chunk("VP8L", [0x2f, 0x01, 0, 0, 0, 0x0f, 0x10, 0xf3, 0xbf, 0xff, 0xf3, 0x1f, 0x0e, 0x32, 0xa2, 0xff, 0x01]),
    ...chunk("EXIF", exif)];
  return new Uint8Array([...enc("RIFF"), ...u32(body.length), ...body]);
}

let rotates;
/** Does this browser apply EXIF orientation when it decodes a WebP? Asked once. */
export function browserRotatesWebp() {
  rotates ??= createImageBitmap(new Blob([webpProbe()], { type: "image/webp" }), { imageOrientation: "from-image" })
    .then((bm) => { const r = bm.height > bm.width; bm.close?.(); return r; })
    .catch(() => true); // can't tell: leave the browser's result alone
  return rotates;
}

/** Canvas transform for each EXIF orientation, for a w×h source. */
const MATRIX = {
  2: (w) => [-1, 0, 0, 1, w, 0], 3: (w, h) => [-1, 0, 0, -1, w, h], 4: (w, h) => [1, 0, 0, -1, 0, h],
  5: () => [0, 1, 1, 0, 0, 0], 6: (_w, h) => [0, 1, -1, 0, h, 0], 7: (w, h) => [0, -1, -1, 0, h, w], 8: (w) => [0, -1, 1, 0, 0, w],
};

/** Draw `src` turned by EXIF orientation `o`. @returns {Promise<ImageBitmap>} */
export async function applyOrientation(src, o) {
  const w = src.width, h = src.height, swap = o >= 5;
  const c = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(swap ? h : w, swap ? w : h)
    : Object.assign(document.createElement("canvas"), { width: swap ? h : w, height: swap ? w : h });
  const x = c.getContext("2d");
  x.setTransform(...MATRIX[o](w, h));
  x.drawImage(src, 0, 0);
  return createImageBitmap(c);
}

/**
 * Make a decoded WebP upright in every browser. Returns `bitmap` unchanged for other files, upright WebPs, and
 * browsers that already applied the orientation; otherwise a new upright bitmap (and closes the old one).
 * @param {ImageBitmap} bitmap @param {File|Blob & { name?: string }} file
 */
export async function uprightWebp(bitmap, file) {
  if (!isWebp(file)) return bitmap;
  const o = webpOrientation(await file.arrayBuffer());
  if (o === 1 || !MATRIX[o] || await browserRotatesWebp()) return bitmap;
  const out = await applyOrientation(bitmap, o);
  bitmap.close?.();
  return out;
}
