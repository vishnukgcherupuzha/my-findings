// Passport maker maths: sizes, the crop transform, head guides and print sheets. Pure functions, no DOM, so they
// are unit tested (tests/unit/passport.test.js).
import { DPI } from "./presets.js";

export const MM_PER_IN = 25.4;
/** Millimetres to pixels at `dpi`, rounded to the nearest pixel (35 mm -> 413 px at 300 dpi). */
export const mmToPx = (mm, dpi = DPI) => Math.round((mm / MM_PER_IN) * dpi);
export const inToPx = (inch, dpi = DPI) => Math.round(inch * dpi);

/**
 * Output size of one photo in pixels. Printed presets at 300 dpi (inches when the rule is in inches, so 2 x 2 in is
 * exactly 600 x 600). Digital presets at their published pixels. `null` for "keep the whole photo" (UK online).
 * @param {import("./presets.js").Preset} p @returns {{ w: number, h: number } | null}
 */
export function outputSize(p) {
  if (p.kind === "print") return { w: p.widthIn ? inToPx(p.widthIn) : mmToPx(p.widthMm), h: p.heightIn ? inToPx(p.heightIn) : mmToPx(p.heightMm) };
  if (p.widthPx && p.heightPx) return { w: p.widthPx, h: p.heightPx };
  return null;
}

/** Physical height of the photo in mm (print presets), for turning guide distances into mm. */
export const heightMm = (p) => (p.heightIn ? p.heightIn * MM_PER_IN : p.heightMm);

/**
 * Allowed head height (crown to chin) as a share of the photo height, or null when nothing is published.
 * @returns {{ min: number, max: number } | null}
 */
export function headBand(p) {
  if (p.head && p.heightMm) return { min: p.head.minMm / heightMm(p), max: p.head.maxMm / heightMm(p) };
  if (p.facePct) return { min: p.facePct.min / 100, max: p.facePct.max / 100 };
  return null;
}

/**
 * Crown and chin from a BlazeFace box. The box runs from about the eyebrows to just under the mouth, so the top of
 * the head sits well above it and the chin a little below. These are starting estimates (no face photos were used to
 * tune them); the guides are always shown and adjustable so the user moves them to the real crown and chin.
 */
export const CROWN_ABOVE = 0.45, CHIN_BELOW = 0.1;
export function crownChinFromBox(b) {
  return { crown: { x: b.x + b.w / 2, y: b.y - CROWN_ABOVE * b.h }, chin: { x: b.x + b.w / 2, y: b.y + b.h + CHIN_BELOW * b.h } };
}

// ---- Crop transform ----
// A crop is { cx, cy, k, a }: the source point at the centre of the output, source pixels per output pixel, and the
// fine rotation in radians (the photo is turned by `a` inside a fixed frame). 90-degree turns are applied to the
// source before this (the "base" image), so `a` stays small.

/** Source point -> output pixel. */
export function toOut(c, out, s) {
  const dx = s.x - c.cx, dy = s.y - c.cy, cos = Math.cos(c.a), sin = Math.sin(c.a);
  return { x: (dx * cos - dy * sin) / c.k + out.w / 2, y: (dx * sin + dy * cos) / c.k + out.h / 2 };
}
/** Output pixel -> source point. */
export function toSrc(c, out, o) {
  const x = (o.x - out.w / 2) * c.k, y = (o.y - out.h / 2) * c.k, cos = Math.cos(-c.a), sin = Math.sin(-c.a);
  return { x: x * cos - y * sin + c.cx, y: x * sin + y * cos + c.cy };
}

/** Crop that fills the frame with the whole image height or width (zoom 100%), centred. */
export function fillCrop(src, out) {
  return { cx: src.w / 2, cy: src.h / 2, k: Math.min(src.w / out.w, src.h / out.h), a: 0 };
}

/** Does the output frame stay inside the photo? (False means blank corners.) */
export function covers(c, out, src) {
  return [[0, 0], [out.w, 0], [0, out.h], [out.w, out.h]].every(([x, y]) => {
    const s = toSrc(c, out, { x, y });
    return s.x >= -0.5 && s.y >= -0.5 && s.x <= src.w + 0.5 && s.y <= src.h + 0.5;
  });
}

/** Where the crown sits, as a share of the spare height above the head (the rest goes below, for neck and shoulders). */
export const CROWN_SHARE = 0.4;

/**
 * Crop that puts the head (crown to chin, in source pixels) in the middle of the allowed band, centred on `faceX`.
 * Keeps the current fine rotation. Returns null when there is no band (UK online, India print).
 */
export function suggestCrop(crown, chin, preset, out, a = 0) {
  const band = headBand(preset);
  if (!band) return null;
  const target = (band.min + band.max) / 2;
  // Measure the head along the photo's upright axis (rotation a), so a tilted photo isn't measured short.
  const head = Math.abs((chin.x - crown.x) * -Math.sin(-a) + (chin.y - crown.y) * Math.cos(-a)) || 1;
  const k = head / (target * out.h);
  const crownOutY = (1 - target) * CROWN_SHARE * out.h;
  // Put the crown at (out.w/2, crownOutY): solve toOut(c, out, crown) for the centre.
  const mid = crown;
  const ox = 0, oy = (crownOutY - out.h / 2) * k, cos = Math.cos(-a), sin = Math.sin(-a);
  return { cx: mid.x - (ox * cos - oy * sin), cy: mid.y - (ox * sin + oy * cos), k, a };
}

/** Head height in the output, as a share of the photo height (guides in source points). */
export const headShare = (c, out, crown, chin) => (toOut(c, out, chin).y - toOut(c, out, crown).y) / out.h;

/** Angle in degrees of the line from one eye to the other, in the output (0 = level). */
export function eyeTiltDeg(c, out, eyes) {
  if (!eyes || eyes.length < 2) return null;
  const [l, r] = eyes.map((e) => toOut(c, out, e)).sort((p, q) => p.x - q.x);
  return (Math.atan2(r.y - l.y, r.x - l.x) * 180) / Math.PI;
}

// ---- Print sheets ----
export const PAPERS = {
  "4x6": { id: "4x6", label: "4 × 6 in", wIn: 4, hIn: 6 },
  a4: { id: "a4", label: "A4", wMm: 210, hMm: 297 },
};
export const SHEET_GAP_MM = 2, SHEET_MARGIN_MM = 3, SHEET_FOOTER_MM = 7;

/** Paper size in pixels at 300 dpi: 4 x 6 in -> 1200 x 1800, A4 -> 2480 x 3508. */
export function paperPx(paper, dpi = DPI) {
  return paper.wIn ? { w: inToPx(paper.wIn, dpi), h: inToPx(paper.hIn, dpi) } : { w: mmToPx(paper.wMm, dpi), h: mmToPx(paper.hMm, dpi) };
}
/** Paper size in PDF points (1/72 in): 4 x 6 in -> 288 x 432, A4 -> 595.28 x 841.89. */
export function paperPt(paper) {
  return paper.wIn ? { w: paper.wIn * 72, h: paper.hIn * 72 } : { w: (paper.wMm / MM_PER_IN) * 72, h: (paper.hMm / MM_PER_IN) * 72 };
}

/**
 * As many copies of a w x h photo as fit on the paper, with 2 mm gaps, a 3 mm margin and a footer line.
 * @returns {{ paper: { w: number, h: number }, cols: number, rows: number, cells: { x: number, y: number }[], footerY: number }}
 */
export function sheetLayout(photo, paper, dpi = DPI) {
  const P = paperPx(paper, dpi), gap = mmToPx(SHEET_GAP_MM, dpi), m = mmToPx(SHEET_MARGIN_MM, dpi), foot = mmToPx(SHEET_FOOTER_MM, dpi);
  const cols = Math.max(0, Math.floor((P.w - 2 * m + gap) / (photo.w + gap)));
  const rows = Math.max(0, Math.floor((P.h - 2 * m - foot + gap) / (photo.h + gap)));
  const gw = cols * photo.w + (cols - 1) * gap, gh = rows * photo.h + (rows - 1) * gap;
  const x0 = Math.round((P.w - gw) / 2), y0 = m + Math.round((P.h - 2 * m - foot - gh) / 2);
  const cells = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push({ x: x0 + c * (photo.w + gap), y: y0 + r * (photo.h + gap) });
  return { paper: P, cols, rows, cells, footerY: P.h - m - Math.round(foot / 2) };
}
