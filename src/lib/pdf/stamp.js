// Page numbers and text watermarks with pdf-lib. Pure function, no DOM, so it runs in the browser and in Node tests.
// Pages keep their original content: we only draw on top, so text stays selectable and nothing is re-rendered.
import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";

/**
 * @typedef {{ kind: "numbers", position: "bottom-center"|"bottom-right"|"bottom-left"|"top-center"|"top-right"|"top-left",
 *   format: "n"|"page-n"|"n-of-total", start?: number, size?: number, skipFirst?: boolean }} NumberOpts
 * @typedef {{ kind: "watermark", text: string, size?: number, opacity?: number, diagonal?: boolean, color?: [number, number, number] }} WatermarkOpts
 * @typedef {"top-left"|"top-center"|"top-right"|"middle-left"|"center"|"middle-right"|"bottom-left"|"bottom-center"|"bottom-right"} Spot
 * @typedef {{ kind: "image", image: { bytes: Uint8Array, type: "png"|"jpg", w: number, h: number }, scale?: number, position?: Spot, opacity?: number }} ImageOpts
 *   scale = image width as a share of the page width (0.05 to 1).
 */

/**
 * Where an image watermark goes on one page, in visual points from the bottom-left. Shared with the preview.
 * @param {ImageOpts} opts @param {number} vw @param {number} vh
 */
export function imageLayout(opts, vw, vh) {
  const { w: iw, h: ih } = opts.image;
  let w = vw * Math.min(1, Math.max(0.05, opts.scale ?? 0.4));
  let h = (w * ih) / iw;
  if (h > vh * 0.9) { h = vh * 0.9; w = (h * iw) / ih; } // tall logos never spill off the page
  const m = Math.min(vw, vh) * 0.05;
  const [row, col] = (opts.position || "center") === "center" ? ["middle", "center"] : /** @type {string} */ (opts.position).split("-");
  const u = col === "left" ? m : col === "right" ? vw - m - w : (vw - w) / 2;
  const v = row === "top" ? vh - m - h : row === "bottom" ? m : (vh - h) / 2;
  return { u, v, w, h, opacity: opts.opacity ?? 0.3 };
}

export function numberLabel(format, n, total) {
  if (format === "page-n") return `Page ${n}`;
  if (format === "n-of-total") return `${n} of ${total}`;
  return String(n);
}

/**
 * @param {Uint8Array|ArrayBuffer} bytes
 * @param {NumberOpts|WatermarkOpts|ImageOpts} opts
 * @returns {Promise<Uint8Array>}
 */
/**
 * Where and how to draw the stamp on one page, in the page's visual space (points, origin bottom-left, as the
 * reader sees it). Shared by the PDF writer below and the live preview, so the preview matches the download.
 * @param {NumberOpts|WatermarkOpts} opts @param {number} i 0-based page index @param {number} count pages in file
 * @param {number} vw @param {number} vh visual page size @param {(text: string, size: number) => number} measure
 * @returns {null | { text: string, u: number, v: number, size: number, angle: number, opacity: number, color: [number, number, number], bold: boolean }}
 */
export function stampLayout(opts, i, count, vw, vh, measure) {
  if (opts.kind === "numbers") {
    const first = opts.skipFirst ? 1 : 0;
    if (i < first) return null;
    const start = opts.start ?? 1;
    const size = opts.size || 11, margin = 24;
    const text = numberLabel(opts.format, start + i - first, start + count - first - 1);
    const tw = measure(text, size);
    const [vert, horiz] = opts.position.split("-");
    const u = horiz === "left" ? margin : horiz === "right" ? vw - margin - tw : (vw - tw) / 2;
    const v = vert === "top" ? vh - margin - size : margin;
    return { text, u, v, size, angle: 0, opacity: 1, color: [0.2, 0.2, 0.2], bold: false };
  }
  const text = opts.text.trim();
  if (!text) return null;
  const angle = opts.diagonal === false ? 0 : Math.atan2(vh, vw) * 180 / Math.PI;
  const fit = (opts.diagonal === false ? vw : Math.hypot(vw, vh)) * 0.8;
  let size = opts.size || 60;
  size = Math.min(size, size * fit / Math.max(1, measure(text, size)));
  const tw = measure(text, size);
  const r = angle * Math.PI / 180;
  // Centre the text: start point = centre minus half the text vector, minus half the cap height perpendicular.
  const capH = size * 0.7;
  const u = vw / 2 - (tw / 2) * Math.cos(r) + (capH / 2) * Math.sin(r);
  const v = vh / 2 - (tw / 2) * Math.sin(r) - (capH / 2) * Math.cos(r);
  return { text, u, v, size, angle, opacity: opts.opacity ?? 0.25, color: opts.color || [0.6, 0.6, 0.6], bold: true };
}

/** Fonts for measuring text the same way stampPdf does (Helvetica and Helvetica Bold metrics). */
export async function stampMeasurer() {
  const doc = await PDFDocument.create();
  const [reg, bold] = await Promise.all([doc.embedFont(StandardFonts.Helvetica), doc.embedFont(StandardFonts.HelveticaBold)]);
  return { regular: (t, s) => reg.widthOfTextAtSize(t, s), bold: (t, s) => bold.widthOfTextAtSize(t, s) };
}

/**
 * @param {Uint8Array|ArrayBuffer} bytes
 * @param {NumberOpts|WatermarkOpts} opts
 * @returns {Promise<Uint8Array>}
 */
export async function stampPdf(bytes, opts) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  if (opts.kind === "image") {
    // Embedded once, drawn on every page, so a logo adds its size to the file only once.
    const img = opts.image.type === "png" ? await doc.embedPng(opts.image.bytes) : await doc.embedJpg(opts.image.bytes);
    for (const page of doc.getPages()) {
      const { x: bx, y: by, width: w, height: h } = page.getCropBox();
      const rot = ((page.getRotation().angle % 360) + 360) % 360;
      const vw = rot % 180 ? h : w, vh = rot % 180 ? w : h;
      const L = imageLayout(opts, vw, vh);
      const at = (u, v) => rot === 90 ? { x: bx + w - v, y: by + u } : rot === 180 ? { x: bx + w - u, y: by + h - v } : rot === 270 ? { x: bx + v, y: by + h - u } : { x: bx + u, y: by + v };
      page.drawImage(img, { ...at(L.u, L.v), width: L.w, height: L.h, opacity: L.opacity, rotate: degrees(rot) });
    }
    return doc.save({ useObjectStreams: true });
  }
  const font = await doc.embedFont(opts.kind === "watermark" ? StandardFonts.HelveticaBold : StandardFonts.Helvetica);
  const measure = (t, s) => font.widthOfTextAtSize(t, s);
  const pages = doc.getPages();
  pages.forEach((page, i) => {
    const { x: bx, y: by, width: w, height: h } = page.getCropBox();
    // Draw in the page's visual orientation: undo /Rotate so labels read upright.
    const rot = ((page.getRotation().angle % 360) + 360) % 360;
    const vw = rot % 180 ? h : w, vh = rot % 180 ? w : h;
    const L = stampLayout(opts, i, pages.length, vw, vh, measure);
    if (!L) return;
    /** map visual (u, v) from bottom-left to page space */
    const at = (u, v) => rot === 90 ? { x: bx + w - v, y: by + u } : rot === 180 ? { x: bx + w - u, y: by + h - v } : rot === 270 ? { x: bx + v, y: by + h - u } : { x: bx + u, y: by + v };
    page.drawText(L.text, { ...at(L.u, L.v), size: L.size, font, color: rgb(...L.color), opacity: L.opacity, rotate: degrees(L.angle + rot) });
  });
  return doc.save({ useObjectStreams: true });
}
