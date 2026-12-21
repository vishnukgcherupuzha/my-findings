// Page numbers and text watermarks with pdf-lib. Pure function, no DOM, so it runs in the browser and in Node tests.
// Pages keep their original content: we only draw on top, so text stays selectable and nothing is re-rendered.
import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";

/**
 * @typedef {{ kind: "numbers", position: "bottom-center"|"bottom-right"|"bottom-left"|"top-center"|"top-right"|"top-left",
 *   format: "n"|"page-n"|"n-of-total", start?: number, size?: number, skipFirst?: boolean }} NumberOpts
 * @typedef {{ kind: "watermark", text: string, size?: number, opacity?: number, diagonal?: boolean, color?: [number, number, number] }} WatermarkOpts
 */

export function numberLabel(format, n, total) {
  if (format === "page-n") return `Page ${n}`;
  if (format === "n-of-total") return `${n} of ${total}`;
  return String(n);
}

/**
 * @param {Uint8Array|ArrayBuffer} bytes
 * @param {NumberOpts|WatermarkOpts} opts
 * @returns {Promise<Uint8Array>}
 */
export async function stampPdf(bytes, opts) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const font = await doc.embedFont(opts.kind === "watermark" ? StandardFonts.HelveticaBold : StandardFonts.Helvetica);
  const pages = doc.getPages();
  const first = opts.kind === "numbers" && opts.skipFirst ? 1 : 0;
  const total = pages.length - first;
  pages.forEach((page, i) => {
    if (i < first) return;
    const { x: bx, y: by, width: w, height: h } = page.getCropBox();
    // Draw in the page's visual orientation: undo /Rotate so labels read upright.
    const rot = ((page.getRotation().angle % 360) + 360) % 360;
    const vw = rot % 180 ? h : w, vh = rot % 180 ? w : h;
    /** map visual (u, v) from bottom-left to page space */
    const at = (u, v) => rot === 90 ? { x: bx + w - v, y: by + u } : rot === 180 ? { x: bx + w - u, y: by + h - v } : rot === 270 ? { x: bx + v, y: by + h - u } : { x: bx + u, y: by + v };
    if (opts.kind === "numbers") {
      const size = opts.size || 11, margin = 24;
      const text = numberLabel(opts.format, (opts.start || 1) + i - first, (opts.start || 1) + total - 1);
      const tw = font.widthOfTextAtSize(text, size);
      const [vert, horiz] = opts.position.split("-");
      const u = horiz === "left" ? margin : horiz === "right" ? vw - margin - tw : (vw - tw) / 2;
      const v = vert === "top" ? vh - margin - size : margin;
      page.drawText(text, { ...at(u, v), size, font, color: rgb(0.2, 0.2, 0.2), rotate: degrees(rot) });
    } else {
      const text = opts.text.trim();
      if (!text) return;
      const angle = opts.diagonal === false ? 0 : Math.atan2(vh, vw) * 180 / Math.PI;
      let size = opts.size || 60;
      const fit = Math.hypot(vw, vh) * (opts.diagonal === false ? vw / Math.hypot(vw, vh) : 1) * 0.8;
      size = Math.min(size, size * fit / Math.max(1, font.widthOfTextAtSize(text, size)));
      const tw = font.widthOfTextAtSize(text, size);
      const r = angle * Math.PI / 180;
      // Centre the text: start point = centre minus half the text vector, minus half the cap height perpendicular.
      const capH = size * 0.7;
      const u = vw / 2 - (tw / 2) * Math.cos(r) + (capH / 2) * Math.sin(r);
      const v = vh / 2 - (tw / 2) * Math.sin(r) - (capH / 2) * Math.cos(r);
      const [cr, cg, cb] = opts.color || [0.6, 0.6, 0.6];
      page.drawText(text, { ...at(u, v), size, font, color: rgb(cr, cg, cb), opacity: opts.opacity ?? 0.25, rotate: degrees(angle + rot) });
    }
  });
  return doc.save({ useObjectStreams: true });
}
