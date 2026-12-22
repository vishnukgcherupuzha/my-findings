// Passport maker drawing: turn the photo, crop it at the exact size, lay out print sheets and save JPG or PDF.
// Canvas only, on this device. Crop, rotate and scale are the only changes made to the photo.
import { toBlob } from "../core.js";
import { paperPt, sheetLayout } from "./geometry.js";
import { setJpegDpi } from "./jfif.js";
import { DPI } from "./presets.js";

const mk = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

/** The photo turned by `turns` quarter turns clockwise. */
export function makeBase(src, turns = 0) {
  const t = ((turns % 4) + 4) % 4, side = t % 2 === 1;
  const c = mk(side ? src.height : src.width, side ? src.width : src.height), x = c.getContext("2d");
  x.translate(c.width / 2, c.height / 2);
  x.rotate((t * Math.PI) / 2);
  x.drawImage(src, -src.width / 2, -src.height / 2);
  return c;
}

// Halved copies of the base, so big reductions (a 4000 px photo into 413 px) stay smooth in every browser.
const mips = new WeakMap();
function level(base, k) {
  let list = mips.get(base);
  if (!list) mips.set(base, (list = [base]));
  let i = 0;
  while (k / 2 ** (i + 1) >= 1 && list[i].width > 64 && list[i].height > 64) {
    if (!list[i + 1]) {
      const p = list[i], c = mk(p.width / 2, p.height / 2), x = c.getContext("2d");
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
      x.drawImage(p, 0, 0, c.width, c.height);
      list.push(c);
    }
    i++;
  }
  return list[i];
}

/**
 * Draw the crop into a canvas of out.w x out.h (times `scale` for on-screen previews). Areas outside the photo
 * are white. @param {{ cx: number, cy: number, k: number, a: number }} c
 */
export function renderCrop(base, c, out, scale = 1, into = null) {
  const cv = into ?? mk(out.w * scale, out.h * scale);
  if (into) { cv.width = Math.round(out.w * scale); cv.height = Math.round(out.h * scale); }
  const x = cv.getContext("2d");
  const img = level(base, c.k / scale);
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.fillStyle = "#ffffff"; x.fillRect(0, 0, cv.width, cv.height);
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
  x.translate(cv.width / 2, cv.height / 2);
  x.scale(scale / c.k, scale / c.k);
  x.rotate(c.a);
  x.translate(-c.cx, -c.cy);
  x.drawImage(img, 0, 0, base.width, base.height); // a halved copy, stretched back to base pixels
  x.setTransform(1, 0, 0, 1, 0, 0);
  return cv;
}

/** A JPEG with its print resolution written in (300 dpi by default). */
export async function jpegWithDpi(canvas, dpi = DPI, quality = 0.95) {
  const blob = await toBlob(canvas, "image/jpeg", quality);
  const bytes = setJpegDpi(new Uint8Array(await blob.arrayBuffer()), dpi);
  return new Blob([bytes], { type: "image/jpeg" });
}

export const SHEET_NOTE = "Print at 100% / actual size. Do not use 'fit to page'.";

/**
 * A print sheet: as many copies as fit, thin grey cut guides around each one, and the print note at the bottom.
 * `caption` describes the photo size, e.g. "35 × 45 mm photos on a 4 × 6 in sheet".
 */
export function renderSheet(photo, paper, caption) {
  const L = sheetLayout({ w: photo.width, h: photo.height }, paper);
  const c = mk(L.paper.w, L.paper.h), x = c.getContext("2d");
  x.fillStyle = "#ffffff"; x.fillRect(0, 0, c.width, c.height);
  for (const p of L.cells) x.drawImage(photo, p.x, p.y);
  // Cut guides: a 1 px line just outside each photo, plus short ticks into the margin.
  x.strokeStyle = "#9a9a9a"; x.lineWidth = 1;
  for (const p of L.cells) x.strokeRect(p.x - 1.5, p.y - 1.5, photo.width + 3, photo.height + 3);
  x.fillStyle = "#333333"; x.textAlign = "center"; x.textBaseline = "middle";
  const fs = Math.round(L.paper.w / 52);
  x.font = `600 ${fs}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  x.fillText(SHEET_NOTE, c.width / 2, L.footerY - fs * 0.6);
  x.font = `${Math.round(fs * 0.85)}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  x.fillText(caption, c.width / 2, L.footerY + fs * 0.6);
  return { canvas: c, copies: L.cells.length };
}

/** The sheet as a one-page PDF whose page is exactly the paper size, so 100% printing gives true size. */
export async function sheetPdf(sheetCanvas, paper) {
  const { PDFDocument } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const jpg = await doc.embedJpg(new Uint8Array(await (await toBlob(sheetCanvas, "image/jpeg", 0.95)).arrayBuffer()));
  const pt = paperPt(paper);
  const page = doc.addPage([pt.w, pt.h]);
  page.drawImage(jpg, { x: 0, y: 0, width: pt.w, height: pt.h });
  doc.setTitle("Photo print sheet");
  doc.setProducer("Picmend");
  doc.setCreator("Picmend");
  return new Blob([await doc.save()], { type: "application/pdf" });
}

/** ImageData of a canvas (for the checks). */
export const pixels = (canvas) => canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
