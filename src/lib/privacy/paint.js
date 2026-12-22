// Screenshot scrubber: draw the picture with its active boxes applied. Same idea as Picmend's redact renderer
// (src/lib/image/editor/render.js), kept separate so Picmend is untouched. Solid boxes replace the pixels
// completely; pixelate and blur are heavy, but text under them can sometimes be guessed back, so text defaults to solid.

import { applyEffect } from "../image/blur-face/effects.js";

const mk = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };

/** Apply one box with the filter-free effects from lib/image/blur-face/effects.js: the same pixels in every browser.
 * Solid replaces the pixels; blur and pixelate never keep an original pixel (Safari has no canvas filter, and the
 * old shrink-and-grow fallback left about 5% of them). */
function effect(ctx, r, mode) {
  if (r.w < 1 || r.h < 1) return;
  applyEffect(ctx, r, mode === "solid" ? { kind: "solid", colour: "#000000" } : { kind: mode === "pixelate" ? "pixelate" : "blur", strength: 70 });
}

/**
 * Draw `src` onto `ctx` at scale `s` with every box that is on.
 * @param {CanvasRenderingContext2D} ctx
 * @param {HTMLCanvasElement|ImageBitmap} src full-resolution picture
 * @param {{ x: number, y: number, w: number, h: number, mode: string, on: boolean }[]} boxes image pixels
 * @param {number} s canvas pixels per image pixel
 */
export function paint(ctx, src, boxes, s = 1) {
  const W = Math.round(src.width * s), H = Math.round(src.height * s);
  ctx.clearRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, W, H);
  // Blur and pixelate first, solids last, so a solid box always wins where boxes overlap.
  const on = boxes.filter((b) => b.on);
  const rect = (b) => ({ x: Math.floor(b.x * s), y: Math.floor(b.y * s), w: Math.ceil(b.w * s), h: Math.ceil(b.h * s) });
  for (const b of on.filter((b) => b.mode !== "solid")) effect(ctx, rect(b), b.mode);
  for (const b of on.filter((b) => b.mode === "solid")) effect(ctx, rect(b), "solid");
}

/**
 * Full-resolution export.
 * @returns {Promise<Blob>}
 */
export function render(src, boxes, type = "image/png", quality = 0.92) {
  const c = mk(src.width, src.height);
  const ctx = c.getContext("2d");
  if (type === "image/jpeg") { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); }
  paint(ctx, src, boxes, 1);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't save the picture. It may be too big for this device."))), type, quality));
}
