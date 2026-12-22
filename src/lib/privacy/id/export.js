// ID photo protector: the files that get saved. Everything is drawn onto one flat picture (photo, then stamp, then solid
// covers on top) and only that picture is written out, so nothing under a cover or from the original file goes along.
import { render } from "../paint.js";
import { cleanExport } from "../clean-export.js";
import { drawStamp } from "./stamp.js";

/** Same name for everyone: the original name may hold a person's name. */
export const fileName = (ext, page, pages) => `id-copy${pages > 1 && ext !== "pdf" ? `-${page}` : ""}.${ext}`;

function stamped(src, lines, look) {
  const c = document.createElement("canvas");
  c.width = src.width; c.height = src.height;
  const x = c.getContext("2d");
  x.drawImage(src, 0, 0);
  drawStamp(x, c.width, c.height, lines, look);
  return c;
}

/**
 * One page as a finished JPG or PNG.
 * @param {{ canvas: HTMLCanvasElement, boxes: any[], lines: string[], look: any, type: "image/jpeg"|"image/png" }} p
 * @returns {Promise<Uint8Array>}
 */
export async function pageBytes({ canvas, boxes, lines, look, type }) {
  const c = stamped(canvas, lines, look);
  try {
    const { bytes, left } = cleanExport(new Uint8Array(await (await render(c, boxes, type, 0.92)).arrayBuffer()));
    if (left.length) throw new Error("metadata left"); // never hand over a file that still carries hidden data
    return bytes;
  } finally { c.width = c.height = 0; }
}

/** Finished JPGs as a PDF: one picture per page and nothing else. No text, title, author, program name or dates. */
export async function pdfFrom(jpegs) {
  const [{ PDFDocument, PDFName }, { layout }] = await Promise.all([import("pdf-lib"), import("../../pdf/images.js")]);
  const pdf = await PDFDocument.create({ updateMetadata: false });
  for (const bytes of jpegs) {
    const img = await pdf.embedJpg(bytes), at = layout({ w: img.width, h: img.height }), k = 0.75; // layout works in CSS pixels
    const page = pdf.addPage([at.pw * k, at.ph * k]);
    page.drawImage(img, { x: 0, y: 0, width: at.w * k, height: at.h * k });
    // pdf-lib gives every page an empty font list and an empty list of notes.
    page.node.Resources()?.delete(PDFName.of("Font"));
    page.node.delete(PDFName.of("Annots"));
  }
  return pdf.save({ useObjectStreams: false });
}
