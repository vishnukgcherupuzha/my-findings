// Redact PDF: remove content for real, in the browser (and in Node tests).
//
// How it works
//   1. Encrypted files are decrypted first with qpdf (the user must know the password).
//   2. Every page with at least one redaction is rasterised: PDF.js renders it to a bitmap, solid black boxes
//      are painted ON THE BITMAP, and the page is replaced by a new page holding only that image. The original
//      content stream, text, fonts, annotations and form widgets of that page are not carried over.
//      Pages are also rasterised when they use optional content (layers), have form fields (by default), share a
//      form XObject with a rasterised page, or hold anything this code can't clean safely. Fail closed.
//   3. Other pages are copied into a brand-new document after cleaning: the page dictionary is rebuilt from an
//      allowlist, its Resources are rebuilt with only the names its content actually uses (so inherited or
//      shared resources that belong to other pages are not copied), annotations are dropped except plain web
//      links (rebuilt from scratch), and XMP / EXIF / associated-file data is removed from images and forms.
//   4. The output catalog is new, so document metadata (Info, XMP), attachments, JavaScript, open actions,
//      layers (OCProperties), forms (AcroForm), bookmarks and incremental-update history are never copied.
// Rects are in PDF user space (points, origin bottom-left, before page rotation), the same space as PDF.js
// text items. Page indexes are 0-based.

import {
  PDFDocument, PDFName, PDFDict, PDFArray, PDFRef, PDFString, PDFHexString, PDFRawStream, PDFNumber, decodePDFRawStream,
} from "pdf-lib";

const N = (s) => PDFName.of(s);
const tick = () => new Promise((r) => setTimeout(r, 0));

export const DEFAULT_DPI = 200;
const MAX_SIDE = 5000; // px, keeps canvases within browser limits
const MAX_PIXELS = 24e6; // px per page, keeps memory sane on phones

export class RedactError extends Error {
  /** @param {"password"|"wrong-password"|"unreadable"|"invalid"|"failed"} code @param {string} [m] */
  constructor(code, m) { super(m || code); this.name = code === "password" || code === "wrong-password" ? "PasswordException" : "RedactError"; this.code = code; }
}

/**
 * @typedef {{ x: number, y: number, w: number, h: number }} Rect PDF user space, points, origin bottom-left
 * @typedef {{ page: number, rects: Rect[] }} PageRedaction page is 0-based
 * @typedef {"redaction"|"layers"|"form"|"shared"|"unsafe"|"unreadable"} RasterReason
 * @typedef {{ canvas: any, context: any, toJpeg: (quality: number) => Promise<Uint8Array> }} CanvasLike
 * @typedef {{ metadata: boolean, attachments: number, javascript: number, annotations: number, formFields: number, layers: number, bookmarks: boolean }} Removed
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
  try { src = await PDFDocument.load(bytes, { updateMetadata: false }); } catch { src = null; }

  const pdfjs = o.pdfjs || (await import("./engine/pdfjs.js").then((m) => m.loadPdfjs()));
  const task = pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false });
  let view;
  try { view = await task.promise; } catch (e) { task.destroy?.(); throw new RedactError("unreadable", e?.message); }

  try {
    const total = view.numPages;
    const byPage = normaliseRedactions(redactions, total);
    if (src && src.getPageCount() !== total) src = null; // disagreeing parsers: take the safe path

    const removed = src ? survey(src) : { metadata: true, attachments: 0, javascript: 0, annotations: 0, formFields: 0, layers: 0, bookmarks: false };
    /** @type {Record<number, RasterReason>} */
    const reasons = {};
    const srcPages = src?.getPages() || [];
    const hasLayers = !!src?.catalog.get(N("OCProperties"));
    /** @type {Array<{ ok: boolean, forms: Set<string> }>} */
    const usage = [];
    for (let i = 0; i < total; i++) {
      if (!src) { reasons[i] = "unreadable"; continue; }
      const node = srcPages[i].node;
      usage[i] = analysePage(src, node);
      if (byPage.has(i)) reasons[i] = "redaction";
      else if (hasLayers && usesOptionalContent(src, node)) reasons[i] = "layers";
      else if (forms === "flatten" && hasWidgets(src, node)) reasons[i] = "form";
      else if (!usage[i].ok) reasons[i] = "unsafe";
    }
    // A kept page that draws a form XObject also drawn on a rasterised page is rasterised too (repeat until stable).
    for (let changed = !!src; changed;) {
      changed = false;
      const rasterForms = new Set();
      for (let i = 0; i < total; i++) if (reasons[i]) for (const f of usage[i].forms) rasterForms.add(f);
      for (let i = 0; i < total; i++) {
        if (!reasons[i] && [...usage[i].forms].some((f) => rasterForms.has(f))) { reasons[i] = "shared"; changed = true; }
      }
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

// ---------- helpers ----------

const lookup = (doc, o) => (o instanceof PDFRef ? doc.context.lookup(o) : o);
const dictOf = (doc, o) => { const v = lookup(doc, o); return v instanceof PDFDict ? v : v instanceof PDFRawStream ? v.dict : null; };
const arrOf = (doc, o) => { const v = lookup(doc, o); return v instanceof PDFArray ? v.asArray().map((x) => lookup(doc, x)) : []; };
const nameOf = (doc, o) => { const v = lookup(doc, o); return v instanceof PDFName ? v.decodeText() : ""; };
const tagOf = (o) => (o instanceof PDFRef ? o.tag : "");

// ---------- survey: what the source has that will not be carried over ----------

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

/** @param {PDFDocument} doc @returns {Removed} */
function survey(doc) {
  const cat = doc.catalog;
  const info = dictOf(doc, doc.context.trailerInfo.Info);
  const names = dictOf(doc, cat.get(N("Names")));
  // Attachments: unique file specs from the EmbeddedFiles tree, associated files (/AF) anywhere, and file annotations.
  const files = new Set();
  const addFile = (v) => { const o = lookup(doc, v); if (o) files.add(o); };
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
      if (sub !== "Widget" && !(sub === "Link" && webLink(doc, a))) annotations++;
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

// ---------- content and resources ----------

const RES_CATS = ["Font", "XObject", "ExtGState", "ColorSpace", "Pattern", "Shading", "Properties"];
const PAGE_KEYS = new Set(["Type", "Parent", "Resources", "Contents", "MediaBox", "CropBox", "BleedBox", "TrimBox", "ArtBox", "Rotate", "UserUnit", "Group", "Annots"]);
const XOBJECT_DROP = ["AF", "OPI", "Alternates", "Ref", "Metadata", "PieceInfo", "StructParent", "StructParents", "Measure", "PtData"];

/** Decoded bytes of a content stream (or array of them). Throws if a filter can't be decoded. */
function decodeContents(doc, contents) {
  const v = lookup(doc, contents);
  const list = v instanceof PDFArray ? v.asArray().map((x) => lookup(doc, x)) : v ? [v] : [];
  return list.map((s) => {
    if (!(s instanceof PDFRawStream)) throw new Error("not a stream");
    return s.dict.get(N("Filter")) ? decodePDFRawStream(s).decode() : s.contents;
  });
}

/** Every name token in content bytes (a superset of the resource names the content uses). */
function namesIn(chunks) {
  const out = new Set();
  for (const b of chunks) {
    const s = new TextDecoder("latin1").decode(b);
    for (const m of s.matchAll(/\/([^\s()<>[\]{}/%]*)/g)) out.add(m[1].replace(/#([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))));
  }
  return out;
}

/** A new, direct Resources dict holding only the entries whose names appear in `names`. */
function pruneResources(doc, res, names) {
  const r = dictOf(doc, res);
  const out = doc.context.obj({});
  if (!r) return out;
  for (const cat of RES_CATS) {
    const d = dictOf(doc, r.get(N(cat)));
    if (!d) continue;
    const kept = doc.context.obj({});
    for (const [k, v] of d.entries()) if (names.has(k.decodeText())) kept.set(k, v);
    if (kept.keys().length) out.set(N(cat), kept);
  }
  return out;
}

const filtersOf = (doc, d) => {
  const f = lookup(doc, d.get(N("Filter")));
  return f instanceof PDFArray ? f.asArray().map((x) => nameOf(doc, x)) : f ? [nameOf(doc, f)] : [];
};

/** JPEG bytes of an image whose filter chain ends in DCTDecode, with earlier filters undone. Throws if it can't. */
function jpegBytes(doc, s) {
  const fs = filtersOf(doc, s.dict);
  if (fs.length === 1) return s.contents;
  const tmp = s.dict.clone(doc.context);
  tmp.set(N("Filter"), doc.context.obj(fs.slice(0, -1).map((x) => N(x))));
  const parms = lookup(doc, s.dict.get(N("DecodeParms")));
  if (parms instanceof PDFArray) tmp.set(N("DecodeParms"), doc.context.obj(parms.asArray().slice(0, -1)));
  else tmp.delete(N("DecodeParms"));
  return decodePDFRawStream(PDFRawStream.of(tmp, s.contents)).decode();
}

/**
 * Walk what a piece of content uses: its (pruned) resources, form XObjects, patterns, Type 3 fonts, images and
 * their soft masks. With `mutate`, every Resources dict on the way is replaced by its pruned copy and image and
 * form metadata is removed. Returns { ok, forms } where ok=false means something couldn't be checked.
 */
function walkContent(doc, chunks, res, st, mutate) {
  const names = namesIn(chunks);
  const pr = pruneResources(doc, res, names);
  const sub = (cat) => dictOf(doc, pr.get(N(cat)));
  const image = (s, ref) => {
    if (!(s instanceof PDFRawStream) || st.seen.has(s)) return;
    st.seen.add(s);
    const fs = filtersOf(doc, s.dict);
    const dct = fs.indexOf("DCTDecode");
    if (dct >= 0) {
      if (dct !== fs.length - 1) st.ok = false;
      else {
        let jpg;
        try { jpg = jpegBytes(doc, s); } catch { st.ok = false; }
        if (jpg && mutate) {
          const clean = stripJpegMetadata(jpg);
          if ((clean !== jpg || fs.length > 1) && ref instanceof PDFRef) {
            const d = s.dict.clone(doc.context);
            d.set(N("Filter"), N("DCTDecode"));
            const parms = lookup(doc, s.dict.get(N("DecodeParms")));
            if (parms instanceof PDFArray) { const last = parms.asArray().at(-1); if (last) d.set(N("DecodeParms"), last); else d.delete(N("DecodeParms")); }
            d.set(N("Length"), PDFNumber.of(clean.length));
            doc.context.assign(ref, PDFRawStream.of(d, clean));
            s = /** @type {PDFRawStream} */ (doc.context.lookup(ref));
          }
        }
      }
    }
    if (mutate) for (const k of XOBJECT_DROP) s.dict.delete(N(k));
    for (const m of ["SMask", "Mask"]) { const mref = s.dict.get(N(m)); image(lookup(doc, mref), mref); }
  };
  const form = (s, ref) => {
    if (!(s instanceof PDFRawStream)) return;
    if (ref instanceof PDFRef) st.forms.add(tagOf(ref));
    if (st.seen.has(s)) return;
    st.seen.add(s);
    let inner;
    try { inner = decodeContents(doc, s); } catch { st.ok = false; return; }
    const npr = walkContent(doc, [inner[0]], s.dict.get(N("Resources")), st, mutate);
    if (mutate) { s.dict.set(N("Resources"), npr); for (const k of XOBJECT_DROP) s.dict.delete(N(k)); }
  };
  const xo = sub("XObject");
  if (xo) for (const [, ref] of xo.entries()) {
    const s = lookup(doc, ref);
    const kind = s instanceof PDFRawStream ? nameOf(doc, s.dict.get(N("Subtype"))) : "";
    if (kind === "Image") image(s, ref);
    else if (kind === "Form") form(s, ref);
    else st.ok = false; // PostScript or unknown XObject: don't guess
  }
  const pat = sub("Pattern");
  if (pat) for (const [, ref] of pat.entries()) {
    const s = lookup(doc, ref);
    if (s instanceof PDFRawStream) form(s, ref); // tiling pattern: has content and resources like a form
  }
  const fonts = sub("Font");
  if (fonts) for (const [, ref] of fonts.entries()) {
    const f = dictOf(doc, ref);
    if (!f || nameOf(doc, f.get(N("Subtype"))) !== "Type3" || st.seen.has(f)) continue;
    st.seen.add(f);
    const procs = dictOf(doc, f.get(N("CharProcs")));
    let chunks2 = [];
    try { chunks2 = procs ? procs.entries().flatMap(([, p]) => decodeContents(doc, p)) : []; } catch { st.ok = false; continue; }
    const npr = walkContent(doc, chunks2, f.get(N("Resources")), st, mutate);
    if (mutate) f.set(N("Resources"), npr);
  }
  return pr;
}

const resourcesOf = (node) => node.Resources?.() ?? node.get(N("Resources"));

/** Read-only check of a page: can it be cleaned safely, and which form XObjects does it draw? */
function analysePage(doc, node) {
  const st = { ok: true, forms: new Set(), seen: new Set() };
  try { walkContent(doc, decodeContents(doc, node.get(N("Contents"))), resourcesOf(node), st, false); }
  catch { st.ok = false; }
  return st;
}

function usesOptionalContent(doc, node) {
  let used = false;
  const seen = new Set();
  const walk = (res) => {
    const r = dictOf(doc, res);
    if (!r || seen.has(r)) return;
    seen.add(r);
    const p = dictOf(doc, r.get(N("Properties")));
    if (p && p.keys().length) used = true;
    const xo = dictOf(doc, r.get(N("XObject")));
    if (xo) for (const [, ref] of xo.entries()) {
      const d = dictOf(doc, ref);
      if (!d) continue;
      if (d.get(N("OC"))) used = true;
      if (nameOf(doc, d.get(N("Subtype"))) === "Form") walk(d.get(N("Resources")));
    }
  };
  walk(resourcesOf(node));
  return used;
}

function hasWidgets(doc, node) {
  return arrOf(doc, node.get(N("Annots"))).some((a) => a instanceof PDFDict && nameOf(doc, a.get(N("Subtype"))) === "Widget");
}

/** An external web link (http, https or mailto) with no script. Returns the normalised URL or "". */
function webLink(doc, a) {
  const act = dictOf(doc, a.get(N("A")));
  if (!act || nameOf(doc, act.get(N("S"))) !== "URI" || act.get(N("Next"))) return "";
  const u = lookup(doc, act.get(N("URI")));
  return safeUrl(u instanceof PDFString || u instanceof PDFHexString ? u.decodeText() : "");
}

/** Parse a link target; only http, https and mailto survive, in their normalised form. */
export function safeUrl(s) {
  try {
    const u = new URL(String(s).trim());
    return ["http:", "https:", "mailto:"].includes(u.protocol) ? u.href : "";
  } catch { return ""; }
}

/** Make a kept page safe to copy: nothing reachable from it may lead to other pages, scripts or metadata. */
function cleanPage(doc, node) {
  const links = [];
  for (const a of arrOf(doc, node.get(N("Annots")))) {
    if (!(a instanceof PDFDict) || nameOf(doc, a.get(N("Subtype"))) !== "Link") continue;
    const uri = webLink(doc, a);
    const rect = arrOf(doc, a.get(N("Rect"))).map((n) => (n instanceof PDFNumber ? n.asNumber() : NaN));
    if (uri && rect.length === 4 && rect.every(Number.isFinite)) links.push(doc.context.obj({
      Type: "Annot", Subtype: "Link", Rect: rect, Border: [0, 0, 0],
      // Hex string: no escaping issues, whatever characters the URL holds.
      A: { S: "URI", URI: PDFHexString.fromText(uri) },
    }));
  }
  // Resources rebuilt with only what the content uses (also replaces anything inherited from the page tree).
  const st = { ok: true, forms: new Set(), seen: new Set() };
  const res = walkContent(doc, decodeContents(doc, node.get(N("Contents"))), resourcesOf(node), st, true);
  node.set(N("Resources"), res);
  // Inheritable boxes and rotation are made explicit so dropping the parent chain changes nothing.
  for (const k of ["MediaBox", "CropBox", "Rotate"]) {
    if (!node.get(N(k))) { const v = node.getInheritableAttribute?.(N(k)); if (v) node.set(N(k), v); }
  }
  if (links.length) node.set(N("Annots"), doc.context.obj(links)); else node.delete(N("Annots"));
  for (const k of node.keys()) if (!PAGE_KEYS.has(k.decodeText())) node.delete(k);
}

/**
 * Drop APP1 (EXIF, XMP), APP3-APP13, APP15 and COM segments from a JPEG. Keeps APP0, APP2 (ICC) and APP14 (Adobe colour).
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
