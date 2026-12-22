// Passport maker checks: plain-English warnings from the cropped photo's pixels and the head guides. Pure functions
// on { data, width, height } (an ImageData or the same shape), so they run in tests without a browser.
// These are estimates on the device. They never say a photo will pass; the wording is "checked against published
// size rules" and the official page decides.
import { heightMm } from "./geometry.js";

// Starting thresholds, set from synthetic test images only (no photos of real people were used). Review them
// against real photos before relying on them.
export const TILT_MAX_DEG = 3;
export const BLUR_MIN_VAR = 30; // variance of the Laplacian on the face, 0-255 luma. Sharp faces score well over 100.
export const SHADOW_MAX = 0.2; // left vs right half of the face, difference as a share of the brighter half
export const BG_MAX_DE = 16; // colour distance (CIE76, with 25 L of lighting slack) from the nearest allowed colour
export const BG_MAX_SD = 20; // luma spread across the border strips (0-255); more means shadows or objects
export const LIGHT_MIN_L = 70; // "light-coloured" (UK online): at least this L*

const luma = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
const clampRect = (img, r) => {
  const x0 = Math.max(0, Math.floor(r.x)), y0 = Math.max(0, Math.floor(r.y));
  const x1 = Math.min(img.width, Math.ceil(r.x + r.w)), y1 = Math.min(img.height, Math.ceil(r.y + r.h));
  return { x0, y0, x1, y1 };
};

/** Variance of the 4-neighbour Laplacian of luma inside rect: low means soft or out of focus. */
export function laplacianVariance(img, rect = { x: 0, y: 0, w: img.width, h: img.height }) {
  const { x0, y0, x1, y1 } = clampRect(img, rect), d = img.data, W = img.width;
  let n = 0, s = 0, s2 = 0;
  for (let y = Math.max(1, y0); y < Math.min(img.height - 1, y1); y++) {
    for (let x = Math.max(1, x0); x < Math.min(W - 1, x1); x++) {
      const i = (y * W + x) * 4;
      const v = luma(d, i - 4) + luma(d, i + 4) + luma(d, i - W * 4) + luma(d, i + W * 4) - 4 * luma(d, i);
      n++; s += v; s2 += v * v;
    }
  }
  if (!n) return 0;
  const m = s / n;
  return s2 / n - m * m;
}

/** Mean luma of the left and right halves of rect. */
export function halvesLuma(img, rect) {
  const { x0, y0, x1, y1 } = clampRect(img, rect), d = img.data, mid = (x0 + x1) / 2;
  let l = 0, ln = 0, r = 0, rn = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const v = luma(d, (y * img.width + x) * 4);
    if (x < mid) { l += v; ln++; } else { r += v; rn++; }
  }
  return { left: ln ? l / ln : 0, right: rn ? r / rn : 0 };
}

/** Mean colour and luma spread over several rects (the background strips around the head). */
export function regionStats(img, rects) {
  const d = img.data;
  let n = 0, R = 0, G = 0, B = 0, s = 0, s2 = 0;
  for (const rect of rects) {
    const { x0, y0, x1, y1 } = clampRect(img, rect);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = (y * img.width + x) * 4, v = luma(d, i);
      R += d[i]; G += d[i + 1]; B += d[i + 2]; s += v; s2 += v * v; n++;
    }
  }
  if (!n) return null;
  const m = s / n;
  return { rgb: [R / n, G / n, B / n], sd: Math.sqrt(Math.max(0, s2 / n - m * m)) };
}

export const hexRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** sRGB (0-255) -> CIE L*a*b* (D65). */
export function rgbToLab([r, g, b]) {
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047, Y = R * 0.2126 + G * 0.7152 + B * 0.0722, Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}

/** Distance from a background colour to the nearest allowed colour. Lighting makes walls darker in photos, so
 * up to 25 L* of difference is free; hue and saturation count in full. */
export function bgDistance(rgb, allowed) {
  const [L, a, b] = rgbToLab(rgb);
  return Math.min(...allowed.map((c) => {
    const [L2, a2, b2] = rgbToLab(hexRgb(c.hex));
    const dL = Math.max(0, Math.abs(L - L2) - 25);
    return Math.hypot(dL, a - a2, b - b2);
  }));
}

/** The background sentence the brief asks for. */
export const bgRetake = (colour) => `The background is not plain ${colour}. Please retake the photo against a plain ${colour} wall.`;

const fmt = (n) => (Math.round(n * 10) / 10).toFixed(1);

/**
 * All checks for the current crop. Returns [{ id, level: "ok" | "warn" | "info", text }].
 * @param {{ img: { data: Uint8ClampedArray, width: number, height: number }, preset: import("./presets.js").Preset,
 *   share: number | null, crownY: number | null, face: { x: number, y: number, w: number, h: number },
 *   tilt: number | null, found: boolean, k: number, covers: boolean, src: { w: number, h: number }, official: boolean }} s
 *   share: head height / photo height. crownY: crown guide in output px. face: face region in output px.
 *   k: source pixels per output pixel. official: false in the non-official mode (background is the user's choice).
 */
export function runChecks(s) {
  const { img, preset: p } = s, out = [];
  const add = (id, level, text) => out.push({ id, level, text });

  // Head size
  if (p.head && s.share != null) {
    const mm = s.share * heightMm(p), rule = `The rule is ${p.head.minMm} to ${p.head.maxMm} mm from chin to crown.`;
    if (mm < p.head.minMm) add("head", "warn", `Your head is too small (${fmt(mm)} mm). ${rule} Zoom in, or move the guides to your real crown and chin.`);
    else if (mm > p.head.maxMm) add("head", "warn", `Your head is too big (${fmt(mm)} mm). ${rule} Zoom out, or move the guides to your real crown and chin.`);
    else add("head", "ok", `Head height ${fmt(mm)} mm. ${rule}`);
  } else if (p.facePct && s.share != null) {
    const pct = s.share * 100, rule = `The rule is ${p.facePct.min} to ${p.facePct.max}% of the photo.`;
    if (pct < p.facePct.min) add("head", "warn", `Your head is too small (${Math.round(pct)}%). ${rule} Zoom in.`);
    else if (pct > p.facePct.max) add("head", "warn", `Your head is too big (${Math.round(pct)}%). ${rule} Zoom out.`);
    else add("head", "ok", `Head takes ${Math.round(pct)}% of the photo height. ${rule}`);
  } else if (!p.crop) add("head", "info", "No head size to check: GOV.UK crops online photos itself, so this keeps your whole photo.");
  else add("head", "info", "No head size is published for this photo. Keep your full face, both ears and your chin to forehead in view.");

  // Edges
  if (!s.covers) add("edges", "warn", "The frame goes past the edge of your photo, so some corners would be blank. Zoom in or move the photo.");

  // Tilt
  if (s.tilt == null) add("tilt", "info", s.found ? "Tilt not checked: we couldn't find your eyes." : "Tilt not checked because no face was found. Use the rotate slider to level your eyes.");
  else if (Math.abs(s.tilt) > TILT_MAX_DEG) add("tilt", "warn", `Your head is tilted by about ${Math.round(Math.abs(s.tilt))}°. Use Straighten or the rotate slider so your eyes are level.`);
  else add("tilt", "ok", "Your eyes are level.");

  // Sharpness and shadows on the face
  const lap = laplacianVariance(img, s.face);
  if (lap < BLUR_MIN_VAR) add("blur", "warn", "Your face looks blurry. Retake the photo in good light and hold the camera still.");
  else add("blur", "ok", "Your face looks sharp.");
  const { left, right } = halvesLuma(img, s.face), hi = Math.max(left, right, 1);
  if (Math.abs(left - right) / hi > SHADOW_MAX) add("shadow", "warn", `One side of your face is much darker than the other. Face a window or lamp so the light is even.`);
  else add("shadow", "ok", "The light on your face looks even.");

  // Resolution
  if (p.kind === "print" || (p.widthPx && p.heightPx)) {
    if (s.k < 1) add("res", "warn", p.kind === "print"
      ? `Your photo has too few pixels for this size (about ${Math.round(300 * s.k)} dpi instead of 300). Use a bigger photo, or stand closer to the camera.`
      : `Your photo has too few pixels for ${img.width} × ${img.height}, so it would be stretched. Use a bigger photo, or stand closer to the camera.`);
    else add("res", "ok", "Enough pixels for this size.");
  } else if (p.minPx) {
    if (s.src.w < p.minPx.w || s.src.h < p.minPx.h) add("res", "warn", `Your photo is ${s.src.w} × ${s.src.h} pixels. It must be at least ${p.minPx.w} × ${p.minPx.h}.`);
    else add("res", "ok", `${s.src.w} × ${s.src.h} pixels, at least ${p.minPx.w} × ${p.minPx.h}.`);
  }

  // Background: strips above the head and beside it (top half only, below that are the shoulders).
  if (s.official) {
    const W = img.width, H = img.height, top = Math.max(2, Math.min(H * 0.05, (s.crownY ?? H * 0.1) * 0.4)); // well above the crown guide: big hair often sits above the estimate
    const sw = Math.max(2, W * 0.07);
    const st = regionStats(img, [{ x: 0, y: 0, w: W, h: top }, { x: 0, y: top, w: sw, h: H * 0.5 - top }, { x: W - sw, y: top, w: sw, h: H * 0.5 - top }]);
    if (st) {
      const light = p.background.length === 1 && p.background[0].name === "light-coloured";
      const wrong = light ? rgbToLab(st.rgb)[0] < LIGHT_MIN_L : bgDistance(st.rgb, p.background) > BG_MAX_DE;
      const colour = p.background.map((c) => c.name).join(" or ");
      if (wrong) add("bg", "warn", bgRetake(colour));
      else if (st.sd > BG_MAX_SD) add("bg", "warn", `The background looks uneven, with shadows or things behind you. Please retake the photo against a plain ${colour} wall.`);
      else add("bg", "ok", `The background looks plain ${colour}.`);
    }
  }
  return out;
}
