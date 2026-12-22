// Watermark maths and drawing. Sizes are relative to the photo's width, so one set of options fits every photo in
// a batch. Pure placement maths is separate from canvas code so it can be unit tested.

/** 9-point grid ids, row by row. */
export const POSITIONS = ["tl", "tc", "tr", "ml", "mc", "mr", "bl", "bc", "br"];
export const POSITION_NAMES = { tl: "Top left", tc: "Top centre", tr: "Top right", ml: "Middle left", mc: "Centre", mr: "Middle right", bl: "Bottom left", bc: "Bottom centre", br: "Bottom right" };

export const DEFAULTS = {
  kind: "text", text: "© Your name", font: "Inter Variable", color: "#ffffff", shadow: true,
  opacity: 50, size: 30, pos: "br", offX: 0, offY: 0, tiled: false, angle: 0, spacing: 60,
};

/** Size of the mark in pixels for a photo `W` wide: `size` is the mark's width as a percentage of the photo width. */
export function markSize(W, H, aspect, size) {
  let w = Math.max(1, (W * size) / 100), h = w / aspect;
  // A very tall logo on a wide photo must still fit: cap its height at 90% of the photo.
  if (h > H * 0.9) { h = H * 0.9; w = h * aspect; }
  return { w, h };
}

/**
 * Top-left corner of a single mark of size mw×mh on a W×H photo.
 * Margin is 3% of the shorter side. offX/offY are percentages of W/H added on top (custom nudge).
 */
export function placeMark(W, H, mw, mh, pos = "br", offX = 0, offY = 0) {
  const m = Math.round(Math.min(W, H) * 0.03);
  const col = pos[1] === "l" ? 0 : pos[1] === "c" ? 1 : 2;
  const row = pos[0] === "t" ? 0 : pos[0] === "m" ? 1 : 2;
  const x = col === 0 ? m : col === 1 ? (W - mw) / 2 : W - mw - m;
  const y = row === 0 ? m : row === 1 ? (H - mh) / 2 : H - mh - m;
  return { x: x + (W * offX) / 100, y: y + (H * offY) / 100 };
}

/**
 * Centres of tiled marks covering a W×H photo after rotating the grid by `angle` degrees about the photo's centre.
 * Points are in the rotated frame, relative to the centre. `spacing` is the gap as a percentage of the mark size.
 * Rows are staggered by half a step, like a brick wall.
 */
export function tileCentres(W, H, mw, mh, spacing = 60) {
  const sx = mw * (1 + spacing / 100), sy = mh * (1 + spacing / 100) + mh * 0.5;
  const r = Math.hypot(W, H) / 2 + Math.max(mw, mh); // covers every corner whatever the angle
  const out = [];
  const ny = Math.ceil(r / sy), nx = Math.ceil(r / sx) + 1;
  for (let j = -ny; j <= ny; j++) {
    const shift = (j & 1) * sx / 2;
    for (let i = -nx; i <= nx; i++) out.push([i * sx + shift, j * sy]);
  }
  return out;
}

/** Output type for an input file: same format where the browser can write it, HEIC and others become JPG. */
export function outputType(file, { avif = false, webp = true } = {}) {
  const t = (file.type || "").toLowerCase(), n = file.name.toLowerCase();
  if (t === "image/png" || n.endsWith(".png")) return "image/png";
  if ((t === "image/webp" || n.endsWith(".webp")) && webp) return "image/webp";
  if ((t === "image/avif" || n.endsWith(".avif")) && avif) return "image/avif";
  if (t === "image/gif" || t === "image/bmp" || /\.(gif|bmp)$/.test(n)) return "image/png";
  return "image/jpeg";
}

const mk = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

/** CSS font for a font id from the editor list. */
export function fontCss(fonts, id, px) {
  const f = fonts.find((x) => x.id === id) ?? fonts[0];
  return `${f.italic ? "italic " : ""}${f.weight} ${px}px ${f.css}`;
}

/**
 * The mark as a canvas of exactly the size it will be drawn (text is drawn at that size, so it stays crisp).
 * @param {{ kind: string, text: string, font: string, color: string, shadow: boolean }} o
 */
export function makeMark(o, logo, W, H, size, fonts) {
  if (o.kind === "logo") {
    if (!logo) return null;
    const { w, h } = markSize(W, H, logo.width / logo.height, size);
    const c = mk(w, h), x = c.getContext("2d");
    x.imageSmoothingQuality = "high";
    x.drawImage(logo, 0, 0, c.width, c.height);
    return c;
  }
  const text = (o.text || "").trim();
  if (!text) return null;
  // Measure at 100 px, then pick the font size that makes the text the requested width.
  const probe = mk(1, 1).getContext("2d");
  probe.font = fontCss(fonts, o.font, 100);
  const m = probe.measureText(text);
  const asc = m.actualBoundingBoxAscent || 74, desc = m.actualBoundingBoxDescent || 22;
  const aspect = m.width / (asc + desc);
  const { w } = markSize(W, H, aspect, size);
  const px = (100 * w) / m.width, pad = Math.ceil(px * 0.12);
  const c = mk(w + pad * 2, ((asc + desc) * px) / 100 + pad * 2), x = c.getContext("2d");
  x.font = fontCss(fonts, o.font, px);
  x.textBaseline = "alphabetic";
  x.fillStyle = o.color;
  if (o.shadow) { x.shadowColor = "rgba(0,0,0,.45)"; x.shadowBlur = Math.max(1, px * 0.06); x.shadowOffsetY = Math.max(1, px * 0.03); }
  x.fillText(text, pad, pad + (asc * px) / 100);
  return c;
}

/** Draw `src` with the watermark onto a new canvas the size of `src`. JPG output gets a white backing. */
export function renderWatermark(src, o, logo, fonts, { W = src.width, H = src.height, bg } = {}) {
  const c = mk(W, H), x = c.getContext("2d");
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, W, H); }
  x.imageSmoothingQuality = "high";
  x.drawImage(src, 0, 0, W, H);
  const mark = makeMark(o, logo, W, H, o.tiled ? Math.min(o.size, 60) : o.size, fonts);
  if (!mark) return c;
  x.globalAlpha = Math.max(0, Math.min(1, o.opacity / 100));
  const mw = mark.width, mh = mark.height, rad = (o.angle * Math.PI) / 180;
  if (o.tiled) {
    x.translate(W / 2, H / 2); x.rotate(rad);
    for (const [cx, cy] of tileCentres(W, H, mw, mh, o.spacing)) x.drawImage(mark, cx - mw / 2, cy - mh / 2);
  } else {
    const p = placeMark(W, H, mw, mh, o.pos, o.offX, o.offY);
    x.translate(p.x + mw / 2, p.y + mh / 2); x.rotate(rad);
    x.drawImage(mark, -mw / 2, -mh / 2);
  }
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1;
  return c;
}
