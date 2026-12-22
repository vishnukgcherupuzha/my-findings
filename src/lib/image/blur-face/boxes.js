// Blur faces: box geometry. Every box is in full-resolution image pixels, origin top-left. Pure functions only.

/** @typedef {{ x: number, y: number, w: number, h: number }} Rect */
/**
 * @typedef {Rect & { id: string, kind: "face" | "manual" | "plate", n: number, on: boolean, effect?: "solid" | "blur" | "pixelate", score?: number }} Box
 * `effect` overrides the photo's effect for this box when set.
 */

/** Smallest box side, in image pixels. */
export const MIN_SIDE = 8;
/** A UK/EU plate is 520 × 111 mm, about 4.7:1. */
export const PLATE_RATIO = 4.7;

/** Keep a rect inside the image and at least `min` pixels on each side. Negative sizes (dragged up or left) are flipped. */
export function clampBox(r, size, min = MIN_SIDE) {
  const m = Math.min(min, size.w, size.h);
  const x0 = r.w < 0 ? r.x + r.w : r.x, y0 = r.h < 0 ? r.y + r.h : r.y;
  const w = Math.max(m, Math.min(size.w, Math.abs(r.w))), h = Math.max(m, Math.min(size.h, Math.abs(r.h)));
  return { x: Math.round(Math.max(0, Math.min(size.w - w, x0))), y: Math.round(Math.max(0, Math.min(size.h - h, y0))), w: Math.round(w), h: Math.round(h) };
}

/** Move by (dx, dy), staying inside the image. The size never changes. */
export function moveBox(b, dx, dy, size) {
  return { x: Math.round(Math.max(0, Math.min(size.w - b.w, b.x + dx))), y: Math.round(Math.max(0, Math.min(size.h - b.h, b.y + dy))), w: b.w, h: b.h };
}

/** Grow or shrink from the bottom-right corner (keyboard resize), staying inside the image. */
export function resizeBox(b, dw, dh, size, min = MIN_SIDE) {
  const w = Math.max(min, Math.min(size.w - b.x, b.w + dw)), h = Math.max(min, Math.min(size.h - b.y, b.h + dh));
  return { x: b.x, y: b.y, w: Math.round(w), h: Math.round(h) };
}

/** Resize by dragging a corner handle ("nw", "ne", "sw", "se") from the box as it was when the drag began. */
export function dragHandle(b0, corner, dx, dy, size) {
  const x1 = corner.includes("w") ? b0.x + dx : b0.x, y1 = corner.includes("n") ? b0.y + dy : b0.y;
  const x2 = corner.includes("e") ? b0.x + b0.w + dx : b0.x + b0.w, y2 = corner.includes("s") ? b0.y + b0.h + dy : b0.y + b0.h;
  return clampBox({ x: x1, y: y1, w: x2 - x1, h: y2 - y1 }, size);
}

/** A new box in the middle of the image: square-ish for a face, plate-shaped for a number plate. */
export function centreBox(size, kind = "manual") {
  let w, h;
  if (kind === "plate") { w = Math.max(MIN_SIDE * PLATE_RATIO, size.w * 0.22); h = w / PLATE_RATIO; }
  else { w = Math.max(MIN_SIDE * 4, Math.min(size.w, size.h) * 0.22); h = w * 1.2; }
  return clampBox({ x: (size.w - w) / 2, y: (size.h - h) / 2, w, h }, size);
}

/**
 * Face detections -> boxes. BlazeFace boxes are tight around eyes, nose and mouth, so each one grows by a share of
 * its size (more upwards, for forehead and hair) to cover the whole head.
 */
export function faceBoxes(faces, size, { pad = 0.18, top = 0.35, start = 1, prefix = "" } = {}) {
  return faces.map((f, i) => {
    const px = f.w * pad, r = clampBox({ x: f.x - px, y: f.y - f.h * top, w: f.w + px * 2, h: f.h * (1 + top + pad) }, size);
    return { id: `${prefix}f${i}`, kind: /** @type {const} */ ("face"), n: start + i, on: true, score: f.score, ...r };
  });
}

/** Scale a rect (e.g. image pixels -> preview pixels). */
export const scaleBox = (b, k) => ({ x: b.x * k, y: b.y * k, w: b.w * k, h: b.h * k });

/** Next free number for the list ("Face 3", "Plate 4"): one more than the highest so far. */
export const nextNumber = (boxes) => boxes.reduce((m, b) => Math.max(m, b.n || 0), 0) + 1;

/** Size to work at: the whole photo when the device can hold it, otherwise scaled down to `maxArea` pixels. */
export function fitArea(w, h, maxArea) {
  const k = w * h > maxArea ? Math.sqrt(maxArea / (w * h)) : 1;
  return { w: Math.max(1, Math.floor(w * k)), h: Math.max(1, Math.floor(h * k)), k };
}

/** Output type for an input type: JPG, PNG and WebP stay as they are; other photos become JPG, graphics PNG. */
export function outputType(mime = "", name = "") {
  const m = mime.toLowerCase(), ext = (/\.([a-z0-9]+)$/i.exec(name)?.[1] ?? "").toLowerCase();
  if (m === "image/jpeg" || /^(jpe?g|jfif)$/.test(ext)) return "image/jpeg";
  if (m === "image/png" || ext === "png") return "image/png";
  if (m === "image/webp" || ext === "webp") return "image/webp";
  if (m === "image/gif" || m === "image/bmp" || /^(gif|bmp)$/.test(ext)) return "image/png";
  return "image/jpeg"; // HEIC, AVIF and other photos
}
