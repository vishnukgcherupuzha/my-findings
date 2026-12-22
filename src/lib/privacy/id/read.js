// ID photo protector: read one page (codes first, then text) and return suggested boxes. The heavy readers load on first use.
import { ocrScale, scaleOcr } from "../boxes.js";
import { growBarcode, suggest } from "./suggest.js";

const CODE_SIDE = 2400;

function copy(src, w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  const x = c.getContext("2d", { willReadFrequently: true });
  x.imageSmoothingQuality = "high"; x.drawImage(src, 0, 0, c.width, c.height);
  return { c, x };
}

/** Barcodes and QR codes, in picture pixels. */
async function findCodes(canvas) {
  const { readCodes } = await import("../codes.js");
  const k = Math.min(1, CODE_SIDE / Math.max(canvas.width, canvas.height)), { c, x } = copy(canvas, canvas.width * k, canvas.height * k);
  const img = x.getImageData(0, 0, c.width, c.height);
  c.width = c.height = 0;
  return (await readCodes(img)).map((f) => {
    const b = /qr|matrix|aztec/i.test(f.format) ? f.box : growBarcode(img, f.box);
    return { ...f, box: { x: b.x / k, y: b.y / k, w: b.w / k, h: b.h / k } };
  });
}

/**
 * @param {HTMLCanvasElement} canvas @param {{ signal: AbortSignal, onProgress: (share: number) => void }} o
 * @returns {Promise<{ suggestions: import("./suggest.js").Suggestion[], ocr: any, failed: ""|"text"|"codes" }>} failed: the reader that didn't work, so the page can say so
 */
export async function readPage(canvas, { signal, onProgress }) {
  /** @type {""|"text"|"codes"} */
  let failed = "";
  let codes = [], ocr = { words: [], lines: [] };
  try { codes = await findCodes(canvas); } catch { failed = "codes"; }
  signal.throwIfAborted();
  try {
    const k = ocrScale(canvas.width, canvas.height), { c, x } = copy(canvas, canvas.width * k, canvas.height * k);
    // Bars and squares next to text make the text reader treat the whole card as a picture, so hide them from it.
    x.fillStyle = "#e6e6e6";
    for (const { box: b } of codes) { const m = Math.min(b.w, b.h) * 0.12 * k; x.fillRect(b.x * k - m, b.y * k - m, b.w * k + m * 2, b.h * k + m * 2); }
    const { recognise } = await import("../ocr.js");
    ocr = scaleOcr(await recognise(c, { signal, onProgress: (p) => onProgress(p.stage === "read" ? 0.3 + p.progress * 0.7 : p.progress * 0.3) }), k);
    c.width = c.height = 0;
  } catch (e) {
    if (signal.aborted) throw e;
    failed = "text";
  }
  return { suggestions: suggest({ ocr, codes, size: { w: canvas.width, h: canvas.height } }), ocr, failed };
}
