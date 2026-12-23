// Turn a page a quarter clockwise. Items keep their own box and turn about their top-left corner
// (the same transform the canvas and the export use), the background raster is redrawn turned.
import { slicesOf } from "./reflow.js";

const R = (n) => Math.round(n * 100) / 100;

const loadImg = (src) => new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error("Image failed")); i.src = src; });

/** Has reflow moved, stretched or cut off part of the page's background? */
const reflowed = (p) => !!p.slices && (p.slices.some((s) => s.fill || Math.abs(s.sy - s.y) > 0.05) || p.h - p.slices.reduce((sum, s) => sum + s.h, 0) > 1);

/** Page model without its pictures: size, items and links after the turn. Reflow data no longer applies. */
export function rotateModel(p) {
  const H = p.h;
  const items = p.items.map((it) => {
    // eslint-disable-next-line no-unused-vars
    const { grow, cell, band, rowId, want, flowH, contOf, ...rest } = it;
    return { ...rest, x: R(H - it.y), y: R(it.x), angle: ((it.angle || 0) + 90) % 360 };
  });
  const links = (p.links || []).map((l) => ({ url: l.url, x: R(H - l.y - l.h), y: R(l.x), w: l.h, h: l.w }));
  // The turned background has any reflow baked in, so it no longer matches the page in the original file: drop the link.
  // `from` only says which page it was, so that the export can tell what was lost.
  const src = p.src && !reflowed(p) ? { src: { ...p.src, rot: (p.src.rot + 90) % 360 } } : p.src || p.from !== undefined ? { from: p.src?.index ?? p.from } : null;
  return { id: p.id, w: p.h, h: p.w, bg: p.bg, thumb: p.thumb, items, links, ...src };
}

/** Draw `paint(ctx, w, h)` on a w x h picture and return it turned a quarter clockwise. */
function turned(w, h, type, paint) {
  const c = document.createElement("canvas");
  c.width = h; c.height = w;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, h, w);
  ctx.translate(h, 0); ctx.rotate(Math.PI / 2);
  paint(ctx);
  return c.toDataURL(type, 0.8);
}

export async function rotatePage(p) {
  const out = rotateModel(p);
  if (p.bg) {
    const bg = await loadImg(p.bg), W = bg.naturalWidth, H = bg.naturalHeight, s = H / p.h;
    const fills = new Map();
    for (const sl of slicesOf(p)) if (sl.fill && !fills.has(sl.fill)) fills.set(sl.fill, await loadImg(sl.fill));
    const ordered = [...slicesOf(p)].sort((a, b) => !!a.fixed - !!b.fixed);
    out.bg = turned(W, H, "image/png", (ctx) => {
      if (!p.slices) { ctx.drawImage(bg, 0, 0); return; }
      for (const sl of ordered) {
        if (sl.fill) ctx.drawImage(fills.get(sl.fill), 0, sl.y * s, W, sl.h * s);
        else ctx.drawImage(bg, 0, sl.sy * s, W, sl.h * s, 0, sl.y * s, W, sl.h * s);
      }
    });
  }
  if (p.thumb) {
    const t = await loadImg(p.thumb);
    out.thumb = turned(t.naturalWidth, t.naturalHeight, "image/jpeg", (ctx) => ctx.drawImage(t, 0, 0));
  }
  return out;
}
