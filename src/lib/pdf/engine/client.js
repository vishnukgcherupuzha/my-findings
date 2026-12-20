// Main-thread side of the PDF engine. Everything here is local: files are read with File.arrayBuffer(),
// handed to our own Web Worker and to PDF.js, and results come back as Blobs. Nothing is sent over the network.
import { openPdf } from "./pdfjs.js";
import { createThumbnailer } from "./thumbs.js";

export const MAX_BYTES = 200 * 1024 * 1024;

/** @type {Worker | null} */
let worker = null;
let seq = 0;
/** @type {Map<number, { resolve: (v: any) => void, reject: (e: any) => void, onProgress?: (p: { done: number, total: number }) => void }>} */
const calls = new Map();

function call(msg, transfer = [], onProgress) {
  if (!worker) {
    worker = new Worker(new URL("./pdf.worker.js", import.meta.url), { type: "module" });
    worker.onmessage = (e) => {
      const c = calls.get(e.data.id);
      if (!c) return;
      if (e.data.progress) return c.onProgress?.(e.data.progress);
      calls.delete(e.data.id);
      if (e.data.ok) c.resolve(e.data.result);
      else c.reject(Object.assign(new Error(e.data.error.message), { code: e.data.error.code }));
    };
    worker.onerror = (e) => {
      for (const c of calls.values()) c.reject(new Error(e.message || "PDF worker failed"));
      calls.clear();
      worker?.terminate(); worker = null;
    };
  }
  const id = ++seq;
  return new Promise((resolve, reject) => {
    calls.set(id, { resolve, reject, onProgress });
    /** @type {Worker} */ (worker).postMessage({ id, ...msg }, transfer);
  });
}

/** @typedef {{ w: number, h: number, rot: number }} PageInfo */
/**
 * @typedef {{ key: string, name: string, base: string, size: number, pages: PageInfo[], hasForm: boolean, hasOutline: boolean,
 *   thumbs: ReturnType<typeof createThumbnailer> | null, pdf: import("pdfjs-dist").PDFDocumentProxy | null, dispose: () => void }} Source
 */

export const isPdfFile = (/** @type {File} */ f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);
export const baseName = (/** @type {string} */ name) => name.replace(/\.pdf$/i, "").trim() || "document";

/** Friendly message for a file that couldn't be used. */
export function problemMessage(/** @type {any} */ e, name) {
  if (e?.code === "not-pdf") return `"${name}" isn't a PDF.`;
  if (e?.code === "too-big") return `"${name}" is larger than ${MAX_BYTES / 1048576} MB.`;
  if (e?.code === "encrypted") return `"${name}" is password-protected, so it can't be changed here. Save a copy without the password, then add that.`;
  if (e?.code === "damaged") return `"${name}" looks damaged and couldn't be read.`;
  return `"${name}" couldn't be opened.`;
}

let keySeq = 0;
/**
 * Read a PDF file and get it ready: page info (pdf-lib, in the worker) and thumbnails (PDF.js).
 * Throws an Error with .code "not-pdf" | "too-big" | "encrypted" | "damaged".
 * @param {File} file
 * @returns {Promise<Source>}
 */
export async function loadSource(file) {
  if (!isPdfFile(file)) throw Object.assign(new Error("not-pdf"), { code: "not-pdf" });
  if (file.size > MAX_BYTES) throw Object.assign(new Error("too-big"), { code: "too-big" });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const key = `s${++keySeq}`;
  const view = bytes.slice(); // the worker copy is transferred
  const info = await call({ op: "open", key, bytes: view }, [view.buffer]);
  let pdf = null, close = null;
  try { ({ pdf, close } = await openPdf(bytes)); } catch { /* thumbnails are optional: pages still assemble */ }
  const thumbs = pdf ? createThumbnailer(pdf) : null;
  return {
    key, name: file.name, base: baseName(file.name), size: file.size, ...info, pdf, thumbs,
    dispose() { thumbs?.destroy(); close?.(); call({ op: "close", key }).catch(() => {}); },
  };
}

/**
 * Build one or more PDFs in the worker.
 * @param {Array<{ pages: import("./assemble.js").PageSpec[], title?: string }>} outputs
 * @param {(p: { done: number, total: number }) => void} [onProgress]
 * @returns {Promise<Uint8Array[]>}
 */
export const buildPdfs = (outputs, onProgress) => call({ op: "build", outputs }, [], onProgress);

export { downloadBlob, pdfBlob, pdfFileName, fmtBytes, plural } from "./files.js";
