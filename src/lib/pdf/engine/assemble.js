// Page assembly with pdf-lib: the core of Merge, Split and Organise. Pure functions with no DOM access,
// so they run inside the PDF Web Worker (pdf.worker.js) and in Node unit tests.
//
// What survives: pages are copied as they are (text, vectors, images, fonts, annotations, links to websites).
// Rotation is lossless: only the page's /Rotate value changes, nothing is re-rendered.
// Form fields are kept fillable by rebuilding the form from the copied fields (keepFormFields).
// What doesn't survive: bookmarks (outline), links that jump to another page, and document-level metadata and
// attachments, because pdf-lib copies pages, not whole documents.

import { PDFDict, PDFDocument, PDFName, PDFObjectCopier, PDFRef, degrees } from "pdf-lib";

/** Error with a machine-readable code: "encrypted" | "damaged". */
export class PdfError extends Error {
  /** @param {"encrypted"|"damaged"} code @param {string} [message] */
  constructor(code, message) { super(message || code); this.name = "PdfError"; this.code = code; }
}

const norm = (deg) => ((Math.round(deg / 90) * 90) % 360 + 360) % 360;

/**
 * Load a PDF with pdf-lib and describe its pages.
 * @param {Uint8Array|ArrayBuffer} bytes
 * @returns {Promise<{ doc: PDFDocument, info: { pages: Array<{ w: number, h: number, rot: number }>, hasForm: boolean, hasOutline: boolean } }>}
 */
export async function inspect(bytes) {
  let doc;
  try {
    doc = await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (e) {
    if (e?.constructor?.name === "EncryptedPDFError" || /encrypt/i.test(e?.message || "")) throw new PdfError("encrypted");
    throw new PdfError("damaged", e?.message);
  }
  let pages;
  try { pages = doc.getPages(); } catch (e) { throw new PdfError("damaged", e?.message); }
  if (!pages.length) throw new PdfError("damaged", "No pages");
  let hasForm = false;
  try { hasForm = doc.getForm().getFields().length > 0; } catch { hasForm = !!doc.catalog.get(PDFName.of("AcroForm")); }
  const hasOutline = !!doc.catalog.get(PDFName.of("Outlines"));
  return {
    doc,
    info: {
      pages: pages.map((p) => {
        const box = p.getCropBox();
        return { w: box.width, h: box.height, rot: norm(p.getRotation().angle) };
      }),
      hasForm, hasOutline,
    },
  };
}

/**
 * @typedef {{ src: string, index: number, rotate?: number } | { blank: { w: number, h: number }, rotate?: number }} PageSpec
 *   src = key of a loaded document, index = 0-based page, rotate = extra clockwise degrees (multiple of 90).
 */

/**
 * Build one new PDF from pages of loaded documents, in the given order.
 * @param {Map<string, PDFDocument>} docs
 * @param {PageSpec[]} specs
 * @param {{ title?: string, onPage?: () => void }} [opts]
 * @returns {Promise<Uint8Array>}
 */
export async function assemble(docs, specs, { title, onPage } = {}) {
  const out = await PDFDocument.create();
  /** @type {any[]} */
  const placed = new Array(specs.length);

  // Copy pages per source in batches (shared fonts and images are copied once per batch).
  // pdf-lib returns the same copy for a repeated index within one call, so repeats go into later rounds.
  /** @type {Map<string, number[]>} */
  const bySrc = new Map();
  specs.forEach((s, i) => { if ("src" in s) (bySrc.get(s.src) || bySrc.set(s.src, []).get(s.src)).push(i); });
  for (const [src, idxs] of bySrc) {
    const doc = docs.get(src);
    if (!doc) throw new Error(`Unknown document ${src}`);
    let todo = idxs;
    while (todo.length) {
      const seen = new Set(), round = [], later = [];
      for (const i of todo) {
        const n = /** @type {{index:number}} */ (specs[i]).index;
        if (seen.has(n)) later.push(i); else { seen.add(n); round.push(i); }
      }
      const copies = await out.copyPages(doc, round.map((i) => /** @type {{index:number}} */ (specs[i]).index));
      round.forEach((i, k) => { placed[i] = copies[k]; });
      todo = later;
    }
  }

  specs.forEach((s, i) => {
    const page = "blank" in s ? out.addPage([s.blank.w, s.blank.h]) : out.addPage(placed[i]);
    if (s.rotate) page.setRotation(degrees(norm(page.getRotation().angle + s.rotate)));
    onPage?.();
  });

  keepFormFields(out, [...bySrc.keys()].map((k) => /** @type {PDFDocument} */ (docs.get(k))));
  if (title) out.setTitle(title);
  return out.save({ useObjectStreams: true });
}

/**
 * Pages come across with their form widgets, but the document-level form (AcroForm) doesn't, so fields would look
 * right yet not be fillable. Rebuild an AcroForm that lists the copied fields, with the first source's default font
 * resources, so the fields stay fillable.
 * @param {PDFDocument} out @param {PDFDocument[]} sources
 */
function keepFormFields(out, sources) {
  const ctx = out.context, Parent = PDFName.of("Parent");
  /** @type {Map<string, PDFRef>} */
  const roots = new Map();
  for (const page of out.getPages()) {
    const annots = page.node.Annots();
    if (!annots) continue;
    for (let i = 0; i < annots.size(); i++) {
      let ref = annots.get(i);
      if (!(ref instanceof PDFRef)) continue;
      let dict = ctx.lookup(ref);
      if (!(dict instanceof PDFDict) || dict.get(PDFName.of("Subtype"))?.toString() !== "/Widget") continue;
      for (let hops = 0; dict.get(Parent) instanceof PDFRef && hops < 32; hops++) {
        ref = /** @type {PDFRef} */ (dict.get(Parent));
        dict = ctx.lookup(ref);
        if (!(dict instanceof PDFDict)) break;
      }
      roots.set(ref.tag, ref);
    }
  }
  if (!roots.size) return;
  const form = ctx.obj({ Fields: [...roots.values()] });
  const src = sources.find((d) => d.catalog.get(PDFName.of("AcroForm")));
  const srcForm = src && src.catalog.lookup(PDFName.of("AcroForm"));
  if (src && srcForm instanceof PDFDict) {
    const copier = PDFObjectCopier.for(src.context, ctx);
    for (const key of ["DA", "DR", "NeedAppearances"]) {
      const v = srcForm.get(PDFName.of(key));
      if (v) form.set(PDFName.of(key), copier.copy(v));
    }
  }
  out.catalog.set(PDFName.of("AcroForm"), ctx.register(form));
}
