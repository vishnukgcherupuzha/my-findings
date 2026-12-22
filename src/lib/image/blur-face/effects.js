// Picmend: filter-free redaction. Blur, pixelate and solid cover done in plain JavaScript on RGBA pixels, so the
// result is the same in every browser. Canvas `ctx.filter = "blur()"` is missing or weak in WebKit, and a weak
// blur can leave original pixels behind, so nothing here relies on it.
//
// Every effect first composites the box over its own opaque average colour, so a transparent hole in a PNG can
// never show what is behind it, and the output inside the box is always fully opaque.
// Blur = shrink to a few cells (most detail is gone), smooth back up, three box-blur passes (close to a Gaussian),
// then a little noise, so the box can't be "un-blurred" by deconvolution and no pixel keeps its exact value.

/** @typedef {{ x: number, y: number, w: number, h: number }} Box */
/** @typedef {{ kind?: "blur" | "pixelate" | "solid", strength?: number, colour?: string | number[] }} EffectOptions */

export const EFFECTS = ["solid", "blur", "pixelate"];
export const DEFAULT_STRENGTH = 60;

/** "#rgb", "#rrggbb" or [r, g, b] -> [r, g, b]. Anything else is black. */
export function parseColour(c) {
  if (Array.isArray(c)) return [c[0] | 0, c[1] | 0, c[2] | 0];
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(c ?? "").trim());
  if (!m) return [0, 0, 0];
  const h = m[1].length === 3 ? [...m[1]].map((x) => x + x).join("") : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

/** The box in whole pixels, grown outwards to cover every touched pixel and clipped to the image. Null if empty. */
export function pixelBox(box, W, H) {
  const x0 = Math.max(0, Math.floor(Math.min(box.x, box.x + box.w)));
  const y0 = Math.max(0, Math.floor(Math.min(box.y, box.y + box.h)));
  const x1 = Math.min(W, Math.ceil(Math.max(box.x, box.x + box.w)));
  const y1 = Math.min(H, Math.ceil(Math.max(box.y, box.y + box.h)));
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

const clamp01 = (v) => Math.max(0, Math.min(100, Number.isFinite(+v) ? +v : DEFAULT_STRENGTH)) / 100;

/** Cells across the longer side for blur: 14 at strength 0, 3 at strength 100. */
export const blurCells = (strength) => Math.round(14 - 11 * clamp01(strength));

/** Pixelate block size: at least 8 px and at least a twelfth of the longer side, bigger with strength. */
export const pixelBlock = (w, h, strength) => Math.max(8, Math.ceil(Math.max(w, h) / (12 - 6 * clamp01(strength))));

/** Small deterministic PRNG (mulberry32), seeded from the box so the preview doesn't shimmer. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The box's pixels composited over their alpha-weighted average colour: opaque RGB floats (w*h*3).
 * A fully transparent box gets mid grey.
 */
function opaqueRgb(data, W, r) {
  const n = r.w * r.h, out = new Float32Array(n * 3);
  let sr = 0, sg = 0, sb = 0, sa = 0;
  for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
    const i = ((r.y + y) * W + r.x + x) * 4, a = data[i + 3];
    sr += data[i] * a; sg += data[i + 1] * a; sb += data[i + 2] * a; sa += a;
  }
  const avg = sa ? [sr / sa, sg / sa, sb / sa] : [128, 128, 128];
  for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
    const i = ((r.y + y) * W + r.x + x) * 4, k = data[i + 3] / 255, o = (y * r.w + x) * 3;
    out[o] = data[i] * k + avg[0] * (1 - k);
    out[o + 1] = data[i + 1] * k + avg[1] * (1 - k);
    out[o + 2] = data[i + 2] * k + avg[2] * (1 - k);
  }
  return out;
}

/** Area-average a w*h RGB float image down to sw*sh. */
function shrink(src, w, h, sw, sh) {
  const out = new Float32Array(sw * sh * 3);
  for (let j = 0; j < sh; j++) {
    const y0 = Math.floor((j * h) / sh), y1 = Math.max(y0 + 1, Math.floor(((j + 1) * h) / sh));
    for (let i = 0; i < sw; i++) {
      const x0 = Math.floor((i * w) / sw), x1 = Math.max(x0 + 1, Math.floor(((i + 1) * w) / sw));
      let r = 0, g = 0, b = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const o = (y * w + x) * 3; r += src[o]; g += src[o + 1]; b += src[o + 2]; }
      const n = (x1 - x0) * (y1 - y0), o = (j * sw + i) * 3;
      out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n;
    }
  }
  return out;
}

/** Bilinear upscale of an sw*sh RGB float image to w*h. */
function grow(src, sw, sh, w, h) {
  const out = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    const fy = Math.max(0, Math.min(sh - 1, ((y + 0.5) * sh) / h - 0.5)), y0 = Math.floor(fy), y1 = Math.min(sh - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.max(0, Math.min(sw - 1, ((x + 0.5) * sw) / w - 0.5)), x0 = Math.floor(fx), x1 = Math.min(sw - 1, x0 + 1), tx = fx - x0;
      const a = (y0 * sw + x0) * 3, b = (y0 * sw + x1) * 3, c = (y1 * sw + x0) * 3, d = (y1 * sw + x1) * 3, o = (y * w + x) * 3;
      for (let k = 0; k < 3; k++) {
        const top = src[a + k] + (src[b + k] - src[a + k]) * tx, bot = src[c + k] + (src[d + k] - src[c + k]) * tx;
        out[o + k] = top + (bot - top) * ty;
      }
    }
  }
  return out;
}

/** One box-blur pass of radius r along rows (step 3, stride w*3) or columns, edges clamped. In place via a line buffer. */
function boxPass(img, w, h, r, horizontal) {
  const len = horizontal ? w : h, lines = horizontal ? h : w, line = new Float32Array(len * 3), span = 2 * r + 1;
  for (let l = 0; l < lines; l++) {
    const at = (p) => (horizontal ? (l * w + p) : (p * w + l)) * 3;
    for (let p = 0; p < len; p++) { const o = at(p); line[p * 3] = img[o]; line[p * 3 + 1] = img[o + 1]; line[p * 3 + 2] = img[o + 2]; }
    for (let k = 0; k < 3; k++) {
      const v = (p) => line[Math.max(0, Math.min(len - 1, p)) * 3 + k];
      let sum = 0;
      for (let p = -r; p <= r; p++) sum += v(p);
      for (let p = 0; p < len; p++) {
        img[at(p) + k] = sum / span;
        sum += v(p + r + 1) - v(p - r);
      }
    }
  }
}

/**
 * Apply one effect to a box of an RGBA buffer, in place. Pure: runs anywhere (browser, worker, Node).
 * @param {Uint8ClampedArray} data RGBA, W*H*4
 * @param {number} W
 * @param {number} H
 * @param {Box} box in pixels of this buffer
 * @param {EffectOptions} [opts]
 * @returns {Uint8ClampedArray} the same buffer
 */
export function applyEffectData(data, W, H, box, { kind = "blur", strength = DEFAULT_STRENGTH, colour = "#000000" } = {}) {
  const r = pixelBox(box, W, H);
  if (!r) return data;
  const put = (x, y, R, G, B) => { const i = ((r.y + y) * W + r.x + x) * 4; data[i] = R; data[i + 1] = G; data[i + 2] = B; data[i + 3] = 255; };

  if (kind === "solid") {
    const [R, G, B] = parseColour(colour);
    for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) put(x, y, R, G, B);
    return data;
  }

  const rgb = opaqueRgb(data, W, r);
  if (kind === "pixelate") {
    const s = pixelBlock(r.w, r.h, strength);
    for (let by = 0; by < r.h; by += s) for (let bx = 0; bx < r.w; bx += s) {
      const ex = Math.min(r.w, bx + s), ey = Math.min(r.h, by + s);
      let R = 0, G = 0, B = 0;
      for (let y = by; y < ey; y++) for (let x = bx; x < ex; x++) { const o = (y * r.w + x) * 3; R += rgb[o]; G += rgb[o + 1]; B += rgb[o + 2]; }
      const n = (ex - bx) * (ey - by);
      R = Math.round(R / n); G = Math.round(G / n); B = Math.round(B / n);
      for (let y = by; y < ey; y++) for (let x = bx; x < ex; x++) put(x, y, R, G, B);
    }
    return data;
  }

  // Blur.
  const cells = blurCells(strength), long = Math.max(r.w, r.h), f = long / cells;
  const sw = Math.min(r.w, Math.max(2, Math.round(r.w / f))), sh = Math.min(r.h, Math.max(2, Math.round(r.h / f)));
  const img = grow(shrink(rgb, r.w, r.h, sw, sh), sw, sh, r.w, r.h);
  const rad = Math.max(1, Math.round(f / 2));
  for (let p = 0; p < 3; p++) { boxPass(img, r.w, r.h, rad, true); boxPass(img, r.w, r.h, rad, false); }
  // Noise of 2-5 levels per channel, never zero, turned inwards at 0 and 255, so even a flat area changes.
  const rand = rng((r.x * 73856093) ^ (r.y * 19349663) ^ (r.w * 83492791) ^ r.h);
  for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
    const o = (y * r.w + x) * 3, c = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      const v = Math.round(img[o + k]), n = 2 + Math.floor(rand() * 4), up = rand() < 0.5;
      c[k] = up ? (v + n > 255 ? v - n : v + n) : (v - n < 0 ? v + n : v - n);
    }
    put(x, y, c[0], c[1], c[2]);
  }
  return data;
}

/**
 * Apply one effect to a canvas (or its 2D context), in place. Reads and writes only the box.
 * @param {CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | HTMLCanvasElement | OffscreenCanvas} target
 * @param {Box} box in canvas pixels
 * @param {EffectOptions} [opts]
 */
export function applyEffect(target, box, opts = {}) {
  const ctx = "getImageData" in target ? target : target.getContext("2d", { willReadFrequently: true });
  const r = pixelBox(box, ctx.canvas.width, ctx.canvas.height);
  if (!r) return;
  if (opts.kind === "solid") {
    const [R, G, B] = parseColour(opts.colour ?? "#000000");
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = "copy"; ctx.filter = "none";
    ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
    ctx.fillStyle = `rgb(${R}, ${G}, ${B})`; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.restore();
    return;
  }
  const img = ctx.getImageData(r.x, r.y, r.w, r.h);
  applyEffectData(img.data, r.w, r.h, { x: 0, y: 0, w: r.w, h: r.h }, opts);
  ctx.putImageData(img, r.x, r.y);
}
