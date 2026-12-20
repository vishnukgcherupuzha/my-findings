// Smart cell detection for forms and tables.
// PDFs draw tables as plain lines, so there is no "cell" to type into. Given a point on the page we
// look at the rendered background and cast rays left/right/up/down until each one meets a border:
// a run of pixels that differs from the cell's own colour AND continues along the border direction
// (so letters inside the cell are skipped, only real lines count).

const cache = new Map(); // layout key -> Promise<{ data, w, h, s }>
const ready = new Map(); // layout key -> decoded raster

const img = (src) => new Promise((resolve) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => resolve(null); i.src = src; });
// Reflowed pages draw their background in slices (see reflow.js), so detection runs on the page as displayed.
const keyOf = (page) => !page.slices ? page.bg : `${page.bg.length}:${page.bg.slice(-64)}|${page.slices.map((s) => `${s.y},${s.h},${s.sy ?? ""},${s.fill ? s.fill.length + s.fill.slice(-24) : ""}`).join(";")}`;

function load(page) {
  if (!page.bg) return Promise.resolve(null);
  const key = keyOf(page);
  if (!cache.has(key)) {
    // Decoded rasters are large: keep only the few most recent pages.
    while (cache.size >= 4) { const k = cache.keys().next().value; cache.delete(k); ready.delete(k); }
    cache.set(key, (async () => {
      const im = await img(page.bg);
      if (!im) return null;
      const c = document.createElement("canvas");
      c.width = im.naturalWidth; c.height = im.naturalHeight;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      const s = c.width / page.w;
      if (!page.slices) ctx.drawImage(im, 0, 0);
      else {
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
        for (const sl of page.slices) {
          if (sl.fill) { const f = await img(sl.fill); if (f) ctx.drawImage(f, 0, 0, f.naturalWidth, f.naturalHeight, 0, sl.y * s, c.width, sl.h * s); }
          else ctx.drawImage(im, 0, sl.sy * s, c.width, sl.h * s, 0, sl.y * s, c.width, sl.h * s);
        }
      }
      const r = { data: ctx.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height, s };
      ready.set(key, r);
      return r;
    })());
  }
  return cache.get(key);
}

/** The background as originally rendered (no reflow slices). */
const source = (page) => load({ w: page.w, bg: page.bg });

/**
 * Per CSS-px row of the original background: blank (nothing drawn), cont (identical to the rows
 * either side, e.g. inside a table) and ink. Used by reflow.js to pick page breaks and bands.
 */
const rowCache = new Map();
export async function rowInfo(page) {
  if (!page.bg) return null;
  if (rowCache.has(page.bg)) return rowCache.get(page.bg);
  const r = await source(page);
  if (!r) return null;
  const { data, w, s } = r, H = Math.floor(r.h / s);
  const blank = new Uint8Array(H), cont = new Uint8Array(H), ink = new Uint8Array(H);
  const rowBlank = (j) => { for (let k = j * w * 4, e = k + w * 4; k < e; k += 4) if (data[k] + data[k + 1] + data[k + 2] < 735) return false; return true; };
  const same = (a, b) => {
    if (a < 0 || b < 0 || a >= r.h || b >= r.h) return false;
    for (let i = 0; i < w * 4; i += 4) {
      const p = a * w * 4 + i, q = b * w * 4 + i;
      if (Math.abs(data[p] - data[q]) + Math.abs(data[p + 1] - data[q + 1]) + Math.abs(data[p + 2] - data[q + 2]) > 40) return false;
    }
    return true;
  };
  for (let y = 0; y < H; y++) {
    const a = Math.floor(y * s), b = Math.min(r.h - 1, Math.ceil((y + 1) * s) - 1);
    let bl = true;
    for (let j = a; j <= b && bl; j++) bl = rowBlank(j);
    blank[y] = bl ? 1 : 0; ink[y] = bl ? 0 : 1;
    cont[y] = !bl && same(a - 1, a) && same(b, b + 1) && same(a, b) ? 1 : 0;
  }
  const info = { blank, cont, ink };
  while (rowCache.size >= 6) rowCache.delete(rowCache.keys().next().value);
  rowCache.set(page.bg, info);
  return info;
}
export const rowInfoSync = (bg) => rowCache.get(bg) || null;

/** One row of the page as displayed at y, as a tiny PNG to stretch when a cell grows. */
export async function rowImage(page, y) {
  const r = await load(page);
  if (!r) return null;
  const j = Math.max(0, Math.min(r.h - 1, Math.round(y * r.s)));
  const c = document.createElement("canvas");
  c.width = r.w; c.height = 1;
  const ctx = c.getContext("2d");
  const row = ctx.createImageData(r.w, 1);
  row.data.set(r.data.subarray(j * r.w * 4, (j + 1) * r.w * 4));
  ctx.putImageData(row, 0, 0);
  return c.toDataURL("image/png");
}

/** Warm the cache so the first click/hover on a page is instant. */
export const preloadCells = (page) => { load(page); };

/** Synchronous lookup if the page raster is already decoded (used for hover previews). */
export function cellAtSync(page, x, y) {
  const r = page.bg && ready.get(keyOf(page));
  return r ? find(r, x, y) : null;
}

export async function cellAt(page, x, y) {
  const r = await load(page);
  return r ? find(r, x, y) : null;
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
