// Screenshot scrubber: draw the picture with its active boxes applied. Same idea as Picmend's redact renderer
// (src/lib/image/editor/render.js), kept separate so Picmend is untouched. Solid boxes replace the pixels
// completely; pixelate and blur are heavy, but text under them can sometimes be guessed back, so text defaults to solid.

const mk = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };

function effect(ctx, src, r, mode) {
  const { x, y, w, h } = r;
  if (w < 1 || h < 1) return;
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  if (mode === "pixelate") {
    // Big cells: at least 8 per box side is too readable for text, so cells scale with the box.
    const cell = Math.max(6, Math.round(Math.max(w, h) / 8));
    const tw = Math.max(1, Math.round(w / cell)), th = Math.max(1, Math.round(h / cell));
    const t = mk(tw, th); t.getContext("2d").drawImage(src, x, y, w, h, 0, 0, tw, th);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(t, 0, 0, tw, th, x, y, w, h);
  } else if (mode === "blur") {
    const px = Math.max(6, Math.round(Math.min(w, h) * 0.25));
    if ("filter" in ctx && ctx.filter === "none") {
      const pad = px * 2;
      ctx.filter = `blur(${px}px)`;
      ctx.drawImage(src, x - pad, y - pad, w + pad * 2, h + pad * 2, x - pad, y - pad, w + pad * 2, h + pad * 2);
      ctx.filter = "none";
    } else {
      // Safari has no canvas filter: shrink hard and scale back up with smoothing.
      const k = Math.max(3, px / 2), tw = Math.max(1, Math.round(w / k)), th = Math.max(1, Math.round(h / k));
      const t = mk(tw, th); t.getContext("2d").drawImage(src, x, y, w, h, 0, 0, tw, th);
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
      ctx.drawImage(t, 0, 0, tw, th, x, y, w, h);
    }
  } else {
    ctx.fillStyle = "#000";
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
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
  const soft = on.filter((b) => b.mode !== "solid");
  if (soft.length) {
    // Effects sample an untouched copy in canvas pixels, so overlapping boxes don't compound.
    const base = s === 1 ? src : mk(W, H);
    if (base !== src) base.getContext("2d").drawImage(ctx.canvas, 0, 0);
    for (const b of soft) effect(ctx, base, rect(b), b.mode);
  }
  for (const b of on.filter((b) => b.mode === "solid")) effect(ctx, src, rect(b), "solid");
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
