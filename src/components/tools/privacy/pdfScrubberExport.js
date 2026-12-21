// Clean PDF export for the PDF scrubber. Loaded only when the user exports.
// Uses the shared redactPdf (src/lib/pdf/redact.js, Redact PDF tool) when it's in the build. Until then, a stopgap
// with the same signature that keeps no part of the source file: EVERY page is rendered to an image (180 dpi) with
// the hidden matches painted out, and the new PDF holds only those images. No text, links, annotations, form
// fields, layers, attachments, scripts or metadata survive.
import { openPdf } from "../../../lib/pdf/engine/pdfjs.js";
import { toUserSpace } from "../../../lib/pdf/textmap.js";

const shared = import.meta.glob("../../../lib/pdf/redact.js");

/** @typedef {{ x: number, y: number, w: number, h: number }} Rect */

/**
 * @param {Uint8Array} bytes
 * @param {{ redactions: { page: number, rects: Rect[] }[], password?: string }} opts page is 0-based
 * @returns {Promise<{ bytes: Uint8Array, rasterised: number[], removed: Record<string, boolean> }>}
 */
export async function redactPdf(bytes, opts) {
  const load = shared["../../../lib/pdf/redact.js"];
  if (load) {
    // Our rects are relative to each page's view box (textmap subtracts its origin); the shared redactPdf paints in
    // absolute PDF user space. Add the origin back, or boxes miss on pages whose CropBox doesn't start at 0,0.
    const { pdf, close } = await openPdf(bytes, opts.password);
    let redactions;
    try {
      redactions = await toUserSpace(pdf, opts.redactions);
    } finally { await close?.(); }
    // The shared redactPdf flattens every page; report all of them so the UI never says "no page needed changing".
    const res = await (/** @type {any} */ (await load())).redactPdf(bytes, { ...opts, redactions });
    return { ...res, rasterised: res.rasterised ?? Array.from({ length: res.pageCount }, (_, i) => i) };
  }
  return rasteriseAll(bytes, opts);
}

const SCALE = 180 / 72;
const PAD = 1.5; // points around each box, so antialiased glyph edges go too

async function rasterise(pdf, n, rects, out) {
  const page = await pdf.getPage(n);
  const base = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: SCALE });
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
  const blob = await new Promise((res) => canvas.toBlob(res, "image/jpeg", 0.9));
  canvas.width = canvas.height = 0;
  const img = await out.embedJpg(await blob.arrayBuffer());
  out.addPage([base.width, base.height]).drawImage(img, { x: 0, y: 0, width: base.width, height: base.height });
}

async function rasteriseAll(bytes, { redactions, password }) {
  const { PDFDocument } = await import("pdf-lib");
  const byPage = new Map(redactions.map((r) => [r.page, r.rects || []]));
  const out = await PDFDocument.create({ updateMetadata: false });
  const { pdf, close } = await openPdf(bytes, password);
  const rasterised = [];
  try {
    for (let i = 0; i < pdf.numPages; i++) { await rasterise(pdf, i + 1, byPage.get(i) || [], out); rasterised.push(i); }
  } finally { await close(); }
  return {
    bytes: await out.save(),
    rasterised,
    removed: { metadata: true, attachments: true, javascript: true, annotations: true, formFields: true, layers: true },
  };
}
