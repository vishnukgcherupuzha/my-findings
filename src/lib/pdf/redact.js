// Redact PDF: remove content for real, in the browser (and in Node tests).
//
// Every page is flattened. PDF.js renders each page to a bitmap, the redaction boxes are painted solid black
// INTO the bitmap, and a brand-new PDF is built that holds only those page images at the original page sizes.
// Nothing from the source file is copied: no text, fonts, vector content, annotations, form fields, layers,
// attachments, scripts, bookmarks, metadata or incremental-update history. That is what makes removal reliable.
// The trade-off: text in the result can't be selected or searched.
// Encrypted files are decrypted first with qpdf (the user must know the password); the result has no password.
// Rects are in PDF user space (points, origin bottom-left, before page rotation), the same space as PDF.js
// text items. Page indexes are 0-based.

import { PDFDocument, PDFName, PDFDict, PDFArray, PDFRef, PDFRawStream } from "pdf-lib";

const N = (s) => PDFName.of(s);
const tick = () => new Promise((r) => setTimeout(r, 0));

export const DEFAULT_DPI = 200;
export const MIN_DPI = 150;
const MAX_SIDE = 8000; // px, keeps canvases within browser limits
const MAX_PIXELS = 25e6; // px per page, keeps memory sane on phones
export const PRODUCER = "Linemend Redact PDF";

export class RedactError extends Error {
  /** @param {"password"|"wrong-password"|"unreadable"|"invalid"|"failed"} code @param {string} [m] */
  constructor(code, m) { super(m || code); this.name = code === "password" || code === "wrong-password" ? "PasswordException" : "RedactError"; this.code = code; }
}

/**
 * @typedef {{ x: number, y: number, w: number, h: number }} Rect PDF user space, points, origin bottom-left
 * @typedef {{ page: number, rects: Rect[] }} PageRedaction page is 0-based
 * @typedef {{ canvas: any, context: any, toJpeg: (quality: number) => Promise<Uint8Array> }} CanvasLike
 * @typedef {{ text: boolean, metadata: boolean, attachments: number, javascript: number, annotations: number, formFields: number, layers: number, bookmarks: boolean }} Removed
 */

/**
 * Check and normalise the requested redactions. Throws rather than dropping anything.
 * @param {PageRedaction[]} redactions @param {number} total @returns {Map<number, Rect[]>}
 */
export function normaliseRedactions(redactions, total) {
  const byPage = new Map();
  if (!Array.isArray(redactions)) throw new RedactError("invalid", "Redactions must be a list.");
  for (const r of redactions) {
    if (!r || !Number.isInteger(r.page) || r.page < 0 || r.page >= total) throw new RedactError("invalid", `Page ${(r?.page ?? NaN) + 1} doesn't exist.`);
    if (!Array.isArray(r.rects) || !r.rects.length) throw new RedactError("invalid", `Redaction on page ${r.page + 1} has no boxes.`);
    const list = r.rects.map((q) => {
      if (!q || ![q.x, q.y, q.w, q.h].every((v) => typeof v === "number" && Number.isFinite(v))) throw new RedactError("invalid", `A box on page ${r.page + 1} has an invalid position or size.`);
      if (q.w === 0 || q.h === 0) throw new RedactError("invalid", `A box on page ${r.page + 1} has no area.`);
      return { x: q.w < 0 ? q.x + q.w : q.x, y: q.h < 0 ? q.y + q.h : q.y, w: Math.abs(q.w), h: Math.abs(q.h) };
    });
    byPage.set(r.page, [...(byPage.get(r.page) || []), ...list]);
  }
  return byPage;
}

/**
 * @param {Uint8Array|ArrayBuffer} input
 * @param {{
 *   redactions?: PageRedaction[], password?: string, dpi?: number, quality?: number,
 *   pdfjs?: any, createCanvas?: (w: number, h: number) => CanvasLike, wasmUrl?: string,
 *   onProgress?: (done: number, total: number) => void, signal?: AbortSignal,
 * }} [o]
 * @returns {Promise<{ bytes: Uint8Array, pageCount: number, boxes: number, decrypted: boolean, removed: Removed }>}
 */
export async function redactPdf(input, o = {}) {
  const { redactions = [], password, quality = 0.9, onProgress, signal } = o;
  const dpi = Math.max(MIN_DPI, o.dpi || DEFAULT_DPI);
  let bytes = new Uint8Array(input instanceof Uint8Array ? input : new Uint8Array(input));
  if (!bytes.length) throw new RedactError("unreadable", "The file is empty.");

  // 1. Decrypt.
  const { isEncrypted, unlockPdf } = await import("./qpdf.js");
  const decrypted = isEncrypted(bytes);
  if (decrypted) {
    if (!password) throw new RedactError("password", "This PDF is password protected.");
    try { bytes = await unlockPdf(bytes, { password, wasmUrl: o.wasmUrl }); }
    catch (e) { throw new RedactError(e?.code === "wrong-password" ? "wrong-password" : "failed", e?.message); }
  }

  // 2. Open with PDF.js (renders) and, for the summary only, pdf-lib (nothing from it is copied).
  const pdfjs = o.pdfjs || (await import("./engine/pdfjs.js").then((m) => m.loadPdfjs()));
  const task = pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false });
  let view;
  try { view = await task.promise; }
  catch (e) {
    task.destroy?.();
    throw new RedactError("unreadable", `This file can't be read as a PDF${e?.message ? ` (${e.message})` : ""}.`);
  }
  let removed = { text: true, metadata: true, attachments: 0, javascript: 0, annotations: 0, formFields: 0, layers: 0, bookmarks: false };
  try { removed = { text: true, ...survey(await PDFDocument.load(bytes, { updateMetadata: false })) }; } catch { /* summary stays generic */ }

  try {
    const total = view.numPages;
    const byPage = normaliseRedactions(redactions, total);

    // 3. A new document holding only page images.
    const out = await PDFDocument.create({ updateMetadata: false });
    out.setProducer(PRODUCER);
    out.setCreator(PRODUCER);
    const make = o.createCanvas || browserCanvas;
    onProgress?.(0, total);
    for (let i = 0; i < total; i++) {
      if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
      const page = await view.getPage(i + 1);
      const base = page.getViewport({ scale: 1 });
      let scale = dpi / 72;
      const px = base.width * base.height * scale * scale;
      scale = Math.min(scale, MAX_SIDE / Math.max(base.width, base.height), px > MAX_PIXELS ? scale * Math.sqrt(MAX_PIXELS / px) : scale);
      const vp = page.getViewport({ scale });
      const c = make(Math.ceil(vp.width), Math.ceil(vp.height));
      const ctx = c.context;
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.canvas.width, c.canvas.height);
      // ENABLE_STORAGE paints form field values and visible annotation appearances into the bitmap,
      // so the page looks as it did on screen. Hidden layers and hidden annotations are not painted.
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

    // pdf-lib adds empty Annots, Font and ExtGState entries when drawing; drop them so each page is just its image.
    for (const p of out.getPages()) {
      const annots = p.node.lookup(N("Annots"));
      if (annots instanceof PDFArray && !annots.size()) p.node.delete(N("Annots"));
      const res = p.node.Resources();
      for (const k of ["Font", "ExtGState"]) { const d = res?.lookup(N(k)); if (d instanceof PDFDict && !d.keys().length) res.delete(N(k)); }
    }
    const result = await out.save({ useObjectStreams: true });
    return { bytes: result, pageCount: total, boxes: [...byPage.values()].reduce((s, l) => s + l.length, 0), decrypted, removed };
  } finally {
    await task.destroy?.().catch?.(() => {});
  }
}

// ---------- survey: what the source has that is not carried over (for the summary) ----------

const lookup = (doc, o) => (o instanceof PDFRef ? doc.context.lookup(o) : o);
const dictOf = (doc, o) => { const v = lookup(doc, o); return v instanceof PDFDict ? v : v instanceof PDFRawStream ? v.dict : null; };
const arrOf = (doc, o) => { const v = lookup(doc, o); return v instanceof PDFArray ? v.asArray().map((x) => lookup(doc, x)) : []; };
const nameOf = (doc, o) => { const v = lookup(doc, o); return v instanceof PDFName ? v.decodeText() : ""; };

/** Values of a name tree (leaf pairs), following Kids. */
function nameTreeValues(doc, node, seen = new Set()) {
  const d = dictOf(doc, node);
  if (!d || seen.has(d)) return [];
  seen.add(d);
  const names = lookup(doc, d.get(N("Names")));
  const own = names instanceof PDFArray ? names.asArray().filter((_, i) => i % 2) : [];
  return [...own, ...arrOf(doc, d.get(N("Kids"))).flatMap((k) => nameTreeValues(doc, k, seen))];
}

function isJsAction(doc, a, depth = 0) {
  const d = dictOf(doc, a);
  if (!d || depth > 20) return false;
  if (nameOf(doc, d.get(N("S"))) === "JavaScript") return true;
  const next = lookup(doc, d.get(N("Next")));
  return next instanceof PDFArray ? arrOf(doc, next).some((x) => isJsAction(doc, x, depth + 1)) : !!next && isJsAction(doc, next, depth + 1);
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

/** @param {PDFDocument} doc @returns {Omit<Removed, "text">} */
export function survey(doc) {
  const cat = doc.catalog;
  const info = dictOf(doc, doc.context.trailerInfo.Info);
  const names = dictOf(doc, cat.get(N("Names")));
  // Attachments: unique file specs from the EmbeddedFiles tree, associated files (/AF) anywhere, and file annotations.
  const files = new Set();
  const addFile = (v) => { const x = lookup(doc, v); if (x) files.add(x); };
  if (names) nameTreeValues(doc, names.get(N("EmbeddedFiles"))).forEach(addFile);
  let javascript = names ? nameTreeValues(doc, names.get(N("JavaScript"))).length : 0;
  if (cat.get(N("OpenAction"))) javascript += isJsAction(doc, cat.get(N("OpenAction"))) ? 1 : 0;
  if (cat.get(N("AA"))) javascript++;
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    const d = obj instanceof PDFRawStream ? obj.dict : obj;
    if (!(d instanceof PDFDict) || !d.get(N("AF"))) continue;
    const af = lookup(doc, d.get(N("AF")));
    if (af instanceof PDFArray) af.asArray().forEach(addFile); else addFile(af);
  }
  let annotations = 0;
  for (const p of doc.getPages()) {
    if (p.node.get(N("AA"))) javascript++;
    for (const a of arrOf(doc, p.node.get(N("Annots")))) {
      if (!(a instanceof PDFDict)) continue;
      const sub = nameOf(doc, a.get(N("Subtype")));
      if (sub === "FileAttachment") addFile(a.get(N("FS")) ?? a);
      if (a.get(N("AA")) || isJsAction(doc, a.get(N("A")))) javascript++;
      if (sub !== "Widget") annotations++;
    }
  }
  const acro = dictOf(doc, cat.get(N("AcroForm")));
  const ocp = dictOf(doc, cat.get(N("OCProperties")));
  return {
    metadata: !!(info && info.keys().length) || !!cat.get(N("Metadata")),
    attachments: files.size,
    javascript,
    annotations,
    formFields: acro ? countFields(doc, acro.get(N("Fields"))) : 0,
    layers: ocp ? arrOf(doc, ocp.get(N("OCGs"))).length : 0,
    bookmarks: !!cat.get(N("Outlines")),
  };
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
