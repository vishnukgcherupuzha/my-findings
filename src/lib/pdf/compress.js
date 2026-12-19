// Compress a PDF entirely in the browser.
//
// Default modes (light / balanced / strong) keep the PDF structure and text intact:
//   1. every raster image (JPEG, or 8-bit RGB/Gray Flate) is decoded, downscaled to the
//      level's DPI cap and re-encoded as JPEG, but only kept if it got smaller,
//   2. XMP metadata, page thumbnails and unreferenced objects are dropped,
//   3. the file is re-saved with object streams (compressed xref).
// "flatten" mode rasterises each page with PDF.js into a JPEG page (smallest for scans,
// but text is no longer selectable). Password-protected files always use flatten,
// since pdf-lib cannot decrypt.

import {
  PDFDocument, PDFName, PDFRawStream, PDFDict, PDFArray, PDFRef, PDFNumber, decodePDFRawStream,
} from "pdf-lib";

export const MAX_BYTES = 50 * 1024 * 1024;
export const LEVELS = {
  light: { label: "Light", dpi: 200, q: 0.85, hint: "Best quality" },
  balanced: { label: "Balanced", dpi: 150, q: 0.72, hint: "Recommended" },
  strong: { label: "Strong", dpi: 96, q: 0.55, hint: "Smallest, text intact" },
  flatten: { label: "Max", dpi: 110, q: 0.6, hint: "Pages become images" },
};

const N = (s) => PDFName.of(s);
const tick = () => new Promise((r) => setTimeout(r, 0));

export class PasswordException extends Error { constructor(m) { super(m); this.name = "PasswordException"; } }

export async function compressPdf(buf, { level = "balanced", password, onProgress = () => {} } = {}) {
  const input = new Uint8Array(buf);
  const before = input.byteLength;
  const L = LEVELS[level] || LEVELS.balanced;

  let doc, encrypted = false;
  try { doc = await PDFDocument.load(input, { updateMetadata: false }); }
  catch (e) {
    if (!/encrypt/i.test(e?.message || "")) throw e;
    encrypted = true;
  }

  let bytes, images = 0, flattened = false;
  if (encrypted || level === "flatten") {
    bytes = await flatten(input, L, password, onProgress);
    flattened = true;
  } else {
    images = await recompressImages(doc, L, onProgress);
    stripExtras(doc);
    collectGarbage(doc);
    bytes = await doc.save({ useObjectStreams: true, updateFieldAppearances: false });
  }

  const optimized = bytes.byteLength >= before;
  if (optimized) bytes = input;
  return { bytes, before, after: bytes.byteLength, images, flattened, encrypted, alreadyOptimal: optimized };
}

// ---------- image recompression ----------

function colorComponents(doc, cs) {
  cs = doc.context.lookup(cs);
  if (cs instanceof PDFName) return { DeviceRGB: 3, DeviceGray: 1, CalRGB: 3, CalGray: 1 }[cs.decodeText()] || 0;
  if (cs instanceof PDFArray) {
    const kind = doc.context.lookup(cs.get(0))?.decodeText?.();
    if (kind === "ICCBased") return doc.context.lookup(cs.get(1))?.dict?.get(N("N"))?.asNumber?.() ?? 0;
    if (kind === "CalRGB") return 3;
    if (kind === "CalGray") return 1;
  }
  return 0; // Indexed, CMYK, Separation, Lab...: leave alone
}

async function recompressImages(doc, L, onProgress) {
  const ctx = doc.context;
  const pages = doc.getPages();
  const maxIn = Math.max(...pages.map((p) => Math.max(p.getWidth(), p.getHeight()))) / 72;
  const maxPx = Math.ceil(maxIn * L.dpi);

  const candidates = ctx.enumerateIndirectObjects().filter(([, o]) =>
    o instanceof PDFRawStream && o.dict.get(N("Subtype")) === N("Image"));
  let done = 0, changed = 0;
  onProgress(0, candidates.length);

  for (const [ref, stream] of candidates) {
    try { if (await recompressOne(doc, ref, stream, L, maxPx)) changed++; } catch { /* unsupported image: keep original */ }
    onProgress(++done, candidates.length);
    await tick();
  }
  return changed;
}

async function recompressOne(doc, ref, stream, L, maxPx) {
  const d = stream.dict, ctx = doc.context;
  if (d.get(N("ImageMask")) || d.get(N("Decode"))) return false;
  const bpc = ctx.lookup(d.get(N("BitsPerComponent")))?.asNumber?.();
  const comps = colorComponents(doc, d.get(N("ColorSpace")));
  if (bpc !== 8 || (comps !== 1 && comps !== 3)) return false;

  let filter = ctx.lookup(d.get(N("Filter")));
  if (filter instanceof PDFArray) filter = filter.size() === 1 ? ctx.lookup(filter.get(0)) : null;
  const fname = filter?.decodeText?.();
  const w = ctx.lookup(d.get(N("Width"))).asNumber(), h = ctx.lookup(d.get(N("Height"))).asNumber();
  if (w * h < 64 * 64) return false; // icons: not worth it

  let source;
  if (fname === "DCTDecode") {
    source = await createImageBitmap(new Blob([stream.contents], { type: "image/jpeg" }));
  } else if (fname === "FlateDecode" && !d.get(N("DecodeParms"))) {
    const raw = decodePDFRawStream(stream).decode();
    if (raw.length < w * h * comps) return false;
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let i = 0, j = 0; i < w * h; i++, j += comps) {
      const r = raw[j], g = comps === 3 ? raw[j + 1] : r, b = comps === 3 ? raw[j + 2] : r;
      rgba[i * 4] = r; rgba[i * 4 + 1] = g; rgba[i * 4 + 2] = b; rgba[i * 4 + 3] = 255;
    }
    source = await createImageBitmap(new ImageData(rgba, w, h));
  } else return false;

  const s = Math.min(1, maxPx / Math.max(w, h));
  const nw = Math.max(1, Math.round(w * s)), nh = Math.max(1, Math.round(h * s));
  const canvas = new OffscreenCanvas(nw, nh);
  const c2d = canvas.getContext("2d");
  c2d.imageSmoothingQuality = "high";
  c2d.drawImage(source, 0, 0, nw, nh);
  source.close?.();
  const jpg = new Uint8Array(await (await canvas.convertToBlob({ type: "image/jpeg", quality: L.q })).arrayBuffer());
  if (jpg.byteLength >= stream.contents.byteLength * 0.95) return false;

  const nd = d.clone(ctx);
  nd.set(N("Filter"), N("DCTDecode"));
  nd.delete(N("DecodeParms"));
  nd.set(N("Width"), PDFNumber.of(nw));
  nd.set(N("Height"), PDFNumber.of(nh));
  nd.set(N("BitsPerComponent"), PDFNumber.of(8));
  nd.set(N("ColorSpace"), N("DeviceRGB"));
  nd.set(N("Length"), PDFNumber.of(jpg.byteLength));
  ctx.assign(ref, PDFRawStream.of(nd, jpg));
  return true;
}

// ---------- lossless cleanup ----------

function stripExtras(doc) {
  doc.catalog.delete(N("Metadata"));
  doc.catalog.delete(N("PieceInfo"));
  for (const p of doc.getPages()) { p.node.delete(N("Thumb")); p.node.delete(N("PieceInfo")); }
}

function collectGarbage(doc) {
  const ctx = doc.context, seen = new Set();
  const visit = (o) => {
    if (o instanceof PDFRef) {
      if (seen.has(o.tag)) return;
      seen.add(o.tag);
      return visit(ctx.lookup(o));
    }
    if (o instanceof PDFDict) for (const [, v] of o.entries()) visit(v);
    else if (o instanceof PDFArray) for (const v of o.asArray()) visit(v);
    else if (o?.dict instanceof PDFDict) visit(o.dict);
  };
  visit(ctx.trailerInfo.Root); visit(ctx.trailerInfo.Info);
  for (const [ref] of ctx.enumerateIndirectObjects()) if (!seen.has(ref.tag)) ctx.delete(ref);
}

// ---------- flatten (rasterise pages) ----------

async function flatten(input, L, password, onProgress) {
  const pdfjs = await import("pdfjs-dist");
  const { default: workerUrl } = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const task = pdfjs.getDocument({ data: input.slice(), password, isEvalSupported: false });
  let src;
  try { src = await task.promise; }
  catch (e) { if (e?.name === "PasswordException") throw new PasswordException(e.message); throw e; }

  const out = await PDFDocument.create();
  onProgress(0, src.numPages);
  for (let i = 1; i <= src.numPages; i++) {
    const page = await src.getPage(i);
    const base = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: L.dpi / 72 });
    const canvas = new OffscreenCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
    const c2d = canvas.getContext("2d");
    c2d.fillStyle = "#fff"; c2d.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: c2d, canvas, viewport: vp }).promise;
    const jpg = await out.embedJpg(await (await canvas.convertToBlob({ type: "image/jpeg", quality: L.q })).arrayBuffer());
    out.addPage([base.width, base.height]).drawImage(jpg, { x: 0, y: 0, width: base.width, height: base.height });
    page.cleanup();
    onProgress(i, src.numPages);
  }
  await task.destroy();
  return out.save({ useObjectStreams: true });
}
