// Screenshot scrubber and Image to text: on-device text recognition (tesseract.js, Apache-2.0). Load this module with a dynamic import
// so nothing below is downloaded until someone uses the tool.
//
// Self-hosted, no CDN: tesseract.js defaults to jsDelivr for its worker, wasm core and language data. Every one of
// those is set explicitly here to a file built into our own site (Vite `?url` assets, same origin):
//   - worker script: tesseract.js/dist/worker.min.js
//   - core: LSTM-only builds (SIMD, or plain for old browsers). The .wasm.js files carry the wasm inside them.
//   - English data: tessdata_fast eng.traineddata, gzipped, in public/ocr/tessdata-fast-eng/ (fixed name, since
//     tesseract builds "<langPath>/eng.traineddata.gz"; see NOTICE.txt there). cacheMethod "none": nothing is
//     written to IndexedDB, the browser's HTTP cache handles repeat visits.
//   - Other languages (Image to text): same layout, one folder each (LANG_PATHS). A language's file is requested
//     only when something is read in that language; switching language starts a fresh worker.
import { createWorker, OEM } from "tesseract.js";
import { flatten } from "./ocr-flatten.js";
import workerPath from "tesseract.js/dist/worker.min.js?url";
import coreSimd from "tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url";
import corePlain from "tesseract.js-core/tesseract-core-lstm.wasm.js?url";

/** @typedef {{ x: number, y: number, w: number, h: number }} Rect */
/** @typedef {{ words: { text: string, bbox: Rect, confidence: number, line: number }[], lines: { text: string, bbox: Rect, words: number[] }[] }} OcrResult */

// Smallest wasm module using a SIMD instruction (same bytes as wasm-feature-detect's simd check).
const SIMD = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);
const hasSimd = () => { try { return WebAssembly.validate(SIMD); } catch { return false; } };

/** Folder of each language's gzipped tessdata_fast file (public/ocr/…, NOTICE.txt in each). */
export const LANG_PATHS = { eng: "/ocr/tessdata-fast-eng", hin: "/ocr/tessdata-fast-hin", mal: "/ocr/tessdata-fast-mal" };
export const LANG_PATH = LANG_PATHS.eng;
let workerP = null;
let workerLang = null;
let progressCb = null;

const abs = (u) => new URL(u, location.href).href;

function getWorker(lang) {
  if (workerP && workerLang !== lang) { const w = workerP; workerP = null; w.then((x) => x.terminate()).catch(() => {}); }
  workerLang = lang;
  workerP ??= (async () => {
    return createWorker(lang, OEM.LSTM_ONLY, {
      workerPath: abs(workerPath),
      corePath: abs(hasSimd() ? coreSimd : corePlain),
      langPath: abs(LANG_PATHS[lang]),
      workerBlobURL: false,
      cacheMethod: "none",
      gzip: true,
      logger: (m) => progressCb?.(m),
    });
  })().catch((e) => { workerP = null; throw e; });
  return workerP;
}

/**
 * Read the text in a picture.
 * @param {HTMLCanvasElement|OffscreenCanvas|ImageBitmap} image
 * @param {{ lang?: keyof typeof LANG_PATHS, onProgress?: (p: { stage: "load"|"read", progress: number }) => void, signal?: AbortSignal }} [opts]
 * @returns {Promise<OcrResult>}
 */
export async function recognise(image, { lang = "eng", onProgress, signal } = {}) {
  const abort = () => new DOMException("Stopped", "AbortError");
  if (signal?.aborted) throw abort();
  if (!LANG_PATHS[lang]) throw new Error(`Unknown language: ${lang}`);
  progressCb = (m) => onProgress?.({ stage: m.status === "recognizing text" ? "read" : "load", progress: m.progress || 0 });
  onProgress?.({ stage: "load", progress: 0 });
  const stop = new Promise((_, rej) => signal?.addEventListener("abort", () => {
    const w = workerP; workerP = null; // a running job can't be cancelled, so end the worker
    w?.then((x) => x.terminate()).catch(() => {});
    rej(abort());
  }, { once: true }));
  const run = (async () => {
    const worker = await getWorker(lang);
    const { data } = await worker.recognize(image, {}, { blocks: true, text: false });
    return flatten(data);
  })();
  // Once stopped, `run` rejects when its worker is terminated and nobody awaits it any more: swallow that one.
  run.catch(() => {});
  try { return await Promise.race([run, stop]); } finally { progressCb = null; }
}

/** Free the worker and its memory (about 40 MB) when the tool is closed. */
export async function release() {
  const w = workerP; workerP = null;
  if (w) await w.then((x) => x.terminate()).catch(() => {});
}
