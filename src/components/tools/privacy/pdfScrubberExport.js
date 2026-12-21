// Clean PDF export for the PDF scrubber. Loaded only when the user exports.
// Uses the shared redactPdf (src/lib/pdf/redact.js, Redact PDF tool) when it's in the build; until then a local
// fallback with the same signature: every page with a hidden match is rendered to an image with the matches painted
// out, so their text is gone rather than covered. Other pages are copied into a fresh document (no Info/XMP
// metadata, attachments or document JavaScript). Encrypted files can't be copied by pdf-lib, so all pages are imaged.
import { openPdf } from "../../../lib/pdf/engine/pdfjs.js";

const shared = import.meta.glob("../../../lib/pdf/redact.js");

/** @typedef {{ x: number, y: number, w: number, h: number }} Rect */

/**
 * @param {Uint8Array} bytes
 * @param {{ redactions: { page: number, rects: Rect[] }[], password?: string }} opts page is 0-based
 * @returns {Promise<{ bytes: Uint8Array, rasterised: number[], removed: Record<string, boolean> }>}
 */
export async function redactPdf(bytes, opts) {
  const load = shared["../../../lib/pdf/redact.js"];
  if (load) return (/** @type {any} */ (await load())).redactPdf(bytes, opts);
  return redactFallback(bytes, opts);
}

const PAD = 1.5; // points around each box, so antialiased edges of glyphs go too

async function rasterise(pdf, n, rects, out) {
  const page = await pdf.getPage(n);
  const base = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: 2 }); // 144 dpi
  const [vx, vy] = page.view;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(vp.width); canvas.height = Math.ceil(vp.height);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
  ctx.fillStyle = "#000";
  const [a, b, c, d, e, f] = vp.transform; // PDF user space -> canvas pixels
  const at = (x, y) => [a * x + c * y + e, b * x + d * y + f];
  for (const r of rects) {
    const [x1, y1] = at(vx + r.x - PAD, vy + r.y - PAD), [x2, y2] = at(vx + r.x + r.w + PAD, vy + r.y + r.h + PAD);
    ctx.fillRect(Math.floor(Math.min(x1, x2)), Math.floor(Math.min(y1, y2)), Math.ceil(Math.abs(x2 - x1)) + 1, Math.ceil(Math.abs(y2 - y1)) + 1);
  }
  page.cleanup();
  const blob = await new Promise((res) => canvas.toBlob(res, "image/jpeg", 0.92));
  canvas.width = canvas.height = 0;
  const img = await out.embedJpg(await blob.arrayBuffer());
  const p = out.addPage([base.width, base.height]);
  p.drawImage(img, { x: 0, y: 0, width: base.width, height: base.height });
}

async function redactFallback(bytes, { redactions, password }) {
  const { PDFDocument } = await import("pdf-lib");
  const byPage = new Map(redactions.filter((r) => r.rects?.length).map((r) => [r.page, r.rects]));
  let src = null;
  try { src = await PDFDocument.load(bytes, { updateMetadata: false }); } catch { src = null; }
  const out = await PDFDocument.create({ updateMetadata: false });
  const { pdf, close } = await openPdf(bytes, password);
  const rasterised = [];
  try {
    const keep = src ? [...Array(pdf.numPages).keys()].filter((i) => !byPage.has(i)) : [];
    const copied = new Map(keep.length ? (await out.copyPages(src, keep)).map((p, k) => [keep[k], p]) : []);
    for (let i = 0; i < pdf.numPages; i++) {
      if (copied.has(i)) { out.addPage(copied.get(i)); continue; }
      await rasterise(pdf, i + 1, byPage.get(i) || [], out);
      rasterised.push(i);
    }
  } finally { await close(); }
  return {
    bytes: await out.save(),
    rasterised,
    removed: { metadata: true, attachments: true, javascript: true, annotations: false, formFields: false, layers: false },
  };
}
