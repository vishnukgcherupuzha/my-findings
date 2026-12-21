// Redact PDF: remove content for real, in the browser (and in Node tests).
//
// How it works
//   1. Encrypted files are decrypted first with qpdf (the user must know the password).
//   2. Every page with at least one redaction is rasterised: PDF.js renders it to a bitmap, solid black boxes
//      are painted ON THE BITMAP, and the page is replaced by a new page holding only that image. The original
//      content stream, text, fonts, annotations and form widgets of that page are not carried over.
//      A page WITHOUT redactions stays as vectors only if analysis proves its whole resource graph safe. It is
//      rasterised when it uses optional content (layers), has form fields (by default), shares any drawn object
//      with a rasterised page, or holds anything unrecognised or undecodable. Fail closed. `flattenAll` rasterises all.
//   3. Other pages are copied into a brand-new document after cleaning: the page dictionary is rebuilt from an
//      allowlist, its Resources are rebuilt with only the names its content actually uses (so inherited or
//      shared resources that belong to other pages are not copied), annotations are dropped except plain web
//      links (rebuilt from scratch), and XMP / EXIF / associated-file data is removed from images and forms.
//   4. The output catalog is new, so document metadata (Info, XMP), attachments, JavaScript, open actions,
//      layers (OCProperties), forms (AcroForm), bookmarks and incremental-update history are never copied.
// Rects are in PDF user space (points, origin bottom-left, before page rotation), the same space as PDF.js
// text items. Page indexes are 0-based.

import {
  PDFDocument, PDFName, PDFDict, PDFArray, PDFRef, PDFString, PDFHexString, PDFRawStream, PDFNumber, PDFNull, decodePDFRawStream,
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
 * @typedef {"redaction"|"all"|"layers"|"form"|"shared"|"unsafe"|"unreadable"} RasterReason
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
 *   forms?: "flatten"|"remove", flattenAll?: boolean,
 *   pdfjs?: any, createCanvas?: (w: number, h: number) => CanvasLike, wasmUrl?: string,
 *   onProgress?: (done: number, total: number) => void, signal?: AbortSignal,
 * }} [o]
 * @returns {Promise<{ bytes: Uint8Array, rasterised: number[], kept: number[], reasons: Record<number, RasterReason>, notes: Record<number, string>, removed: Removed, pageCount: number }>}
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
    /** @type {Record<number, string>} why a page was judged unsafe (for the summary) */
    const notes = {};
    const srcPages = src?.getPages() || [];
    /** @type {ReturnType<typeof analysePage>[]} */
    const usage = [];
    for (let i = 0; i < total; i++) {
      if (!src) { reasons[i] = "unreadable"; continue; }
      const node = srcPages[i].node;
      usage[i] = analysePage(src, node);
      if (byPage.has(i)) reasons[i] = "redaction";
      else if (o.flattenAll) reasons[i] = "all";
      else if (usage[i].layers) reasons[i] = "layers";
      else if (forms === "flatten" && hasWidgets(src, node)) reasons[i] = "form";
      else if (!usage[i].ok) { reasons[i] = "unsafe"; notes[i] = usage[i].why[0]; }
    }
    // A kept page that draws any form, image, pattern or Type 3 font also drawn on a rasterised page is rasterised too.
    for (let changed = !!src; changed;) {
      changed = false;
      const rasterObjs = new Set();
      for (let i = 0; i < total; i++) if (reasons[i]) for (const x of usage[i].shared) rasterObjs.add(x);
      for (let i = 0; i < total; i++) {
        if (!reasons[i] && [...usage[i].shared].some((x) => rasterObjs.has(x))) { reasons[i] = "shared"; changed = true; }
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
    const kept = Array.from({ length: total }, (_, i) => i).filter((i) => !reasons[i]);
    return { bytes: result, rasterised, kept, reasons, notes, removed, pageCount: total };
  } finally {
    await task.destroy?.().catch?.(() => {});
  }
}

// ---------- helpers ----------

const lookup = (doc, o) => (o instanceof PDFRef ? doc.context.lookup(o) : o);
const dictOf = (doc, o) => { const v = lookup(doc, o); return v instanceof PDFDict ? v : v instanceof PDFRawStream ? v.dict : null; };
const arrOf = (doc, o) => { const v = lookup(doc, o); return v instanceof PDFArray ? v.asArray().map((x) => lookup(doc, x)) : []; };
const nameOf = (doc, o) => { const v = lookup(doc, o); return v instanceof PDFName ? v.decodeText() : ""; };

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
//
// Policy: a page without redactions is kept as vectors ONLY if this analysis proves its whole resource graph safe.
// Anything unrecognised, undecodable, using optional content, or shared with a rasterised page makes the page
// rasterised instead (fail closed).

const RES_CATS = ["Font", "XObject", "ExtGState", "ColorSpace", "Pattern", "Shading", "Properties"];
const PAGE_KEYS = new Set(["Type", "Parent", "Resources", "Contents", "MediaBox", "CropBox", "BleedBox", "TrimBox", "ArtBox", "Rotate", "UserUnit", "Group", "Annots"]);
// Removed from every dictionary reachable from a kept page.
const DROP_KEYS = ["AF", "Metadata", "PieceInfo", "EF", "OPI", "Alternates", "Ref", "StructParent", "StructParents", "Measure", "PtData", "LastModified"];
const CONTENT_KEYS = new Set(["Filter", "DecodeParms", "Length"]);
const EXTGSTATE_OK = new Set(["Type", "LW", "LC", "LJ", "ML", "D", "RI", "OP", "op", "OPM", "Font", "BG", "BG2", "UCR", "UCR2", "TR", "TR2", "HT", "FL", "SM", "SA", "BM", "SMask", "CA", "ca", "AIS", "TK", "UseBlackPtComp", "HTO"]);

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
 * @typedef {{ ok: boolean, layers: boolean, shared: Set<any>, seen: Set<any>, jpegs: Map<any, { ref: any, bytes: Uint8Array }>, why: string[] }} WalkState
 * @returns {WalkState}
 */
const newState = () => ({ ok: true, layers: false, shared: new Set(), seen: new Set(), jpegs: new Map(), why: [] });
const fail = (st, why) => { st.ok = false; st.why.push(why); };

/**
 * Walk everything a piece of content can draw: its (pruned) resources, form XObjects, images and their masks,
 * tiling and shading patterns, ExtGState soft masks and fonts, Type 3 fonts. Records shared objects, optional
 * content and anything it can't vouch for. With `mutate`, Resources dicts on the way are replaced by pruned copies.
 * @param {PDFDocument} doc @param {Uint8Array[]} chunks @param {any} res @param {WalkState} st @param {boolean} mutate
 */
function walkContent(doc, chunks, res, st, mutate) {
  const pr = pruneResources(doc, res, namesIn(chunks));
  const sub = (cat) => dictOf(doc, pr.get(N(cat)));
  const oc = (d) => { if (d?.get(N("OC"))) st.layers = true; };

  const image = (ref) => {
    const s = lookup(doc, ref);
    if (!(s instanceof PDFRawStream)) return fail(st, "image is not a stream");
    st.shared.add(s);
    if (st.seen.has(s)) return;
    st.seen.add(s);
    oc(s.dict);
    const fs = filtersOf(doc, s.dict);
    if (fs.includes("JPXDecode")) return fail(st, "JPEG 2000 image");
    const dct = fs.indexOf("DCTDecode");
    if (dct >= 0) {
      if (dct !== fs.length - 1) return fail(st, "unusual JPEG filter chain");
      let jpg;
      try { jpg = jpegBytes(doc, s); } catch { return fail(st, "JPEG that can't be decoded"); }
      const r = cleanJpeg(jpg);
      if (r.status === "unparseable") return fail(st, "JPEG that can't be parsed");
      if ((r.status === "stripped" || fs.length > 1)) {
        if (!(ref instanceof PDFRef)) return fail(st, "inline JPEG with metadata");
        st.jpegs.set(s, { ref, bytes: r.bytes });
      }
    } else if (fs.some((f) => !["FlateDecode", "LZWDecode", "ASCIIHexDecode", "ASCII85Decode", "RunLengthDecode", "CCITTFaxDecode", "JBIG2Decode"].includes(f))) {
      return fail(st, "unknown image filter");
    }
    for (const m of ["SMask", "Mask"]) {
      const v = s.dict.get(N(m));
      if (v && !(lookup(doc, v) instanceof PDFArray)) image(v);
    }
  };

  const form = (ref) => {
    const s = lookup(doc, ref);
    if (!(s instanceof PDFRawStream)) return fail(st, "form is not a stream");
    st.shared.add(s);
    if (st.seen.has(s)) return;
    st.seen.add(s);
    oc(s.dict);
    let inner;
    try { inner = decodeContents(doc, s); } catch { return fail(st, "content that can't be decoded"); }
    if (!s.dict.get(N("Resources")) && namesIn(inner).size) return fail(st, "form without its own resources");
    const npr = walkContent(doc, inner, s.dict.get(N("Resources")), st, mutate);
    if (mutate) s.dict.set(N("Resources"), npr);
  };

  const extGState = (ref) => {
    const g = dictOf(doc, ref);
    if (!g) return fail(st, "graphics state is not a dictionary");
    if (st.seen.has(g)) return;
    st.seen.add(g);
    for (const [k] of g.entries()) if (!EXTGSTATE_OK.has(k.decodeText())) return fail(st, `unknown graphics state key ${k.decodeText()}`);
    const sm = lookup(doc, g.get(N("SMask")));
    if (sm instanceof PDFDict) {
      if (!sm.get(N("G"))) return fail(st, "soft mask without a group");
      form(sm.get(N("G")));
    } else if (sm && !(sm instanceof PDFName)) return fail(st, "unknown soft mask");
    const f = lookup(doc, g.get(N("Font")));
    if (f instanceof PDFArray) font(f.get(0));
    else if (f) return fail(st, "unknown graphics state font");
  };

  const font = (ref) => {
    const f = dictOf(doc, ref);
    if (!f) return fail(st, "font is not a dictionary");
    if (nameOf(doc, f.get(N("Subtype"))) !== "Type3") return;
    st.shared.add(f);
    if (st.seen.has(f)) return;
    st.seen.add(f);
    const procs = dictOf(doc, f.get(N("CharProcs")));
    let chunks2 = [];
    try { chunks2 = procs ? procs.entries().flatMap(([, p]) => decodeContents(doc, p)) : []; } catch { return fail(st, "Type 3 glyphs that can't be decoded"); }
    if (!f.get(N("Resources")) && namesIn(chunks2).size) return fail(st, "Type 3 font without its own resources");
    const npr = walkContent(doc, chunks2, f.get(N("Resources")), st, mutate);
    if (mutate) f.set(N("Resources"), npr);
  };

  const xo = sub("XObject");
  if (xo) for (const [, ref] of xo.entries()) {
    const kind = nameOf(doc, dictOf(doc, ref)?.get(N("Subtype")));
    if (kind === "Image") image(ref);
    else if (kind === "Form") form(ref);
    else fail(st, `unknown XObject ${kind || "type"}`);
  }
  const pat = sub("Pattern");
  if (pat) for (const [, ref] of pat.entries()) {
    const p = lookup(doc, ref);
    if (p instanceof PDFRawStream) form(ref); // tiling pattern: content and resources like a form
    else if (p instanceof PDFDict) { if (p.get(N("ExtGState"))) extGState(p.get(N("ExtGState"))); } // shading pattern
    else fail(st, "unknown pattern");
  }
  const gs = sub("ExtGState");
  if (gs) for (const [, ref] of gs.entries()) extGState(ref);
  const fonts = sub("Font");
  if (fonts) for (const [, ref] of fonts.entries()) font(ref);
  const props = sub("Properties");
  if (props) for (const [, ref] of props.entries()) {
    const t = nameOf(doc, dictOf(doc, ref)?.get(N("Type")));
    if (t === "OCG" || t === "OCMD") st.layers = true;
  }
  return pr;
}

const resourcesOf = (node) => node.Resources?.() ?? node.get(N("Resources"));

/** Read-only check of a page: can it be kept as vectors, does it use layers, which objects does it draw? */
function analysePage(doc, node) {
  const st = newState();
  try {
    const chunks = decodeContents(doc, node.get(N("Contents")));
    walkContent(doc, chunks, resourcesOf(node), st, false);
    if (!resourcesOf(node) && namesIn(chunks).size) fail(st, "page without resources");
  } catch { fail(st, "page content that can't be decoded"); }
  for (const a of arrOf(doc, node.get(N("Annots")))) if (a instanceof PDFDict && a.get(N("OC"))) st.layers = true;
  return st;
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

/** Make a kept page safe to copy. Only called for pages analysePage() passed. */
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
  const st = newState();
  const res = walkContent(doc, decodeContents(doc, node.get(N("Contents"))), resourcesOf(node), st, true);
  node.set(N("Resources"), res);
  // JPEGs: metadata stripped, filter chain collapsed to a single DCTDecode.
  for (const [s, { ref, bytes }] of st.jpegs) {
    const d = s.dict.clone(doc.context);
    d.set(N("Filter"), N("DCTDecode"));
    const parms = lookup(doc, s.dict.get(N("DecodeParms")));
    const last = parms instanceof PDFArray ? parms.asArray().at(-1) : null;
    if (last && !(lookup(doc, last) instanceof PDFNull)) d.set(N("DecodeParms"), last); else d.delete(N("DecodeParms"));
    d.set(N("Length"), PDFNumber.of(bytes.length));
    doc.context.assign(ref, PDFRawStream.of(d, bytes));
  }
  // Inheritable boxes and rotation are made explicit so dropping the parent chain changes nothing.
  for (const k of ["MediaBox", "CropBox", "Rotate"]) {
    if (!node.get(N(k))) { const v = node.getInheritableAttribute?.(N(k)); if (v) node.set(N(k), v); }
  }
  if (links.length) node.set(N("Annots"), doc.context.obj(links)); else node.delete(N("Annots"));
  for (const k of node.keys()) if (!PAGE_KEYS.has(k.decodeText())) node.delete(k);
  // Content streams keep only their filter and length.
  for (const c of [lookup(doc, node.get(N("Contents")))].flatMap((v) => (v instanceof PDFArray ? v.asArray().map((x) => lookup(doc, x)) : [v]))) {
    if (c instanceof PDFRawStream) for (const k of c.dict.keys()) if (!CONTENT_KEYS.has(k.decodeText())) c.dict.delete(k);
  }
  scrubGraph(doc, node);
}

/** Delete metadata-like keys from every dictionary reachable from a kept page (never following Parent). */
function scrubGraph(doc, node) {
  const seen = new Set();
  const visit = (o) => {
    const v = lookup(doc, o);
    if (!v || seen.has(v)) return;
    seen.add(v);
    if (v instanceof PDFArray) return v.asArray().forEach(visit);
    const d = v instanceof PDFRawStream ? v.dict : v instanceof PDFDict ? v : null;
    if (!d) return;
    for (const k of DROP_KEYS) d.delete(N(k));
    for (const [k, x] of d.entries()) if (k.decodeText() !== "Parent") visit(x);
  };
  visit(node);
}

/**
 * Remove metadata from a JPEG: APP1 (EXIF, XMP), APP2 unless ICC_PROFILE, APP3-APP13, APP15, COM, and anything
 * after EOI. Keeps APP0, ICC profiles and APP14 (Adobe colour).
 * @param {Uint8Array} b
 * @returns {{ status: "clean"|"stripped"|"unparseable", bytes: Uint8Array }}
 */
export function cleanJpeg(b) {
  const bad = { status: /** @type {const} */ ("unparseable"), bytes: b };
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return bad;
  const parts = [b.subarray(0, 2)];
  let i = 2, changed = false;
  for (;;) {
    if (i >= b.length || b[i] !== 0xff) return bad;
    let j = i;
    while (j < b.length && b[j] === 0xff) j++; // fill bytes
    if (j > i + 1) changed = true;
    if (j >= b.length) return bad;
    const m = b[j];
    if (m === 0xd9) { // EOI
      parts.push(new Uint8Array([0xff, 0xd9]));
      if (b.length > j + 1) changed = true; // trailing data dropped
      break;
    }
    if (m === 0x00 || (m >= 0xd0 && m <= 0xd7) || m === 0x01) return bad; // not expected between segments
    if (j + 3 > b.length) return bad;
    const len = (b[j + 1] << 8) | b[j + 2];
    const end = j + 1 + len;
    if (len < 2 || end > b.length) return bad;
    const seg = b.subarray(j - 1, end); // 0xFF, marker, length, body
    const body = b.subarray(j + 3, end);
    const icc = m === 0xe2 && String.fromCharCode(...body.subarray(0, 12)) === "ICC_PROFILE\0";
    const drop = m === 0xe1 || (m === 0xe2 && !icc) || (m >= 0xe3 && m <= 0xed) || m === 0xef || m === 0xfe;
    if (drop) changed = true; else parts.push(seg);
    i = end;
    if (m === 0xda) { // start of scan: entropy-coded data runs to the next real marker
      let k = i;
      while (k + 1 < b.length && !(b[k] === 0xff && b[k + 1] !== 0x00 && !(b[k + 1] >= 0xd0 && b[k + 1] <= 0xd7))) k++;
      if (k + 1 >= b.length) return bad; // no EOI
      parts.push(b.subarray(i, k));
      i = k;
    }
  }
  if (!changed) return { status: "clean", bytes: b };
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return { status: "stripped", bytes: out };
}

/** Back-compat helper: the cleaned JPEG, or the input unchanged if it can't be parsed. */
export const stripJpegMetadata = (/** @type {Uint8Array} */ b) => cleanJpeg(b).bytes;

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
