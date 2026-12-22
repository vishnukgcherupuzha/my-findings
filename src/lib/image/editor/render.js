// Picmend editor: renderer. Turns (source bitmap + doc) into pixels on a canvas.
// Stages are cached so moving a text box doesn't re-run adjustments, and a slider drag doesn't re-rotate.
//   1. geo:   source (+ cut-out mask, + background fill) turned, flipped and straightened, at scale s
//   2. tone:  geo + adjustments and preset
//   3. final: tone + redactions + objects (cheap, every frame)
// Coordinates: everything is in "turned image" pixels (W×H after quarter turns); scale s maps to canvas pixels.

import { applyAdjust, combine } from "./adjust.js";
import { coverScale, turnedSize } from "./geometry.js";
import { applyEffect, pixelBox } from "../blur-face/effects.js";

export const FONTS = [
  { id: "Inter Variable", label: "Clean", css: '"Inter Variable", Inter, system-ui, sans-serif', weight: 600 },
  { id: "bold", label: "Bold", css: '"Inter Variable", Inter, system-ui, sans-serif', weight: 850 },
  { id: "serif", label: "Serif", css: '"Fraunces", Georgia, "Times New Roman", serif', weight: 600, italic: true },
  { id: "mono", label: "Mono", css: '"JetBrains Mono Variable", ui-monospace, monospace', weight: 600 },
  { id: "hand", label: "Hand", css: '"Segoe Print", "Bradley Hand", "Comic Sans MS", cursive', weight: 600 },
];
export const fontOf = (id) => FONTS.find((f) => f.id === id) ?? FONTS[0];

const mk = (w, h) => {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
};

/** Source with the background-removal mask applied (and an optional colour behind). Cached by the caller. */
export function cutSource(src, mask, bg) {
  const c = mk(src.width, src.height), x = c.getContext("2d");
  x.drawImage(mask, 0, 0, c.width, c.height);
  x.globalCompositeOperation = "source-in";
  x.drawImage(src, 0, 0, c.width, c.height);
  if (bg) { x.globalCompositeOperation = "destination-over"; x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); }
  return c;
}

/** Stage 1: geometry. */
export function renderGeo(src, doc, s) {
  const { w: W, h: H } = turnedSize(doc.w, doc.h, doc.rot);
  const c = mk(W * s, H * s), x = c.getContext("2d");
  x.imageSmoothingQuality = "high";
  x.translate(c.width / 2, c.height / 2);
  if (doc.angle) {
    x.rotate((doc.angle * Math.PI) / 180);
    const k = coverScale(W, H, doc.angle);
    x.scale(k, k);
  }
  x.rotate((doc.rot * Math.PI) / 180);
  x.scale(doc.flipX ? -1 : 1, doc.flipY ? -1 : 1);
  x.drawImage(src, (-doc.w * s) / 2, (-doc.h * s) / 2, doc.w * s, doc.h * s);
  return c;
}

/** Stage 2: tone. Returns a new canvas (or the input when nothing changes). */
export function renderTone(geo, doc) {
  const { a, mono } = combine(doc.adjust, doc.preset, doc.strength);
  if (!mono && Object.values(a).every((v) => !v)) return geo;
  const c = mk(geo.width, geo.height), x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(geo, 0, 0);
  const img = x.getImageData(0, 0, c.width, c.height);
  applyAdjust(img.data, c.width, c.height, a, mono);
  x.putImageData(img, 0, 0);
  return c;
}

// Blurred/pixelated boxes, cached per `base` canvas (a new tone canvas means a new picture, so a fresh cache) and per
// object id, keyed on the whole-pixel rect, mode and amount. Dragging a text box then redraws a blur box from cache.
const redactCache = new WeakMap();

/** The effect for one box as its own canvas, computed from the untouched `base`, cached. */
function redacted(base, o, r) {
  let byId = redactCache.get(base);
  if (!byId) redactCache.set(base, (byId = new Map()));
  const key = `${r.x},${r.y},${r.w},${r.h},${o.mode},${o.amount ?? 60}`, hit = byId.get(o.id);
  if (hit?.key === key) return hit.canvas;
  const c = mk(r.w, r.h), cx = c.getContext("2d", { willReadFrequently: true });
  cx.drawImage(base, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
  applyEffect(cx, { x: 0, y: 0, w: r.w, h: r.h }, { kind: o.mode === "pixelate" ? "pixelate" : "blur", strength: o.amount ?? 60 });
  if (byId.size > 64) byId.clear();
  byId.set(o.id, { key, canvas: c });
  return c;
}

/** Pixelate or blur a rectangle of `base` onto ctx. Rect in canvas pixels. */
function redact(ctx, base, o, s) {
  const r = bounds(o), x = r.x * s, y = r.y * s, w = r.w * s, h = r.h * s;
  if (w < 1 || h < 1) return;
  if (o.pts) return redactStroke(ctx, base, o, s, { x, y, w, h });
  if (o.mode === "solid") {
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.fillStyle = o.color ?? "#111"; ctx.fillRect(x, y, w, h);
    ctx.restore();
    return;
  }
  // Filter-free blur/pixelate (same result in every browser, no original pixel kept), from the untouched `base`.
  // The box is grown to whole pixels and drawn unclipped and opaque, so no edge pixel is blended with the original.
  const p = pixelBox({ x, y, w, h }, base.width, base.height);
  if (p) ctx.drawImage(redacted(base, o, p), p.x, p.y);
}

/** Painted blur: the same effect as a box, cut to the brush stroke. */
function redactStroke(ctx, base, o, s, box) {
  const p = pixelBox(box, base.width, base.height);
  if (!p) return;
  const c = mk(p.w, p.h), cx = c.getContext("2d");
  cx.translate(-p.x, -p.y); cx.scale(s, s);
  cx.lineCap = "round"; cx.lineJoin = "round"; cx.lineWidth = o.width; cx.strokeStyle = o.color ?? "#111";
  cx.beginPath(); cx.moveTo(o.pts[0], o.pts[1]);
  if (o.pts.length === 2) cx.lineTo(o.pts[0] + 0.01, o.pts[1]);
  for (let i = 2; i < o.pts.length; i += 2) cx.lineTo(o.pts[i], o.pts[i + 1]);
  cx.stroke();
  if (o.mode !== "solid") {
    cx.setTransform(1, 0, 0, 1, 0, 0);
    cx.globalCompositeOperation = "source-in";
    cx.drawImage(redacted(base, o, p), 0, 0);
  }
  ctx.drawImage(c, p.x, p.y);
}

/** Normalise a rect that may have negative width/height (from dragging up/left). */
export function norm(o) {
  return { x: Math.min(o.x, o.x + o.w), y: Math.min(o.y, o.y + o.h), w: Math.abs(o.w), h: Math.abs(o.h) };
}

/** Text lines and box size, in image pixels. */
export function textBox(o, ctx) {
  const f = fontOf(o.font);
  ctx.font = `${f.italic ? "italic " : ""}${o.bold ? 800 : f.weight} ${o.size}px ${f.css}`;
  const lines = String(o.text || " ").split("\n");
  const lh = o.size * 1.2;
  const w = Math.max(...lines.map((l) => ctx.measureText(l || " ").width));
  const pad = o.bgColor ? o.size * 0.35 : 0;
  return { lines, lh, w: w + pad * 2, h: lines.length * lh + pad * 2, pad };
}

let measureCtx;
const mctx = () => (measureCtx ??= mk(1, 1).getContext("2d"));

/** Axis-aligned bounds of any object in image pixels (for hit testing and handles). */
export function bounds(o) {
  if (o.type === "text") {
    const b = textBox(o, mctx());
    const x = o.align === "center" ? o.x - b.w / 2 : o.align === "right" ? o.x - b.w : o.x;
    return { x, y: o.y, w: b.w, h: b.h };
  }
  if (o.pts) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < o.pts.length; i += 2) { x0 = Math.min(x0, o.pts[i]); x1 = Math.max(x1, o.pts[i]); y0 = Math.min(y0, o.pts[i + 1]); y1 = Math.max(y1, o.pts[i + 1]); }
    const p = (o.width ?? 8) / 2;
    return { x: x0 - p, y: y0 - p, w: x1 - x0 + p * 2, h: y1 - y0 + p * 2 };
  }
  return norm(o);
}

function arrowHead(ctx, x1, y1, x2, y2, size) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - size * Math.cos(a - 0.45), y2 - size * Math.sin(a - 0.45));
  ctx.lineTo(x2 - size * Math.cos(a + 0.45), y2 - size * Math.sin(a + 0.45));
  ctx.closePath(); ctx.fill();
}

/** Draw one object (non-redaction) at scale s. */
export function drawObject(ctx, o, s) {
  ctx.save();
  ctx.globalAlpha = o.opacity ?? 1;
  ctx.scale(s, s);
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  if (o.shadow) { ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = Math.max(4, (o.size ?? o.width ?? 8) * 0.25); ctx.shadowOffsetY = Math.max(2, (o.size ?? 20) * 0.05); }
  switch (o.type) {
    case "text": {
      const b = textBox(o, ctx), f = fontOf(o.font);
      const bx = o.align === "center" ? o.x - b.w / 2 : o.align === "right" ? o.x - b.w : o.x;
      if (o.bgColor) {
        ctx.fillStyle = o.bgColor;
        const r = Math.min(b.h / 2, o.size * 0.3);
        ctx.beginPath(); ctx.roundRect(bx, o.y, b.w, b.h, r); ctx.fill();
        ctx.shadowColor = "transparent";
      }
      ctx.font = `${f.italic ? "italic " : ""}${o.bold ? 800 : f.weight} ${o.size}px ${f.css}`;
      ctx.textBaseline = "top"; ctx.textAlign = o.align ?? "left";
      const tx = o.align === "center" ? bx + b.w / 2 : o.align === "right" ? bx + b.w - b.pad : bx + b.pad;
      b.lines.forEach((l, i) => {
        const ty = o.y + b.pad + i * b.lh + (b.lh - o.size) / 2;
        if (o.stroke) { ctx.lineWidth = Math.max(2, o.size / 8); ctx.strokeStyle = o.strokeColor ?? "#000"; ctx.strokeText(l, tx, ty); }
        ctx.fillStyle = o.color; ctx.fillText(l, tx, ty);
      });
      break;
    }
    case "rect": case "ellipse": {
      const r = norm(o);
      ctx.beginPath();
      if (o.type === "rect") ctx.roundRect(r.x, r.y, r.w, r.h, o.radius ?? 0);
      else ctx.ellipse(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, r.h / 2, 0, 0, Math.PI * 2);
      if (o.fill) { ctx.fillStyle = o.fill; ctx.fill(); }
      if (o.width) { ctx.lineWidth = o.width; ctx.strokeStyle = o.color; ctx.stroke(); }
      break;
    }
    case "line": case "arrow": {
      ctx.strokeStyle = o.color; ctx.fillStyle = o.color; ctx.lineWidth = o.width;
      const len = Math.hypot(o.w, o.h), head = Math.max(o.width * 3.2, 12);
      const k = o.type === "arrow" && len ? Math.max(0, (len - head * 0.8) / len) : 1;
      ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(o.x + o.w * k, o.y + o.h * k); ctx.stroke();
      if (o.type === "arrow") arrowHead(ctx, o.x, o.y, o.x + o.w, o.y + o.h, head);
      break;
    }
    case "draw": {
      if (o.pts.length < 2) break;
      ctx.strokeStyle = o.color; ctx.lineWidth = o.width;
      if (o.marker) { ctx.globalAlpha *= 0.45; ctx.lineCap = "butt"; ctx.globalCompositeOperation = "multiply"; }
      ctx.beginPath(); ctx.moveTo(o.pts[0], o.pts[1]);
      if (o.pts.length === 2) ctx.lineTo(o.pts[0] + 0.01, o.pts[1]);
      // Smooth with quadratic curves through midpoints.
      for (let i = 2; i < o.pts.length - 2; i += 2) {
        const mx = (o.pts[i] + o.pts[i + 2]) / 2, my = (o.pts[i + 1] + o.pts[i + 3]) / 2;
        ctx.quadraticCurveTo(o.pts[i], o.pts[i + 1], mx, my);
      }
      if (o.pts.length > 2) ctx.lineTo(o.pts.at(-2), o.pts.at(-1));
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

/** Stage 3: tone + redactions + objects, onto `out` (a canvas the same size as tone). `skip` hides one object (editing text). */
export function renderFinal(out, tone, doc, s, skip) {
  const x = out.getContext("2d");
  if (out.width !== tone.width || out.height !== tone.height) { out.width = tone.width; out.height = tone.height; }
  x.clearRect(0, 0, out.width, out.height);
  x.drawImage(tone, 0, 0);
  for (const o of doc.objects) {
    if (o.id === skip) continue;
    if (o.type === "redact") redact(x, tone, o, s);
    else drawObject(x, o, s);
  }
  return out;
}

const SAFE_PX = 16_700_000, BIG_PX = 50_000_000; // every browser manages the first (Safari's limit); the second needs memory
let maxPx;
/** The largest photo, in pixels, this device can export without shrinking it. Checked once with a real canvas. */
export function exportLimit() {
  if (maxPx) return maxPx;
  maxPx = SAFE_PX;
  if ((navigator.deviceMemory ?? 0) >= 8) {
    try {
      const c = mk(10_000, 5_000), x = c.getContext("2d", { willReadFrequently: true });
      x.fillRect(9_999, 4_999, 1, 1);
      if (x.getImageData(9_999, 4_999, 1, 1).data[3] === 255) maxPx = BIG_PX;
      c.width = c.height = 1; // give the memory back now
    } catch { /* keep the safe limit */ }
  }
  return maxPx;
}
/** Scale an export has to use on this device: 1 = full resolution. */
export const exportScale = (doc) => Math.min(1, Math.sqrt(exportLimit() / (doc.w * doc.h)));

/** Full-resolution export: crop applied, optional max side. Returns a canvas. */
export function renderExport(src, doc, { maxSide } = {}) {
  const s = exportScale(doc); // the save dialog says so when this is below 1
  const geo = renderGeo(src, doc, s);
  const tone = renderTone(geo, doc);
  const full = renderFinal(mk(tone.width, tone.height), tone, doc, s);
  const c = doc.crop;
  let ow = Math.round(c.w * s), oh = Math.round(c.h * s);
  let k = 1;
  if (maxSide && Math.max(ow, oh) > maxSide) k = maxSide / Math.max(ow, oh);
  const out = mk(ow * k, oh * k), ox = out.getContext("2d");
  ox.imageSmoothingQuality = "high";
  ox.drawImage(full, c.x * s, c.y * s, c.w * s, c.h * s, 0, 0, out.width, out.height);
  return out;
}
