// Picmend editor: pixel adjustments. Pure functions over RGBA byte arrays, so they run on the main thread,
// in a worker, or in Node tests. All sliders are -100..100 with 0 = no change.

export const ADJUST_KEYS = ["exposure", "contrast", "highlights", "shadows", "saturation", "warmth", "tint", "vignette"];
export const NEUTRAL = Object.freeze(Object.fromEntries(ADJUST_KEYS.map((k) => [k, 0])));

export const LABELS = {
  exposure: "Exposure", contrast: "Contrast", highlights: "Highlights", shadows: "Shadows",
  saturation: "Saturation", warmth: "Warmth", tint: "Tint", vignette: "Vignette",
};

/** Filter presets: plain adjustment sets, plus optional mono. Strength scales them 0..1. */
export const PRESETS = [
  { id: "none", name: "Original", a: {} },
  { id: "golden", name: "Golden", a: { warmth: 35, saturation: 15, contrast: 8, shadows: 10 } },
  { id: "vivid", name: "Vivid", a: { saturation: 45, contrast: 18, highlights: -10 } },
  { id: "fade", name: "Fade", a: { contrast: -30, shadows: 30, saturation: -15, exposure: 6 } },
  { id: "cool", name: "Cool", a: { warmth: -35, tint: -5, contrast: 6 } },
  { id: "mono", name: "Mono", a: { contrast: 15 }, mono: true },
  { id: "noir", name: "Noir", a: { contrast: 45, shadows: -20, vignette: 40 }, mono: true },
  { id: "film", name: "Film", a: { contrast: -12, warmth: 15, tint: 8, saturation: -10, vignette: 25 } },
  { id: "pop", name: "Pop", a: { exposure: 8, saturation: 30, contrast: 25, shadows: 15 } },
];

export const isNeutral = (a) => ADJUST_KEYS.every((k) => !a?.[k]);

/** Combine user sliders with a preset at a given strength (0..1). */
export function combine(adjust, presetId, strength = 1) {
  const p = PRESETS.find((x) => x.id === presetId) ?? PRESETS[0];
  const out = {};
  for (const k of ADJUST_KEYS) out[k] = Math.max(-100, Math.min(100, (adjust?.[k] ?? 0) + (p.a[k] ?? 0) * strength));
  return { a: out, mono: p.mono ? strength : 0 };
}

const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

/** Precompute a 256-entry tone curve for exposure, contrast, highlights and shadows. */
export function toneLut(a) {
  const lut = new Float32Array(256);
  const ex = Math.pow(2, (a.exposure ?? 0) / 50); // ±2 stops
  const c = (a.contrast ?? 0) / 100;
  const cf = c >= 0 ? 1 + c * 1.5 : 1 + c * 0.8;
  const hi = (a.highlights ?? 0) / 100, sh = (a.shadows ?? 0) / 100;
  for (let i = 0; i < 256; i++) {
    let v = (i / 255) * ex;
    v = (v - 0.5) * cf + 0.5;
    // Smooth masks so highlights only move brights and shadows only move darks.
    const t = Math.min(1, Math.max(0, v));
    const hm = t * t, sm = (1 - t) * (1 - t);
    v += hi * 0.35 * hm * (hi < 0 ? t : 1 - t + 0.25);
    v += sh * 0.35 * sm * (sh > 0 ? 1 - t : t + 0.25);
    lut[i] = clamp255(v * 255);
  }
  return lut;
}

/**
 * Apply adjustments in place.
 * @param {Uint8ClampedArray} d RGBA pixels
 * @param {number} w width
 * @param {number} h height
 * @param {Record<string, number>} a slider values
 * @param {number} [mono] 0..1 desaturate to black and white
 */
export function applyAdjust(d, w, h, a, mono = 0) {
  if (isNeutral(a) && !mono) return d;
  const lut = toneLut(a);
  const sat = 1 + (a.saturation ?? 0) / 100;
  const warm = (a.warmth ?? 0) / 100 * 28, tint = (a.tint ?? 0) / 100 * 22;
  const vig = (a.vignette ?? 0) / 100;
  const cx = w / 2, cy = h / 2, maxR = Math.hypot(cx, cy) || 1;
  for (let y = 0, i = 0; y < h; y++) {
    const dy = (y - cy) / maxR;
    for (let x = 0; x < w; x++, i += 4) {
      let r = lut[d[i]] + warm, g = lut[d[i + 1]] - tint * 0.6, b = lut[d[i + 2]] - warm;
      r += tint * 0.4; b += tint * 0.4;
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const s = sat * (1 - mono);
      r = l + (r - l) * s; g = l + (g - l) * s; b = l + (b - l) * s;
      if (vig) {
        const dx = (x - cx) / maxR, rr = dx * dx + dy * dy;
        const f = 1 - vig * Math.min(1, Math.max(0, (rr - 0.18) * 1.6));
        r *= f; g *= f; b *= f;
      }
      d[i] = clamp255(r); d[i + 1] = clamp255(g); d[i + 2] = clamp255(b);
    }
  }
  return d;
}

/** One-tap Auto enhance: stretch levels to the 0.5%..99.5% range and neutralise a colour cast, as slider values. */
export function autoEnhance(d) {
  const hist = new Uint32Array(256);
  let rs = 0, gs = 0, bs = 0, n = 0;
  for (let i = 0; i < d.length; i += 16) { // every 4th pixel is plenty
    const l = (d[i] * 54 + d[i + 1] * 183 + d[i + 2] * 19) >> 8;
    hist[l]++; rs += d[i]; gs += d[i + 1]; bs += d[i + 2]; n++;
  }
  if (!n) return { ...NEUTRAL };
  const pick = (p) => { let acc = 0; for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= n * p) return i; } return 255; };
  const lo = pick(0.005), hi = pick(0.995), mid = pick(0.5);
  const range = Math.max(1, hi - lo);
  const r = rs / n, b = bs / n;
  const round = (v) => Math.round(Math.max(-100, Math.min(100, v)));
  return {
    ...NEUTRAL,
    exposure: round((128 - mid) / 4),
    contrast: round((255 / range - 1) * 35),
    shadows: round(lo > 20 ? 0 : 12),
    highlights: round(hi < 235 ? 0 : -12),
    saturation: 10,
    warmth: round((b - r) / 2.5),
  };
}
