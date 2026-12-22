import { describe, it, expect } from "vitest";
import { LAYOUTS, cellRects, coverSource, dragPan, fitLimit, fullDetailSide, getLayout, knownLimit, layoutFor, outputSize } from "../../src/lib/image/photo-collage/layout.js";

describe("collage layouts", () => {
  it("every layout tiles the unit square exactly, with no overlaps", () => {
    for (const l of LAYOUTS) {
      const area = l.cells.reduce((s, [, , w, h]) => s + w * h, 0);
      expect(area, l.id).toBeCloseTo(1, 9);
      for (const [x, y, w, h] of l.cells) { expect(x + w).toBeLessThanOrEqual(1 + 1e-9); expect(y + h).toBeLessThanOrEqual(1 + 1e-9); }
    }
  });

  it("offers a layout for every count from 2 to 9", () => {
    for (let n = 2; n <= 9; n++) expect(layoutFor(n).cells.length, `n=${n}`).toBe(n);
  });

  it("cells have even gaps between them and the border all round", () => {
    const r = cellRects(getLayout("2x2"), 1000, 1000, 0.02, 0.05); // gap 20 px, border 50 px
    expect(r[0]).toEqual({ x: 50, y: 50, w: 440, h: 440 });
    expect(r[1].x - (r[0].x + r[0].w)).toBeCloseTo(20);
    expect(r[3].x + r[3].w).toBeCloseTo(950);
    expect(r[3].y + r[3].h).toBeCloseTo(950);
    const big = cellRects(getLayout("big-left"), 900, 600, 0, 0);
    expect(big[0]).toEqual({ x: 0, y: 0, w: 600, h: 600 });
    expect(big[2]).toEqual({ x: 600, y: 300, w: 300, h: 300 });
  });

  it("output sizes follow the shape and long side", () => {
    expect(outputSize(1, 2048)).toEqual({ w: 2048, h: 2048 });
    expect(outputSize(4 / 5, 4096)).toEqual({ w: 3277, h: 4096 });
    expect(outputSize(16 / 9, 4096)).toEqual({ w: 4096, h: 2304 });
    expect(outputSize(210 / 297, 2048)).toEqual({ w: 1448, h: 2048 });
  });
});

describe("cover, pan and zoom", () => {
  it("cover-fits a wide photo into a square cell, centred", () => {
    const s = coverSource(2000, 1000, 500, 500);
    expect(s).toMatchObject({ sx: 500, sy: 0, sw: 1000, sh: 1000, scale: 0.5 });
  });
  it("pan moves to the edges and zoom crops in", () => {
    expect(coverSource(2000, 1000, 500, 500, 1, { x: -1, y: 0 }).sx).toBe(0);
    expect(coverSource(2000, 1000, 500, 500, 1, { x: 1, y: 0 }).sx).toBe(1000);
    const z = coverSource(2000, 1000, 500, 500, 2);
    expect([z.sw, z.sh, z.sx, z.sy]).toEqual([500, 500, 750, 250]);
  });
  it("dragging right reveals the left side and stays in range", () => {
    const p = dragPan(2000, 1000, 500, 500, 1, { x: 0, y: 0 }, 100, 0);
    expect(p.x).toBeLessThan(0);
    expect(p.y).toBe(0); // no room to move vertically
    expect(dragPan(2000, 1000, 500, 500, 1, { x: 0, y: 0 }, 100000, 0).x).toBe(-1);
  });
  it("full detail keeps the sharpest photo at 1:1", () => {
    // Side by side on a 2:1 canvas: square cells half the width. A 3000 x 3000 photo needs a 6000 px wide canvas.
    expect(fullDetailSide(getLayout("2x1"), 2, [{ w: 3000, h: 3000 }, { w: 1000, h: 1000 }])).toBe(6000);
  });
});

describe("canvas limits", () => {
  it("knows Safari's 16.7 MP cap", () => {
    expect(knownLimit("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1").area).toBe(16777216);
    expect(knownLimit("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36").area).toBe(268435456);
  });
  it("scales down to fit the area, keeping the shape", () => {
    const r = fitLimit(8192, 8192, { area: 16777216, side: 16384 });
    expect(r.capped).toBe(true);
    expect(r.w * r.h).toBeLessThanOrEqual(16777216);
    expect(r.w).toBe(r.h);
    expect(fitLimit(4096, 2304, { area: 16777216, side: 16384 })).toEqual({ w: 4096, h: 2304, capped: false });
  });
});
