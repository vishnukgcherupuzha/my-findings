// Blur faces: the filter-free effects (pure, on RGBA buffers) and box geometry.
import { describe, it, expect } from "vitest";
import { applyEffectData, parseColour, pixelBox, pixelBlock, blurCells } from "../../src/lib/image/blur-face/effects.js";
import { clampBox, moveBox, resizeBox, dragHandle, centreBox, faceBoxes, nextNumber, outputType, fitArea, PLATE_RATIO } from "../../src/lib/image/blur-face/boxes.js";

/** Random RGBA noise, with a fully transparent band on the left `clear` columns. */
function noise(W, H, { seed = 7, clear = 0 } = {}) {
  let s = seed;
  const rnd = () => ((s = (s * 1103515245 + 12345) >>> 0) >>> 16) & 255;
  const d = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) d.set([rnd(), rnd(), rnd(), i % W < clear ? 0 : 255], i * 4);
  return d;
}
const flat = (W, H, rgba) => { const d = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < W * H; i++) d.set(rgba, i * 4); return d; };

/** Share of pixels inside `r` that are identical to the original, plus count of non-opaque ones. */
function compare(a, b, W, r) {
  let n = 0, same = 0, open = 0;
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
    const i = (y * W + x) * 4; n++;
    if (a[i] === b[i] && a[i + 1] === b[i + 1] && a[i + 2] === b[i + 2] && a[i + 3] === b[i + 3]) same++;
    if (b[i + 3] !== 255) open++;
  }
  return { n, same: same / n, open };
}
const outsideUnchanged = (a, b, W, H, r) => {
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) continue;
    const i = (y * W + x) * 4;
    for (let k = 0; k < 4; k++) if (a[i + k] !== b[i + k]) return false;
  }
  return true;
};

describe("applyEffectData: blur", () => {
  const W = 300, H = 200;
  for (const [name, box] of [["middle", { x: 100, y: 60, w: 120, h: 90 }], ["left edge, on transparency", { x: 0, y: 20, w: 80, h: 140 }], ["bottom-right corner", { x: 240, y: 150, w: 60, h: 50 }], ["tiny", { x: 10, y: 10, w: 9, h: 9 }]]) {
    for (const strength of [0, 60, 100]) it(`leaves under 1% of original pixels (${name}, strength ${strength})`, () => {
      const orig = noise(W, H, { clear: 40 }), out = orig.slice();
      applyEffectData(out, W, H, box, { kind: "blur", strength });
      const r = compare(orig, out, W, box);
      expect(r.same).toBeLessThan(0.01);
      expect(r.open).toBe(0);
      expect(outsideUnchanged(orig, out, W, H, box)).toBe(true);
    });
  }
  it("changes even a flat area, including pure white and black", () => {
    for (const c of [[255, 255, 255, 255], [0, 0, 0, 255], [10, 250, 128, 255]]) {
      const orig = flat(64, 64, c), out = orig.slice(), box = { x: 4, y: 4, w: 50, h: 40 };
      applyEffectData(out, 64, 64, box, { kind: "blur" });
      expect(compare(orig, out, 64, box).same).toBeLessThan(0.01);
    }
  });
  it("is deterministic and really smooths: neighbouring pixels end up close", () => {
    const a = noise(200, 200), b = a.slice(), box = { x: 20, y: 20, w: 160, h: 160 };
    applyEffectData(a, 200, 200, box, { kind: "blur" }); applyEffectData(b, 200, 200, box, { kind: "blur" });
    expect(a).toEqual(b);
    let diff = 0, n = 0;
    for (let y = 20; y < 180; y++) for (let x = 20; x < 179; x++) { const i = (y * 200 + x) * 4; diff += Math.abs(a[i] - a[i + 4]); n++; }
    expect(diff / n).toBeLessThan(12); // raw noise averages ~85
  });
  it("large boxes (blur on the small grid) still leave no original pixels and come out smooth", () => {
    const W = 900, H = 700, orig = noise(W, H, { clear: 100 }), out = orig.slice(), box = { x: 20, y: 10, w: 860, h: 680 };
    applyEffectData(out, W, H, box, { kind: "blur", strength: 0 });
    const r = compare(orig, out, W, box);
    expect(r.same).toBeLessThan(0.01);
    expect(r.open).toBe(0);
    expect(outsideUnchanged(orig, out, W, H, box)).toBe(true);
    let diff = 0, n = 0;
    for (let y = 10; y < 690; y++) for (let x = 20; x < 879; x++) { const i = (y * W + x) * 4; diff += Math.abs(out[i] - out[i + 4]); n++; }
    expect(diff / n).toBeLessThan(12);
  });
  it("fills a fully transparent box with an opaque colour", () => {
    const d = flat(40, 40, [0, 0, 0, 0]);
    applyEffectData(d, 40, 40, { x: 0, y: 0, w: 40, h: 40 }, { kind: "blur" });
    for (let i = 3; i < d.length; i += 4) expect(d[i]).toBe(255);
    expect(Math.abs(d[0] - 128)).toBeLessThan(8); // mid grey, plus noise
  });
});

describe("applyEffectData: pixelate and solid", () => {
  it("pixelate uses blocks of at least max(8, side/12), opaque, and hides the noise", () => {
    const W = 240, H = 120, orig = noise(W, H, { clear: 30 }), out = orig.slice(), box = { x: 0, y: 0, w: 240, h: 120 };
    applyEffectData(out, W, H, box, { kind: "pixelate", strength: 0 });
    const s = pixelBlock(240, 120, 0);
    expect(s).toBeGreaterThanOrEqual(Math.max(8, 240 / 12));
    const r = compare(orig, out, W, box);
    expect(r.same).toBeLessThan(0.01);
    expect(r.open).toBe(0);
    // Every pixel in the first block matches its top-left pixel.
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) expect(out[(y * W + x) * 4]).toBe(out[0]);
  });
  it("pixelBlock is at least 8 px for small boxes and grows with strength", () => {
    expect(pixelBlock(20, 20, 100)).toBe(8);
    expect(pixelBlock(600, 100, 100)).toBeGreaterThan(pixelBlock(600, 100, 0));
  });
  it("solid sets every pixel to the cover colour, fully opaque", () => {
    const W = 50, H = 50, d = noise(W, H, { clear: 20 }), box = { x: 5.4, y: 5.6, w: 30.2, h: 20 };
    applyEffectData(d, W, H, box, { kind: "solid", colour: "#1a2b3c" });
    const r = pixelBox(box, W, H);
    expect(r).toEqual({ x: 5, y: 5, w: 31, h: 21 });
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) expect([...d.subarray((y * W + x) * 4, (y * W + x) * 4 + 4)]).toEqual([0x1a, 0x2b, 0x3c, 255]);
  });
  it("ignores boxes outside the image and clips ones that overhang it", () => {
    const d = noise(20, 20), o = d.slice();
    applyEffectData(d, 20, 20, { x: 30, y: 30, w: 10, h: 10 }, { kind: "solid" });
    expect(d).toEqual(o);
    expect(pixelBox({ x: -5, y: 15, w: 10, h: 10 }, 20, 20)).toEqual({ x: 0, y: 15, w: 5, h: 5 });
  });
  it("parses colours and maps strength", () => {
    expect(parseColour("#fff")).toEqual([255, 255, 255]);
    expect(parseColour("#102030")).toEqual([16, 32, 48]);
    expect(parseColour("nonsense")).toEqual([0, 0, 0]);
    expect(blurCells(0)).toBeGreaterThan(blurCells(100));
    expect(blurCells(100)).toBeGreaterThanOrEqual(2);
  });
});

describe("box geometry", () => {
  const size = { w: 1000, h: 600 };
  it("clampBox keeps boxes inside, flips negative drags and enforces a minimum size", () => {
    expect(clampBox({ x: 990, y: -20, w: 50, h: 50 }, size)).toEqual({ x: 950, y: 0, w: 50, h: 50 });
    expect(clampBox({ x: 100, y: 100, w: -40, h: -30 }, size)).toEqual({ x: 60, y: 70, w: 40, h: 30 });
    expect(clampBox({ x: 5, y: 5, w: 1, h: 1 }, size)).toMatchObject({ w: 8, h: 8 });
    expect(clampBox({ x: 0, y: 0, w: 5000, h: 5000 }, size)).toEqual({ x: 0, y: 0, w: 1000, h: 600 });
  });
  it("moveBox moves without changing size and stops at the edges", () => {
    const b = { x: 10, y: 10, w: 100, h: 50 };
    expect(moveBox(b, 25, 5, size)).toEqual({ x: 35, y: 15, w: 100, h: 50 });
    expect(moveBox(b, -100, -100, size)).toEqual({ x: 0, y: 0, w: 100, h: 50 });
    expect(moveBox(b, 5000, 5000, size)).toEqual({ x: 900, y: 550, w: 100, h: 50 });
  });
  it("resizeBox grows from the bottom-right, stays inside and never goes below the minimum", () => {
    const b = { x: 900, y: 10, w: 50, h: 50 };
    expect(resizeBox(b, 20, 10, size)).toEqual({ x: 900, y: 10, w: 70, h: 60 });
    expect(resizeBox(b, 500, 0, size).w).toBe(100);
    expect(resizeBox(b, -500, -500, size)).toMatchObject({ w: 8, h: 8 });
  });
  it("dragHandle resizes from any corner and flips when dragged past the opposite edge", () => {
    const b = { x: 100, y: 100, w: 100, h: 100 };
    expect(dragHandle(b, "se", 20, 30, size)).toEqual({ x: 100, y: 100, w: 120, h: 130 });
    expect(dragHandle(b, "nw", -10, -10, size)).toEqual({ x: 90, y: 90, w: 110, h: 110 });
    expect(dragHandle(b, "ne", -150, 0, size)).toEqual({ x: 50, y: 100, w: 50, h: 100 });
  });
  it("centreBox gives a plate-shaped box for plates and a portrait box for faces, centred", () => {
    const p = centreBox(size, "plate"), f = centreBox(size, "manual");
    expect(p.w / p.h).toBeCloseTo(PLATE_RATIO, 0);
    expect(f.h).toBeGreaterThan(f.w);
    for (const b of [p, f]) { expect(Math.abs(b.x + b.w / 2 - 500)).toBeLessThanOrEqual(1); expect(Math.abs(b.y + b.h / 2 - 300)).toBeLessThanOrEqual(1); }
  });
  it("faceBoxes pads detections (more on top), numbers them and keeps them inside", () => {
    const out = faceBoxes([{ x: 100, y: 100, w: 100, h: 100, score: 0.9 }, { x: 0, y: 0, w: 50, h: 50 }], size, { start: 3, prefix: "p1-" });
    expect(out[0]).toMatchObject({ id: "p1-f0", kind: "face", n: 3, on: true, x: 82, y: 65, w: 136, h: 153 });
    expect(out[1]).toMatchObject({ n: 4, x: 0, y: 0 });
    expect(nextNumber(out)).toBe(5);
    expect(nextNumber([])).toBe(1);
  });
  it("outputType keeps JPG, PNG and WebP; other photos become JPG and graphics PNG", () => {
    expect(outputType("image/jpeg")).toBe("image/jpeg");
    expect(outputType("", "a.PNG")).toBe("image/png");
    expect(outputType("image/webp")).toBe("image/webp");
    expect(outputType("image/heic", "x.heic")).toBe("image/jpeg");
    expect(outputType("image/gif")).toBe("image/png");
  });
  it("fitArea scales huge photos down to the pixel budget", () => {
    expect(fitArea(100, 100, 1e6)).toEqual({ w: 100, h: 100, k: 1 });
    const f = fitArea(8000, 6000, 12e6);
    expect(f.w * f.h).toBeLessThanOrEqual(12e6);
  });
});
