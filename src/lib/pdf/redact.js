// Redact PDF: remove content for real, in the browser (and in Node tests).
//
// How it works
//   1. Encrypted files are decrypted first with qpdf (the user must know the password).
//   2. Every page with at least one redaction is rasterised: PDF.js renders it to a bitmap, solid black boxes
//      are painted ON THE BITMAP, and the page is replaced by a new page holding only that image. The original
//      content stream, text, fonts, annotations and form widgets of that page are not carried over.
//      Pages that use optional content (layers) and, by default, pages with form fields are rasterised the same way,
//      because their hidden or interactive content can't be removed safely while keeping the page as vectors.
//   3. Other pages are copied into a brand-new document after cleaning: annotations are dropped except plain
//      web links (rebuilt from scratch), page actions, thumbnails and XMP/EXIF metadata are removed.
//   4. The output catalog is new, so document metadata (Info, XMP), attachments, JavaScript, open actions,
//      layers (OCProperties), forms (AcroForm), bookmarks and incremental-update history are never copied.
// Rects are in PDF user space (points, origin bottom-left, before page rotation), the same space as PDF.js
// text items. Page indexes are 0-based.

import { PDFDocument, PDFName, PDFDict, PDFArray, PDFRef, PDFString, PDFHexString, PDFRawStream, PDFNumber } from "pdf-lib";

const N = (s) => PDFName.of(s);
const tick = () => new Promise((r) => setTimeout(r, 0));

export const DEFAULT_DPI = 200;
const MAX_SIDE = 5000; // px, keeps canvases within browser limits
const MAX_PIXELS = 24e6; // px per page, keeps memory sane on phones

export class RedactError extends Error {
  /** @param {"password"|"wrong-password"|"unreadable"|"failed"} code @param {string} [m] */
  constructor(code, m) { super(m || code); this.name = code === "password" || code === "wrong-password" ? "PasswordException" : "RedactError"; this.code = code; }
}

/**
 * @typedef {{ x: number, y: number, w: number, h: number }} Rect PDF user space, points, origin bottom-left
 * @typedef {{ page: number, rects: Rect[] }} PageRedaction page is 0-based
 * @typedef {"redaction"|"layers"|"form"|"unreadable"} RasterReason
 * @typedef {{ canvas: any, context: any, toJpeg: (quality: number) => Promise<Uint8Array> }} CanvasLike
 * @typedef {{ metadata: boolean, attachments: number, javascript: number, annotations: number, formFields: number, layers: number, bookmarks: boolean }} Removed
 */

/**
 * @param {Uint8Array|ArrayBuffer} input
 * @param {{
 *   redactions?: PageRedaction[], password?: string, dpi?: number, quality?: number,
 *   forms?: "flatten"|"remove",
 *   pdfjs?: any, createCanvas?: (w: number, h: number) => CanvasLike, wasmUrl?: string,
 *   onProgress?: (done: number, total: number) => void, signal?: AbortSignal,
 * }} [o]
 * @returns {Promise<{ bytes: Uint8Array, rasterised: number[], reasons: Record<number, RasterReason>, removed: Removed, pageCount: number }>}
 */
export async function redactPdf(input, o = {}) {
  const { redactions = [], password, dpi = DEFAULT_DPI, quality = 0.92, forms = "flatten", onProgress, signal } = o;
  let bytes = new Uint8Array(input instanceof Uint8Array ? input : new Uint8Array(input));

  // 1. Decrypt (pdf-lib can't read encrypted files).
  const { isEncrypted, unlockPdf } = await import("./qpdf.js");
  if (isEncrypted(bytes)) {
    if (!password) throw new RedactError("password", "This PDF is password protected.");
    try { bytes = await unlockPdf(bytes, { password, wasmUrl: o.wasmUrl }); }
    catch (e) { throw new RedactError(e?.code === "wrong-password" ? "wrong-password" : "failed", e?.message); }
  }

  // 2. Parse with pdf-lib. If it can't, every page is rasterised (nothing structural is copied).
  /** @type {PDFDocument|null} */
  let src = null;
  try { src = await PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: false }); } catch { src = null; }

  const pdfjs = o.pdfjs || (await import("./engine/pdfjs.js").then((m) => m.loadPdfjs()));
  const task = pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false });
  let view;
  try { view = await task.promise; } catch (e) { task.destroy?.(); throw new RedactError("unreadable", e?.message); }

  try {
    const total = view.numPages;
    if (src && src.getPageCount() !== total) src = null; // disagreeing parsers: take the safe path
    const byPage = new Map();
    for (const r of redactions) {
      if (!Number.isInteger(r.page) || r.page < 0 || r.page >= total) throw new RedactError("failed", `Page ${r.page + 1} doesn't exist.`);
      const list = (r.rects || []).filter((q) => q && q.w > 0 && q.h > 0);
      if (list.length) byPage.set(r.page, [...(byPage.get(r.page) || []), ...list]);
    }

    const removed = src ? survey(src) : { metadata: true, attachments: 0, javascript: 0, annotations: 0, formFields: 0, layers: 0, bookmarks: false };
    /** @type {Record<number, RasterReason>} */
    const reasons = {};
    const srcPages = src?.getPages() || [];
    const hasLayers = !!src?.catalog.get(N("OCProperties"));
    for (let i = 0; i < total; i++) {
      if (!src) reasons[i] = "unreadable";
      else if (byPage.has(i)) reasons[i] = "redaction";
      else if (hasLayers && usesOptionalContent(src, srcPages[i].node)) reasons[i] = "layers";
      else if (forms === "flatten" && hasWidgets(src, srcPages[i].node)) reasons[i] = "form";
    }

    // 3. Clean the pages we keep as vectors (in the parsed copy, before copying).
    if (src) for (let i = 0; i < total; i++) if (!reasons[i]) cleanPage(src, srcPages[i].node);

    // 4. Build the output from scratch.
    const out = await PDFDocument.create({ updateMetadata: false });
    const keep = src ? await out.copyPages(src, srcPages.map((_, i) => i).filter((i) => !reasons[i])) : [];
    const make = o.createCanvas || browserCanvas;
    let k = 0;
    onProgress?.(0, total);
    for (let i = 0; i < total; i++) {
      if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
      if (!reasons[i]) { out.addPage(keep[k++]); onProgress?.(i + 1, total); continue; }
      const page = await view.getPage(i + 1);
      const base = page.getViewport({ scale: 1 });
      let scale = dpi / 72;
      const px = base.width * base.height * scale * scale;
      scale = Math.min(scale, MAX_SIDE / Math.max(base.width, base.height), px > MAX_PIXELS ? scale * Math.sqrt(MAX_PIXELS / px) : scale);
      const vp = page.getViewport({ scale });
      const c = make(Math.ceil(vp.width), Math.ceil(vp.height));
      const ctx = c.context;
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.canvas.width, c.canvas.height);
      // ENABLE_STORAGE paints form field values and visible annotation appearances into the bitmap.
      await page.render({ canvas: c.canvas, canvasContext: ctx, viewport: vp, annotationMode: pdfjs.AnnotationMode?.ENABLE_STORAGE ?? 3 }).promise;
      ctx.fillStyle = "#000";
      for (const q of byPage.get(i) || []) {
        const [x1, y1] = vp.convertToViewportPoint(q.x, q.y), [x2, y2] = vp.convertToViewportPoint(q.x + q.w, q.y + q.h);
        const l = Math.floor(Math.min(x1, x2)) - 1, t = Math.floor(Math.min(y1, y2)) - 1;
        ctx.fillRect(l, t, Math.ceil(Math.max(x1, x2)) + 1 - l, Math.ceil(Math.max(y1, y2)) + 1 - t);
      }
      const jpg = await c.toJpeg(quality);
      c.canvas.width = c.canvas.height = 0;
      page.cleanup();
      const img = await out.embedJpg(jpg);
      out.addPage([base.width, base.height]).drawImage(img, { x: 0, y: 0, width: base.width, height: base.height });
      onProgress?.(i + 1, total);
      await tick();
    }

    const result = await out.save({ useObjectStreams: true, updateFieldAppearances: false });
    const rasterised = Object.keys(reasons).map(Number).sort((a, b) => a - b);
    return { bytes: result, rasterised, reasons, removed, pageCount: total };
  } finally {
    await task.destroy?.().catch?.(() => {});
  }
}

// ---------- survey: what the source has that will not be carried over ----------

const lookup = (doc, o) => (o instanceof PDFRef ? doc.context.lookup(o) : o);
const dictOf = (doc, o) => { const v = lookup(doc, o); return v instanceof PDFDict ? v : v instanceof PDFRawStream ? v.dict : null; };
const arrOf = (doc, o) => { const v = lookup(doc, o); return v instanceof PDFArray ? v.asArray().map((x) => lookup(doc, x)) : []; };
const nameOf = (doc, o) => { const v = lookup(doc, o); return v instanceof PDFName ? v.decodeText() : ""; };

function countNameTree(doc, node, seen = new Set()) {
  const d = dictOf(doc, node);
  if (!d || seen.has(d)) return 0;
  seen.add(d);
  let n = arrOf(doc, d.get(N("Names"))).length / 2;
  for (const kid of arrOf(doc, d.get(N("Kids")))) n += countNameTree(doc, kid, seen);
  return n;
}

function isJsAction(doc, a) {
  const d = dictOf(doc, a);
  if (!d) return false;
  if (nameOf(doc, d.get(N("S"))) === "JavaScript") return true;
  const next = lookup(doc, d.get(N("Next")));
  return next instanceof PDFArray ? arrOf(doc, next).some((x) => isJsAction(doc, x)) : !!next && isJsAction(doc, next);
}

/** @param {PDFDocument} doc @returns {Removed} */
function survey(doc) {
  const cat = doc.catalog;
  const info = dictOf(doc, doc.context.trailerInfo.Info);
  const names = dictOf(doc, cat.get(N("Names")));
  let attachments = names ? countNameTree(doc, names.get(N("EmbeddedFiles"))) : 0;
  let javascript = names ? countNameTree(doc, names.get(N("JavaScript"))) : 0;
  if (cat.get(N("OpenAction"))) javascript += isJsAction(doc, cat.get(N("OpenAction"))) ? 1 : 0;
  if (cat.get(N("AA"))) javascript++;
  let annotations = 0;
  for (const p of doc.getPages()) {
    if (p.node.get(N("AA"))) javascript++;
    for (const a of arrOf(doc, p.node.get(N("Annots")))) {
      if (!(a instanceof PDFDict)) continue;
      const sub = nameOf(doc, a.get(N("Subtype")));
      if (sub === "FileAttachment") attachments++;
      if (a.get(N("AA")) || isJsAction(doc, a.get(N("A")))) javascript++;
      if (sub !== "Widget" && !(sub === "Link" && webLink(doc, a))) annotations++;
    }
  }
  const acro = dictOf(doc, cat.get(N("AcroForm")));
  const ocp = dictOf(doc, cat.get(N("OCProperties")));
  return {
    metadata: !!(info && info.keys().length) || !!cat.get(N("Metadata")),
    attachments,
    javascript,
    annotations,
    formFields: acro ? countFields(doc, acro.get(N("Fields"))) : 0,
    layers: ocp ? arrOf(doc, ocp.get(N("OCGs"))).length : 0,
    bookmarks: !!cat.get(N("Outlines")),
  };
}

function countFields(doc, fields, seen = new Set()) {
  let n = 0;
  for (const f of arrOf(doc, fields)) {
    if (!(f instanceof PDFDict) || seen.has(f)) continue;
    seen.add(f);
    const kids = arrOf(doc, f.get(N("Kids"))).filter((k) => k instanceof PDFDict && k.get(N("T")));
    n += kids.length ? countFields(doc, f.get(N("Kids")), seen) : 1;
  }
  return n;
}

// ---------- per-page checks ----------

/** Walk a resources dict and its form XObjects. cb(dict, kind) for each XObject. */
function walkResources(doc, res, cb, seen = new Set()) {
  const r = dictOf(doc, res);
  if (!r || seen.has(r)) return;
  seen.add(r);
  const xo = dictOf(doc, r.get(N("XObject")));
  if (xo) for (const [, ref] of xo.entries()) {
    const s = lookup(doc, ref);
    const d = s instanceof PDFRawStream ? s.dict : dictOf(doc, s);
    if (!d || seen.has(d)) continue;
    seen.add(d);
    const kind = nameOf(doc, d.get(N("Subtype")));
    cb(d, kind, s, ref);
    if (kind === "Form") walkResources(doc, d.get(N("Resources")), cb, seen);
  }
  cb(r, "Resources", null, r);
}

const resourcesOf = (node) => node.Resources?.() ?? node.get(N("Resources"));

function usesOptionalContent(doc, node) {
  let used = false;
  walkResources(doc, resourcesOf(node), (d, kind) => {
    if (kind === "Resources") { const p = dictOf(doc, d.get(N("Properties"))); if (p && p.keys().length) used = true; }
    else if (d.get(N("OC"))) used = true;
  });
  return used;
}

function hasWidgets(doc, node) {
  return arrOf(doc, node.get(N("Annots"))).some((a) => a instanceof PDFDict && nameOf(doc, a.get(N("Subtype"))) === "Widget");
}

/** An external web link (http, https or mailto) with no script. Returns the URI or "". */
function webLink(doc, a) {
  const act = dictOf(doc, a.get(N("A")));
  if (!act || nameOf(doc, act.get(N("S"))) !== "URI" || act.get(N("Next"))) return "";
  const u = lookup(doc, act.get(N("URI")));
  const s = u instanceof PDFString || u instanceof PDFHexString ? u.decodeText() : "";
  return /^(https?:|mailto:)/i.test(s) ? s : "";
}

/** Make a kept page safe to copy: nothing reachable from it may lead to other pages, scripts or metadata. */
function cleanPage(doc, node) {
  const links = [];
  for (const a of arrOf(doc, node.get(N("Annots")))) {
    if (!(a instanceof PDFDict) || nameOf(doc, a.get(N("Subtype"))) !== "Link") continue;
    const uri = webLink(doc, a);
    const rect = arrOf(doc, a.get(N("Rect"))).map((n) => (n instanceof PDFNumber ? n.asNumber() : 0));
    if (uri && rect.length === 4) links.push(doc.context.obj({
      Type: "Annot", Subtype: "Link", Rect: rect, Border: [0, 0, 0],
      A: { S: "URI", URI: PDFString.of(uri) },
    }));
  }
  if (links.length) node.set(N("Annots"), doc.context.obj(links)); else node.delete(N("Annots"));
  for (const k of ["AA", "Thumb", "PieceInfo", "Metadata", "B", "StructParents", "Tabs", "Trans"]) node.delete(N(k));
  walkResources(doc, resourcesOf(node), (d, kind, s, ref) => {
    if (kind === "Resources") return;
    d.delete(N("Metadata")); d.delete(N("PieceInfo"));
    d.delete(N("StructParent")); d.delete(N("StructParents"));
    if (kind === "Image" && s instanceof PDFRawStream && nameOf(doc, d.get(N("Filter"))) === "DCTDecode") {
      const clean = stripJpegMetadata(s.contents);
      if (clean !== s.contents && ref instanceof PDFRef) {
        d.set(N("Length"), PDFNumber.of(clean.length));
        doc.context.assign(ref, PDFRawStream.of(d, clean));
      }
    }
  });
}

/**
 * Drop APP1 (EXIF, XMP), APP13 (IPTC) and COM segments from a JPEG. Keeps APP0, APP2 (ICC) and APP14 (Adobe colour).
 * Returns the same array when nothing changes or the data doesn't look like a JPEG.
 * @param {Uint8Array} b
 */
export function stripJpegMetadata(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return b;
  const parts = [b.subarray(0, 2)];
  let i = 2, changed = false;
  while (i + 4 <= b.length && b[i] === 0xff) {
    const m = b[i + 1];
    if (m === 0xda) break; // start of scan: rest is image data
    const len = (b[i + 2] << 8) | b[i + 3];
    const end = i + 2 + len;
    if (end > b.length) return b;
    if (m === 0xe1 || m === 0xed || m === 0xfe || (m >= 0xe3 && m <= 0xec) || m === 0xef) changed = true;
    else parts.push(b.subarray(i, end));
    i = end;
  }
  if (!changed) return b;
  parts.push(b.subarray(i));
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

// ---------- canvas ----------

/** @param {number} w @param {number} h @returns {CanvasLike} */
function browserCanvas(w, h) {
  if (typeof OffscreenCanvas !== "undefined") {
    const canvas = new OffscreenCanvas(w, h);
    return { canvas, context: canvas.getContext("2d"), toJpeg: async (q) => new Uint8Array(await (await canvas.convertToBlob({ type: "image/jpeg", quality: q })).arrayBuffer()) };
  }
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  return {
    canvas, context: canvas.getContext("2d"),
    toJpeg: (q) => new Promise((res, rej) => canvas.toBlob((bl) => (bl ? bl.arrayBuffer().then((a) => res(new Uint8Array(a))) : rej(new Error("Page too large for this browser"))), "image/jpeg", q)),
  };
}
