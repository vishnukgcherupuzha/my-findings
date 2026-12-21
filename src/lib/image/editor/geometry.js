// Picmend editor: geometry. Pure maths, no DOM.
// Pipeline: source -> quarter turns + flips -> straighten (fine angle, zoomed to cover) -> crop rect.
// Crop rect is in the "turned" space (after quarter turns), so it survives straighten changes.

/** Size after quarter turns. */
export function turnedSize(w, h, rot) {
  return rot % 180 === 0 ? { w, h } : { w: h, h: w };
}

/** Scale needed so an image rotated by `deg` still covers its own w×h frame (no empty corners). */
export function coverScale(w, h, deg) {
  const a = Math.abs((deg * Math.PI) / 180);
  const c = Math.cos(a), s = Math.sin(a);
  return Math.max((w * c + h * s) / w, (w * s + h * c) / h);
}

export const fullCrop = (w, h) => ({ x: 0, y: 0, w, h });

/* 2D affine matrices as [a, b, c, d, e, f], the same order as canvas setTransform. */
const mul = ([a, b, c, d, e, f], [A, B, C, D, E, F]) => [a * A + c * B, b * A + d * B, a * C + c * D, b * C + d * D, a * E + c * F + e, b * E + d * F + f];
const rotM = (deg) => { const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r); return [c, s, -s, c, 0, 0]; };
export const applyMatrix = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
export function invertMatrix([a, b, c, d, e, f]) {
  const det = a * d - b * c;
  return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det];
}

/** Source pixel -> turned-space matrix. The same steps as renderGeo at scale 1 (turns, flips, straighten with cover zoom). */
export function sourceMatrix(doc) {
  const { w: W, h: H } = turnedSize(doc.w, doc.h, doc.rot);
  let m = [1, 0, 0, 1, W / 2, H / 2];
  if (doc.angle) { const k = coverScale(W, H, doc.angle); m = mul(mul(m, rotM(doc.angle)), [k, 0, 0, k, 0, 0]); }
  m = mul(m, rotM(doc.rot));
  m = mul(m, [doc.flipX ? -1 : 1, 0, 0, doc.flipY ? -1 : 1, 0, 0]);
  return mul(m, [1, 0, 0, 1, -doc.w / 2, -doc.h / 2]);
}

/** Keep a crop rect inside w×h with a minimum size. */
export function clampCrop(c, w, h, min = 16) {
  const cw = Math.max(min, Math.min(w, c.w)), ch = Math.max(min, Math.min(h, c.h));
  return { x: Math.max(0, Math.min(w - cw, c.x)), y: Math.max(0, Math.min(h - ch, c.y)), w: cw, h: ch };
}

/** Largest centred crop of ratio r (w/h) inside w×h. r falsy = whole image. */
export function aspectCrop(w, h, r) {
  if (!r) return fullCrop(w, h);
  let cw = w, ch = w / r;
  if (ch > h) { ch = h; cw = h * r; }
  return { x: (w - cw) / 2, y: (h - ch) / 2, w: cw, h: ch };
}

/** Re-fit an existing crop to ratio r around its centre, staying inside w×h. */
export function refitCrop(c, w, h, r) {
  if (!r) return c;
  const cx = c.x + c.w / 2, cy = c.y + c.h / 2;
  let cw = Math.sqrt(c.w * c.h * r), ch = cw / r;
  const s = Math.min(1, w / cw, h / ch);
  cw *= s; ch *= s;
  return clampCrop({ x: cx - cw / 2, y: cy - ch / 2, w: cw, h: ch }, w, h);
}

/**
 * Drag a crop handle. `h` is one of n, s, e, w, ne, nw, se, sw, or "move". dx/dy in image px.
 * With a ratio, corners keep it; edges are ignored for ratio crops except move.
 */
export function dragCrop(c, handle, dx, dy, W, H, r) {
  if (handle === "move") return clampCrop({ ...c, x: c.x + dx, y: c.y + dy }, W, H);
  let { x, y, w, h } = c;
  const min = 16;
  if (handle.includes("w")) { const nx = Math.min(x + w - min, Math.max(0, x + dx)); w += x - nx; x = nx; }
  if (handle.includes("e")) w = Math.max(min, Math.min(W - x, w + dx));
  if (handle.includes("n")) { const ny = Math.min(y + h - min, Math.max(0, y + dy)); h += y - ny; y = ny; }
  if (handle.includes("s")) h = Math.max(min, Math.min(H - y, h + dy));
  if (r) {
    // Keep the ratio: follow the larger change, anchor the opposite corner.
    const nh = w / r;
    if (nh <= H) {
      if (handle.includes("n")) y = y + h - nh;
      h = nh;
    } else { h = H; w = H * r; }
    if (y < 0) { h += y; y = 0; w = h * r; }
    if (y + h > H) { h = H - y; w = h * r; if (handle.includes("w")) x = c.x + c.w - w; }
    if (x + w > W) { w = W - x; h = w / r; }
  }
  return clampCrop({ x, y, w, h }, W, H, min);
}

/** Output size of a document. */
export function outputSize(doc) {
  return { w: Math.max(1, Math.round(doc.crop.w)), h: Math.max(1, Math.round(doc.crop.h)) };
}

/** Rotate a crop rect when the image is turned 90° clockwise (dir=1) or anticlockwise (dir=-1). */
export function turnCrop(c, W, H, dir) {
  // W×H is the size before the turn.
  return dir > 0 ? { x: H - c.y - c.h, y: c.x, w: c.h, h: c.w } : { x: c.y, y: W - c.x - c.w, w: c.h, h: c.w };
}

/** Move/scale objects when the canvas they sit on is cropped differently: shift by the crop offset delta. */
export function shiftObjects(objs, dx, dy) {
  return objs.map((o) => (o.type === "draw" ? { ...o, pts: o.pts.map((p, i) => p + (i % 2 ? dy : dx)) } : { ...o, x: o.x + dx, y: o.y + dy }));
}

export const RATIOS = [
  { id: "free", label: "Free", r: 0 },
  { id: "orig", label: "Original", r: -1 },
  { id: "1:1", label: "Square", r: 1 },
  { id: "4:5", label: "4:5", r: 4 / 5 },
  { id: "3:2", label: "3:2", r: 3 / 2 },
  { id: "16:9", label: "16:9", r: 16 / 9 },
  { id: "9:16", label: "Story", r: 9 / 16 },
];
