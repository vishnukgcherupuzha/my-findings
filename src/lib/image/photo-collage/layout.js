// Photo collage maths: layouts as fractions of the canvas, cell rectangles with even gaps and an outer border,
// cover-fit with pan and zoom, output sizes per shape, and the browser's canvas size limits. No DOM here except
// `probeCanvas`, so the rest is unit tested.

/** Cells are [x, y, w, h] fractions of the inner area. */
export const LAYOUTS = [
  { id: "2x1", label: "Side by side", cells: [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]] },
  { id: "1x2", label: "One above the other", cells: [[0, 0, 1, 0.5], [0, 0.5, 1, 0.5]] },
  { id: "3x1", label: "Three across", cells: [0, 1, 2].map((i) => [i / 3, 0, 1 / 3, 1]) },
  { id: "1x3", label: "Three down", cells: [0, 1, 2].map((i) => [0, i / 3, 1, 1 / 3]) },
  { id: "big-left", label: "1 big and 2 small", cells: [[0, 0, 2 / 3, 1], [2 / 3, 0, 1 / 3, 0.5], [2 / 3, 0.5, 1 / 3, 0.5]] },
  { id: "big-top", label: "1 big on top and 2 small", cells: [[0, 0, 1, 2 / 3], [0, 2 / 3, 0.5, 1 / 3], [0.5, 2 / 3, 0.5, 1 / 3]] },
  { id: "2x2", label: "2 × 2 grid", cells: [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]] },
  { id: "big-left-3", label: "1 big and 3 small", cells: [[0, 0, 2 / 3, 1], ...[0, 1, 2].map((i) => [2 / 3, i / 3, 1 / 3, 1 / 3])] },
  { id: "big-top-3", label: "1 big on top and 3 small", cells: [[0, 0, 1, 2 / 3], ...[0, 1, 2].map((i) => [i / 3, 2 / 3, 1 / 3, 1 / 3])] },
  { id: "2+3", label: "2 on top and 3 below", cells: [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], ...[0, 1, 2].map((i) => [i / 3, 0.5, 1 / 3, 0.5])] },
  { id: "3x2", label: "3 × 2 grid", cells: grid(3, 2) },
  { id: "3+4", label: "3 on top and 4 below", cells: [...[0, 1, 2].map((i) => [i / 3, 0, 1 / 3, 0.5]), ...[0, 1, 2, 3].map((i) => [i / 4, 0.5, 1 / 4, 0.5])] },
  { id: "2x3", label: "2 × 3 grid", cells: grid(2, 3) },
  { id: "4x2", label: "4 × 2 grid", cells: grid(4, 2) },
  { id: "3x3", label: "3 × 3 grid", cells: grid(3, 3) },
];

function grid(cols, rows) {
  const out = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push([c / cols, r / rows, 1 / cols, 1 / rows]);
  return out;
}

export const getLayout = (id) => LAYOUTS.find((l) => l.id === id) ?? LAYOUTS[0];

/** The layout that best suits n photos: the first one with exactly n cells, else the smallest that holds them all. */
export function layoutFor(n) {
  return LAYOUTS.find((l) => l.cells.length === n) ?? LAYOUTS.filter((l) => l.cells.length >= n).sort((a, b) => a.cells.length - b.cells.length)[0] ?? LAYOUTS.at(-1);
}

export const SHAPES = [
  { id: "1:1", label: "Square 1:1", r: 1 },
  { id: "4:5", label: "Portrait 4:5", r: 4 / 5 },
  { id: "9:16", label: "Story 9:16", r: 9 / 16 },
  { id: "16:9", label: "Wide 16:9", r: 16 / 9 },
  { id: "3:2", label: "Photo 3:2", r: 3 / 2 },
  { id: "a4", label: "A4 portrait", r: 210 / 297 },
];
export const shapeOf = (id) => SHAPES.find((s) => s.id === id) ?? SHAPES[0];

/** Output width and height for a shape (w/h ratio) with the given long side. */
export function outputSize(ratio, longSide) {
  const L = Math.max(1, Math.round(longSide));
  return ratio >= 1 ? { w: L, h: Math.max(1, Math.round(L / ratio)) } : { w: Math.max(1, Math.round(L * ratio)), h: L };
}

/**
 * Pixel rectangles for each cell of `layout` on a W×H canvas. `gap` and `border` are fractions of the long side.
 * Neighbouring cells are exactly `gap` apart and the outer edge is `border` wide.
 */
export function cellRects(layout, W, H, gap = 0, border = 0) {
  const L = Math.max(W, H), g = gap * L, b = border * L;
  const iw = W - 2 * b, ih = H - 2 * b;
  return layout.cells.map(([fx, fy, fw, fh]) => {
    const x0 = b + fx * iw + (fx > 1e-9 ? g / 2 : 0);
    const x1 = b + (fx + fw) * iw - (fx + fw < 1 - 1e-9 ? g / 2 : 0);
    const y0 = b + fy * ih + (fy > 1e-9 ? g / 2 : 0);
    const y1 = b + (fy + fh) * ih - (fy + fh < 1 - 1e-9 ? g / 2 : 0);
    return { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
  });
}

/**
 * Source rectangle of a photo (iw×ih) to draw into a cell (cw×ch): cover-fit, times `zoom` (≥1),
 * moved by `pan` {x, y} from -1 (show the left/top edge) to 1 (right/bottom edge).
 */
export function coverSource(iw, ih, cw, ch, zoom = 1, pan = { x: 0, y: 0 }) {
  const s = Math.max(cw / iw, ch / ih) * Math.max(1, zoom);
  const sw = Math.min(iw, cw / s), sh = Math.min(ih, ch / s);
  const cx = iw / 2 + clamp(pan.x) * (iw - sw) / 2, cy = ih / 2 + clamp(pan.y) * (ih - sh) / 2;
  return { sx: cx - sw / 2, sy: cy - sh / 2, sw, sh, scale: s };
}
export const clamp = (v, lo = -1, hi = 1) => Math.min(hi, Math.max(lo, v || 0));

/**
 * Pan change for a pointer drag of (dx, dy) canvas pixels in a cell: dragging right shows more of the left side.
 * Returns the new pan, clamped.
 */
export function dragPan(iw, ih, cw, ch, zoom, pan, dx, dy) {
  const { sw, sh, scale } = coverSource(iw, ih, cw, ch, zoom, pan);
  const ox = (iw - sw) / 2, oy = (ih - sh) / 2;
  return { x: ox > 0.5 ? clamp(pan.x - dx / scale / ox) : 0, y: oy > 0.5 ? clamp(pan.y - dy / scale / oy) : 0 };
}

/**
 * The long side at which every photo is shown at least at its own resolution in its cell (no detail thrown away),
 * for "Full detail". Ignores gaps, which only make cells smaller.
 */
export function fullDetailSide(layout, ratio, photos) {
  const { w, h } = outputSize(ratio, 1000);
  let best = 0;
  layout.cells.forEach(([, , fw, fh], i) => {
    const p = photos[i];
    if (!p) return;
    const cw = fw * w, ch = fh * h;
    const s = Math.max(cw / p.w, ch / p.h) * Math.max(1, p.zoom ?? 1); // canvas px per photo px at long side 1000
    best = Math.max(best, 1000 / s);
  });
  return Math.round(best) || 2048;
}

/** Known browser limits. iOS/iPadOS Safari: 16,777,216 px per canvas. Chromium/Firefox: 32,767 px a side, about 268 MP. */
export function knownLimit(ua = typeof navigator === "undefined" ? "" : navigator.userAgent) {
  const safari = /Safari\//.test(ua) && !/Chrome|Chromium|CriOS|Edg|Firefox|FxiOS|Android/.test(ua);
  const ios = /iPhone|iPad|iPod/.test(ua) || (safari && typeof navigator !== "undefined" && navigator.maxTouchPoints > 1);
  return safari || ios ? { area: 16777216, side: 16384 } : { area: 268435456, side: 32767 };
}

/** Scale w×h down (keeping its shape) to fit `limit` {area, side} and `maxSide`. */
export function fitLimit(w, h, limit, maxSide = Infinity) {
  let k = Math.min(1, limit.side / Math.max(w, h), maxSide / Math.max(w, h), Math.sqrt(limit.area / (w * h)));
  if (k >= 1) return { w, h, capped: false };
  let ow = Math.floor(w * k), oh = Math.floor(h * k);
  while (ow * oh > limit.area) { k *= 0.999; ow = Math.floor(w * k); oh = Math.floor(h * k); }
  return { w: Math.max(1, ow), h: Math.max(1, oh), capped: true };
}

/** Can this browser really draw a canvas of w×h? Writes and reads back the last pixel. */
export function probeCanvas(w, h) {
  try {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const x = c.getContext("2d");
    if (!x) return false;
    x.fillStyle = "#010203"; x.fillRect(w - 1, h - 1, 1, 1);
    const d = x.getImageData(w - 1, h - 1, 1, 1).data;
    c.width = c.height = 0; // free it now
    return d[0] === 1 && d[1] === 2 && d[2] === 3;
  } catch { return false; }
}
