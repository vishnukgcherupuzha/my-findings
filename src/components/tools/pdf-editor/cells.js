// Smart cell detection for forms and tables.
// PDFs draw tables as plain lines, so there is no "cell" to type into. Given a point on the page we
// look at the rendered background and cast rays left/right/up/down until each one meets a border:
// a run of pixels that differs from the cell's own colour AND continues along the border direction
// (so letters inside the cell are skipped, only real lines count).

const cache = new Map(); // page.bg -> Promise<{ data, w, h, s }>
const ready = new Map(); // page.bg -> decoded raster

function load(page) {
  if (!page.bg) return Promise.resolve(null);
  if (!cache.has(page.bg)) {
    // Decoded rasters are large: keep only the few most recent pages.
    while (cache.size >= 3) { const k = cache.keys().next().value; cache.delete(k); ready.delete(k); }
    cache.set(page.bg, new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas");
        c.width = img.naturalWidth; c.height = img.naturalHeight;
        const ctx = c.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        const r = { data: ctx.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height, s: c.width / page.w };
        ready.set(page.bg, r);
        resolve(r);
      };
      img.onerror = () => resolve(null);
      img.src = page.bg;
    }));
  }
  return cache.get(page.bg);
}

/** Warm the cache so the first click/hover on a page is instant. */
export const preloadCells = (page) => { load(page); };

/** Synchronous lookup if the page raster is already decoded (used for hover previews). */
export function cellAtSync(page, x, y) {
  const r = ready.get(page.bg);
  return r ? find(r, x, y) : null;
}

export async function cellAt(page, x, y) {
  const r = await load(page);
  if (!r) return null;
  ready.set(page.bg, r);
  return find(r, x, y);
}

function find({ data, w, h, s }, x, y) {
  const px = Math.round(x * s), py = Math.round(y * s);
  if (px < 0 || py < 0 || px >= w || py >= h) return null;
  const at = (i, j) => { const k = (j * w + i) * 4; return [data[k], data[k + 1], data[k + 2]]; };
  const base = at(px, py);
  const diff = (c) => Math.abs(c[0] - base[0]) + Math.abs(c[1] - base[1]) + Math.abs(c[2] - base[2]);
  const ink = (i, j) => i >= 0 && j >= 0 && i < w && j < h && diff(at(i, j)) > 110;
  // A border pixel must be part of a line running perpendicular to the ray.
  const span = Math.max(8, Math.round(7 * s)); // ±7 page px: taller than most glyph stems, shorter than any real cell
  const vline = (i, j) => { let n = 0; for (let d = -span; d <= span; d += 2) if (ink(i, j + d) || ink(i - 1, j + d) || ink(i + 1, j + d)) n++; return n >= span - 1; };
  const hline = (i, j) => { let n = 0; for (let d = -span; d <= span; d += 2) if (ink(i + d, j) || ink(i + d, j - 1) || ink(i + d, j + 1)) n++; return n >= span - 1; };

  const ray = (dx, dy) => {
    for (let i = px + dx, j = py + dy; i >= 0 && j >= 0 && i < w && j < h; i += dx, j += dy) {
      if (ink(i, j) && (dx ? vline(i, j) : hline(i, j))) return dx ? i : j;
    }
    return null;
  };
  const L = ray(-1, 0), R = ray(1, 0), T = ray(0, -1), B = ray(0, 1);
  if ([L, R, T, B].some((v) => v == null)) return null;
  const cell = { x: (L + 1) / s, y: (T + 1) / s, w: (R - L - 1) / s, h: (B - T - 1) / s };
  // Reject slivers and "cells" that are really the whole page.
  if (cell.w < 24 || cell.h < 12 || cell.w > (w / s) * 0.97 || cell.h > (h / s) * 0.9) return null;
  return cell;
}

/** Where to start typing inside a cell: below any text already in it, with comfortable padding. */
export function slotIn(cell, items, size = 13) {
  const pad = Math.min(8, cell.w * 0.06, cell.h * 0.2);
  const inside = items.filter((it) => it.type === "text" && !it.hidden && it.x >= cell.x - 2 && it.x < cell.x + cell.w && it.y >= cell.y - 2 && it.y < cell.y + cell.h);
  const below = inside.reduce((m, it) => Math.max(m, it.y + it.size * 1.25), cell.y + pad);
  const y = Math.min(below + (inside.length ? 4 : 0), cell.y + cell.h - size * 1.4);
  return { x: cell.x + pad, y: Math.max(cell.y + pad * 0.6, y), w: Math.max(20, cell.w - pad * 2), size: clampSize(cell, size) };
}
const clampSize = (cell, size) => Math.max(8, Math.min(size, cell.h * 0.6));
