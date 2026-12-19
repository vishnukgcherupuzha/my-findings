// Render PDF pages to images for on-page previews (Compress PDF workspace). PDF.js, in the browser.
import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

/**
 * @param {Uint8Array|ArrayBuffer} data
 * @param {{ scale?: number, password?: string, onPage?: (i:number, page:{w:number,h:number,src:string}) => void, signal?: AbortSignal }} opts
 * @returns {Promise<Array<{w:number,h:number,src:string}>>} w/h in CSS px at 100%, src = object URL (JPEG)
 */
export async function renderPages(data, { scale = 1.5, password, onPage, signal } = {}) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(data).slice(), password }).promise;
  const out = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      if (signal?.aborted) break;
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 96 / 72 });
      const vp = page.getViewport({ scale: (96 / 72) * scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(vp.width); canvas.height = Math.ceil(vp.height);
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
      const blob = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.85));
      const p = { w: base.width, h: base.height, src: URL.createObjectURL(blob) };
      out.push(p); onPage?.(n - 1, p);
      page.cleanup();
    }
  } finally { doc.destroy(); }
  return out;
}

export const revokePages = (pages) => pages?.forEach((p) => URL.revokeObjectURL(p.src));
