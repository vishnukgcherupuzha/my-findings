import { PDFArray, PDFDict, PDFRef, PDFStream } from "pdf-lib";

const MAX_OBJECT = 8388607; // the largest object number the PDF format allows

/**
 * Delete every object nothing points to any more, so replaced content can't stay behind in the saved file.
 * Also drops references with impossible numbers (macOS writes them in some tagged PDFs), which stop qpdf.
 * @param {import("pdf-lib").PDFDocument} doc
 * @returns {number} how many objects were removed
 */
export function pruneObjects(doc) {
  const { context } = doc, reached = new Set(), seen = new Set();
  const { Root, Info, Encrypt, ID } = context.trailerInfo;
  const todo = [Root, Info, Encrypt, ID].filter(Boolean);
  while (todo.length) {
    let o = todo.pop();
    if (o instanceof PDFRef) {
      if (reached.has(o)) continue;
      reached.add(o);
      o = context.lookup(o);
    }
    if (o instanceof PDFStream) o = o.dict;
    if (seen.has(o)) continue;
    seen.add(o);
    const bad = (v) => v instanceof PDFRef && v.objectNumber > MAX_OBJECT;
    if (o instanceof PDFDict) for (const [k, v] of o.entries()) { if (bad(v)) o.delete(k); else todo.push(v); }
    else if (o instanceof PDFArray) for (let i = o.size() - 1; i >= 0; i--) { const v = o.get(i); if (bad(v)) o.remove(i); else todo.push(v); }
  }
  let removed = 0;
  for (const [ref] of context.enumerateIndirectObjects()) if (!reached.has(ref)) { context.delete(ref); removed++; }
  return removed;
}
