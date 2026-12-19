// Images -> PDF, entirely in the browser.
//   readImages(files)          decode + orientation-correct each image
//   imagesToPdf(images, opts)  one page per image (pdf-lib), in the given order
//   imagesToDoc(images, opts)  same layout as a PDF editor document (for advanced editing)
// Page sizes are in CSS px at 96 dpi (the editor's unit); PDF points are px * 0.75.

import { PDFDocument } from "pdf-lib";

export const MAX_FILES = 200;
export const EDITOR_MAX_PX = 4000;
export const PAGE_SIZES = {
  fit: { label: "Fit to image" },
  a4: { label: "A4", w: 793.7, h: 1122.5 },
  letter: { label: "Letter", w: 816, h: 1056 },
};
export const MARGINS = { none: 0, small: 24, large: 48 };

let uid = 0;
const id = () => `img${Date.now().toString(36)}${(uid++).toString(36)}`;

const isHeic = (f) => /heic|heif/i.test(f.type) || /\.(heic|heif)$/i.test(f.name);

/** Decode one file into { id, name, w, h, thumb, src, bytes, kind } with EXIF orientation applied.
    thumb: small JPEG data URL for thumbnails. src: object URL of the full-resolution, correctly rotated
    image for the page preview (call revokeImage when the image is removed). */
export async function readImage(file) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); }
  catch {
    throw new Error(isHeic(file) ? `${file.name}: HEIC isn't supported in this browser. Convert it to JPEG first.` : `${file.name} could not be read as an image.`);
  }
  const w = bmp.width, h = bmp.height;
  const raw = new Uint8Array(await file.arrayBuffer());
  // Keep original JPEG bytes (no quality loss) when no rotation is needed; otherwise bake pixels.
  const jpegOk = file.type === "image/jpeg" && jpegOrientation(raw) <= 1;
  const pngOk = file.type === "image/png";
  let bytes = raw, kind = jpegOk ? "jpg" : "png";
  if (!jpegOk && !pngOk) {
    const c = new OffscreenCanvas(w, h);
    c.getContext("2d").drawImage(bmp, 0, 0);
    const opaque = file.type === "image/jpeg" || isHeic(file);
    kind = opaque ? "jpg" : "png";
    bytes = new Uint8Array(await (await c.convertToBlob(opaque ? { type: "image/jpeg", quality: 0.92 } : { type: "image/png" })).arrayBuffer());
  }
  const s = Math.min(1, 240 / Math.max(w, h));
  const tc = new OffscreenCanvas(Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s)));
  tc.getContext("2d").drawImage(bmp, 0, 0, tc.width, tc.height);
  bmp.close();
  const thumb = await toDataUrl(await tc.convertToBlob({ type: "image/jpeg", quality: 0.8 }));
  const src = URL.createObjectURL(new Blob([bytes], { type: kind === "jpg" ? "image/jpeg" : "image/png" }));
  return { id: id(), name: file.name, w, h, thumb, src, bytes, kind };
}

const toDataUrl = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });

export async function readImages(files, onProgress = () => {}) {
  const out = [], errors = [];
  let i = 0;
  for (const f of files) {
    try { out.push(await readImage(f)); } catch (e) { errors.push(e.message); }
    onProgress(++i, files.length);
  }
  return { images: out, errors };
}

/** EXIF orientation tag of a JPEG (1 = normal, 0 = none found). */
function jpegOrientation(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return 0;
  let p = 2;
  while (p + 4 < b.length) {
    if (b[p] !== 0xff) return 0;
    const m = b[p + 1], len = (b[p + 2] << 8) | b[p + 3];
    if (m === 0xe1 && b[p + 4] === 0x45 && b[p + 5] === 0x78) {
      const t = p + 10, le = b[t] === 0x49;
      const r16 = (o) => (le ? b[o] | (b[o + 1] << 8) : (b[o] << 8) | b[o + 1]);
      const r32 = (o) => (le ? (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) : ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3])) >>> 0;
      const ifd = t + r32(t + 4), n = r16(ifd);
      for (let k = 0; k < n; k++) { const e = ifd + 2 + k * 12; if (r16(e) === 0x0112) return r16(e + 8); }
      return 1;
    }
    if (m === 0xda) return 0;
    p += 2 + len;
  }
  return 0;
}

/** Page box and image placement for one image (all px). */
export function layout(img, { size = "fit", orient = "auto", margin = "none" } = {}) {
  const m = MARGINS[margin] ?? 0;
  if (size === "fit") {
    // 1 image px = 0.75 px at 96 dpi would be huge for photos: cap the longer side to an A4-ish 1123 px.
    const s = Math.min(1, 1123 / Math.max(img.w, img.h));
    const w = img.w * s, h = img.h * s;
    return { pw: w + 2 * m, ph: h + 2 * m, x: m, y: m, w, h };
  }
  let { w: pw, h: ph } = PAGE_SIZES[size];
  const land = orient === "landscape" || (orient === "auto" && img.w > img.h);
  if (land) [pw, ph] = [ph, pw];
  const s = Math.min((pw - 2 * m) / img.w, (ph - 2 * m) / img.h);
  const w = img.w * s, h = img.h * s;
  return { pw, ph, x: (pw - w) / 2, y: (ph - h) / 2, w, h };
}

export async function imagesToPdf(images, opts = {}, onProgress = () => {}) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(opts.title || "Images");
  pdf.setProducer("my-findings Image to PDF");
  const cache = new Map(); // same file added twice: embed once
  let i = 0;
  for (const img of images) {
    let emb = cache.get(img.bytes);
    if (!emb) { emb = img.kind === "jpg" ? await pdf.embedJpg(img.bytes) : await pdf.embedPng(img.bytes); cache.set(img.bytes, emb); }
    const L = layout(img, opts), k = 0.75;
    const page = pdf.addPage([L.pw * k, L.ph * k]);
    page.drawImage(emb, { x: L.x * k, y: (L.ph - L.y - L.h) * k, width: L.w * k, height: L.h * k });
    onProgress(++i, images.length);
    await new Promise((r) => setTimeout(r, 0));
  }
  return pdf.save({ useObjectStreams: true });
}

/** Data URL for the editor, downscaled to EDITOR_MAX_PX so IndexedDB and memory stay sane. */
async function editorSrc(img) {
  const s = Math.min(1, EDITOR_MAX_PX / Math.max(img.w, img.h));
  let blob;
  if (s === 1) blob = new Blob([img.bytes], { type: img.kind === "jpg" ? "image/jpeg" : "image/png" });
  else {
    const bmp = await createImageBitmap(new Blob([img.bytes]));
    const c = new OffscreenCanvas(Math.round(img.w * s), Math.round(img.h * s));
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    blob = await c.convertToBlob(img.kind === "jpg" ? { type: "image/jpeg", quality: 0.9 } : { type: "image/png" });
  }
  return toDataUrl(blob);
}

/** Build a PDF editor document: one page per image, the image as a normal movable item. */
export async function imagesToDoc(images, opts = {}, onProgress = () => {}) {
  const pages = [];
  let i = 0;
  for (const img of images) {
    const L = layout(img, opts), r = (n) => Math.round(n * 10) / 10;
    const src = await editorSrc(img);
    pages.push({
      id: id(), w: r(L.pw), h: r(L.ph), bg: "", thumb: img.thumb, links: [],
      items: [{ id: id(), type: "image", src, x: r(L.x), y: r(L.y), w: r(L.w), h: r(L.h), opacity: 1, angle: 0, origin: true }],
    });
    onProgress(++i, images.length);
  }
  const title = opts.title || "Images";
  return { title, fileName: `${title}.pdf`, fontCss: "", warnings: [], pages };
}

export const revokeImage = (im) => { if (im?.src) URL.revokeObjectURL(im.src); };
