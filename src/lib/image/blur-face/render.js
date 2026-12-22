// Blur faces: draw a photo with its boxes baked in, at any scale (small for the preview, 1 for the download).
import { applyEffect } from "./effects.js";
import { scaleBox } from "./boxes.js";

const mk = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; };

/**
 * @param {CanvasImageSource & { width: number, height: number }} src full-resolution photo
 * @param {import("./boxes.js").Box[]} boxes image pixels
 * @param {{ effect: "solid" | "blur" | "pixelate", strength: number, colour: string }} look the photo's effect
 * @param {number} [s] output pixels per image pixel
 * @param {HTMLCanvasElement} [out] canvas to draw into (resized to fit)
 * @param {string} [bg] colour behind see-through areas (JPG has no transparency)
 * @returns {HTMLCanvasElement}
 */
export function renderPhoto(src, boxes, look, s = 1, out, bg) {
  const W = Math.max(1, Math.round(src.width * s)), H = Math.max(1, Math.round(src.height * s));
  const c = out ?? mk(W, H);
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.clearRect(0, 0, W, H);
  if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H); }
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, W, H);
  // Blur and pixelate first, solid last, so a solid box always wins where boxes overlap.
  const on = boxes.filter((b) => b.on).map((b) => ({ b, kind: b.effect ?? look.effect }));
  for (const { b, kind } of [...on.filter((x) => x.kind !== "solid"), ...on.filter((x) => x.kind === "solid")]) {
    applyEffect(ctx, scaleBox(b, s), { kind, strength: look.strength, colour: look.colour });
  }
  return c;
}
