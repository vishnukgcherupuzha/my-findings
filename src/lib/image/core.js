// Picmend image helpers: decode (incl. iPhone HEIC), resize maths, encode, and "fit under N KB" search.
// Everything runs in the browser with canvas. Nothing is uploaded.

export const MIME = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", avif: "image/avif" };
export const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif" };

export const isHeic = (file) => /\.(heic|heif)$/i.test(file.name) || /image\/hei[cf]/.test(file.type);
const isWebp = (file) => /\.webp$/i.test(file?.name ?? "") || file?.type === "image/webp";

/** Rename "photo.HEIC" -> "photo-suffix.jpg". */
export function outName(name, ext, suffix = "") {
  const i = name.lastIndexOf(".");
  const base = i > 0 ? name.slice(0, i) : name;
  return `${base}${suffix}.${ext}`;
}

/** File -> ImageBitmap-like source with width/height. HEIC is converted with heic2any (loaded on demand). */
export async function decode(file) {
  let blob = file;
  if (isHeic(file)) {
    // Safari can decode HEIC natively; try that first.
    try { return await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { /* fall through */ }
    const heic2any = (await import("heic2any")).default;
    const out = await heic2any({ blob: file, toType: "image/png" });
    blob = Array.isArray(out) ? out[0] : out;
  }
  let bm;
  try {
    bm = await createImageBitmap(blob, { imageOrientation: "from-image" });
    if (!isWebp(file)) return bm;
    // WebP orientation fix-up (and the EXIF reader it needs) loads only when a WebP is opened.
    const { uprightWebp } = await import("./convert/orient.js");
    return await uprightWebp(bm, file);
  } catch {
    bm?.close?.();
    throw new Error("This file isn't an image we can open.");
  }
}

/**
 * Work out target and draw rectangles.
 * mode: "fit" (keep whole image inside w×h, output shrinks to the image), "crop" (fill w×h, trim edges), "pad" (whole image, fill gaps), "stretch".
 * @returns {{ w:number, h:number, dx:number, dy:number, dw:number, dh:number }}
 */
export function layout(srcW, srcH, w, h, mode = "fit") {
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  if (mode === "stretch") return { w, h, dx: 0, dy: 0, dw: w, dh: h };
  const fit = Math.min(w / srcW, h / srcH), fill = Math.max(w / srcW, h / srcH);
  if (mode === "fit") {
    const ow = Math.max(1, Math.round(srcW * fit)), oh = Math.max(1, Math.round(srcH * fit));
    return { w: ow, h: oh, dx: 0, dy: 0, dw: ow, dh: oh };
  }
  const s = mode === "crop" ? fill : fit;
  const dw = srcW * s, dh = srcH * s;
  return { w, h, dx: (w - dw) / 2, dy: (h - dh) / 2, dw, dh };
}

/** Scale so the longest side is at most `max` (no upscaling). */
export function capSize(w, h, max) {
  if (!max || Math.max(w, h) <= max) return { w, h };
  const s = max / Math.max(w, h);
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
}

/** Draw source into a canvas of the given layout. `bg` fills first (needed for JPG or pad). */
export function draw(src, lay, bg) {
  const c = document.createElement("canvas");
  c.width = lay.w; c.height = lay.h;
  const ctx = c.getContext("2d");
  if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, lay.w, lay.h); }
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, lay.dx, lay.dy, lay.dw, lay.dh);
  return c;
}

export const toBlob = (canvas, mime, quality) =>
  new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Your browser can't save this format."))), mime, quality));

/** Encode; JPG gets a white background so transparency doesn't turn black. */
export async function encode(src, { w, h, mime, quality = 0.92, bg, lay } = {}) {
  const L = lay ?? { w: w ?? src.width, h: h ?? src.height, dx: 0, dy: 0, dw: w ?? src.width, dh: h ?? src.height };
  const canvas = draw(src, L, bg ?? (mime === "image/jpeg" ? "#ffffff" : undefined));
  const blob = await toBlob(canvas, mime, quality);
  // Some browsers silently fall back to PNG for unsupported types.
  if (mime !== "image/png" && blob.type !== mime) throw new Error(`Your browser can't save ${EXT[mime]?.toUpperCase() ?? mime}.`);
  return blob;
}

/**
 * Smallest-effort encode that fits under `maxBytes`: binary search quality, then step dimensions down.
 * PNG has no quality knob, so only dimensions shrink.
 */
export async function encodeUnder(src, maxBytes, { mime = "image/jpeg", maxSide } = {}) {
  let { w, h } = capSize(src.width, src.height, maxSide);
  let best = null;
  for (let round = 0; round < 8; round++) {
    if (mime === "image/png") {
      const b = await encode(src, { w, h, mime });
      if (b.size <= maxBytes) return { blob: b, w, h, quality: 1 };
      best = { blob: b, w, h, quality: 1 };
    } else {
      let lo = 0.3, hi = 0.95, fit = null;
      for (let i = 0; i < 7; i++) {
        const q = (lo + hi) / 2;
        const b = await encode(src, { w, h, mime, quality: q });
        if (b.size <= maxBytes) { fit = { blob: b, w, h, quality: q }; lo = q; } else hi = q;
      }
      if (fit) return fit;
      best = { blob: await encode(src, { w, h, mime, quality: 0.3 }), w, h, quality: 0.3 };
    }
    // Shrink by the square root of the overshoot, a bit extra to converge.
    const ratio = Math.max(0.5, Math.min(0.9, Math.sqrt(maxBytes / best.blob.size) * 0.95));
    w = Math.max(16, Math.round(w * ratio)); h = Math.max(16, Math.round(h * ratio));
  }
  return { ...best, missed: true };
}

let avif;
/** Whether the browser can encode AVIF (Chrome yes, Safari/Firefox mostly no). */
export async function canEncodeAvif() {
  if (avif !== undefined) return avif;
  try {
    const c = document.createElement("canvas"); c.width = c.height = 2;
    const b = await new Promise((r) => c.toBlob(r, "image/avif"));
    avif = b?.type === "image/avif";
  } catch { avif = false; }
  return avif;
}

export const kb = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB` : `${(n / 1048576).toFixed(1)} MB`);

export function save(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  dispatchEvent(new CustomEvent("tool:done", { detail: { file: name } }));
}

/** Presets for Resize. Sizes in px; passport at 600 dpi. */
export const PRESETS = [
  { id: "ig-square", label: "Instagram post", w: 1080, h: 1080, mode: "crop" },
  { id: "ig-portrait", label: "Instagram portrait", w: 1080, h: 1350, mode: "crop" },
  { id: "story", label: "Story / Reel", w: 1080, h: 1920, mode: "crop" },
  { id: "yt", label: "YouTube thumbnail", w: 1280, h: 720, mode: "crop" },
  { id: "li", label: "LinkedIn banner", w: 1584, h: 396, mode: "crop" },
  { id: "x", label: "X header", w: 1500, h: 500, mode: "crop" },
  { id: "passport-uk", label: "Passport UK/EU 35×45 mm", w: 827, h: 1063, mode: "crop" },
  { id: "passport-us", label: "Passport US 2×2 in", w: 1200, h: 1200, mode: "crop" },
  { id: "hd", label: "Full HD 1920×1080", w: 1920, h: 1080, mode: "fit" },
];
