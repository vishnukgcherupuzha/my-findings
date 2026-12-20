// The one place PDF.js is set up. Loaded lazily, so pages that never open a PDF never download it.
// PDF.js parses in its own Web Worker; we only render (thumbnails, previews) on the main thread.

/** @type {Promise<typeof import("pdfjs-dist")> | null} */
let ready = null;

/** Load PDF.js and point it at its worker (once per page). */
export function loadPdfjs() {
  ready ||= Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]).then(([pdfjs, worker]) => {
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    return pdfjs;
  });
  return ready;
}

/**
 * Open a PDF with PDF.js. The bytes are copied, because PDF.js takes ownership of the buffer it is given.
 * @param {ArrayBuffer|Uint8Array} data
 * @param {string} [password]
 * @returns {Promise<{ pdf: import("pdfjs-dist").PDFDocumentProxy, close: () => Promise<void> }>}
 */
export async function openPdf(data, password) {
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({ data: new Uint8Array(data).slice(), password, isEvalSupported: false });
  try {
    const pdf = await task.promise;
    return { pdf, close: () => task.destroy().catch(() => {}) };
  } catch (e) {
    task.destroy().catch(() => {});
    throw e;
  }
}

/** True when PDF.js refused to open a file because it needs a (different) password. */
export const isPasswordError = (e) => e?.name === "PasswordException";
