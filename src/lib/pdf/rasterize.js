// Render chosen PDF pages to image files (PNG / JPEG / WebP) at a given DPI. PDF.js, in the browser.
import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export const FORMATS = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" };
export const MAX_BYTES = 100 * 1024 * 1024;
const MAX_SIDE = 16000; // stay under browser canvas limits

/** Open a PDF. Returns the document plus close(), which frees the worker (PDF.js v6 destroys via the loading task). */
export async function openPdf(data, password) {
  const task = pdfjs.getDocument({ data: new Uint8Array(data).slice(), password });
  const pdf = await task.promise;
  return { pdf, close: () => task.destroy().catch(() => {}) };
}

/**
 * @param {import("pdfjs-dist").PDFDocumentProxy} doc
 * @param {{ pages:number[], dpi:number, format:"png"|"jpg"|"webp", quality?:number, base:string, onProgress?:(done:number,total:number)=>void, signal?:AbortSignal }} o
 * @returns {Promise<Array<{n:number, name:string, blob:Blob}>>}
 */
export async function rasterize(doc, { pages, dpi, format, quality = 0.9, base, onProgress, signal }) {
  const type = FORMATS[format];
  const pad = String(doc.numPages).length;
  const out = [];
  onProgress?.(0, pages.length);
  for (const n of pages) {
    if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
    const page = await doc.getPage(n);
    let vp = page.getViewport({ scale: dpi / 72 });
    const fit = Math.min(1, MAX_SIDE / Math.max(vp.width, vp.height));
    if (fit < 1) vp = page.getViewport({ scale: (dpi / 72) * fit });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(vp.width); canvas.height = Math.ceil(vp.height);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
    const blob = await new Promise((r, j) => canvas.toBlob((b) => (b ? r(b) : j(new Error("Image too large for this browser"))), type, type === "image/png" ? undefined : quality));
    canvas.width = canvas.height = 0; // free memory early
    page.cleanup();
    const ext = format === "jpg" ? "jpg" : blob.type === "image/webp" ? "webp" : blob.type === "image/png" ? "png" : format;
    out.push({ n, name: `${base}-p${String(n).padStart(pad, "0")}.${ext}`, blob });
    onProgress?.(out.length, pages.length);
  }
  return out;
}
