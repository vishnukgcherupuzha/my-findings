import { describe, it, expect } from "vitest";
import { markSize, outputType, placeMark, tileCentres } from "../../src/lib/image/watermark-image/watermark.js";

const file = (name, type) => ({ name, type });

describe("watermark maths", () => {
  it("sizes the mark relative to the photo width and keeps it inside tall marks", () => {
    expect(markSize(1000, 800, 4, 30)).toEqual({ w: 300, h: 75 });
    const tall = markSize(1000, 200, 0.5, 50); // 500 x 1000 would not fit a 200 px photo
    expect(tall.h).toBeCloseTo(180);
    expect(tall.w).toBeCloseTo(90);
  });

  it("places the mark on the 9-point grid with a 3% margin and a nudge", () => {
    expect(placeMark(1000, 500, 100, 50, "tl")).toEqual({ x: 15, y: 15 });
    expect(placeMark(1000, 500, 100, 50, "mc")).toEqual({ x: 450, y: 225 });
    expect(placeMark(1000, 500, 100, 50, "br")).toEqual({ x: 885, y: 435 });
    expect(placeMark(1000, 500, 100, 50, "br", -10, 5)).toEqual({ x: 785, y: 460 });
  });

  it("tiles enough marks to cover every corner at any angle", () => {
    const W = 800, H = 600, mw = 100, mh = 40;
    const pts = tileCentres(W, H, mw, mh, 50);
    const r = Math.hypot(W, H) / 2;
    for (const [cx, cy] of [[r, 0], [-r, 0], [0, r], [0, -r], [r * 0.7, r * 0.7]]) {
      const near = pts.some(([x, y]) => Math.abs(x - cx) <= mw * 1.5 && Math.abs(y - cy) <= mh * 2.5);
      expect(near).toBe(true);
    }
  });

  it("keeps the input format, HEIC and odd formats become JPG or PNG", () => {
    expect(outputType(file("a.jpg", "image/jpeg"))).toBe("image/jpeg");
    expect(outputType(file("a.png", "image/png"))).toBe("image/png");
    expect(outputType(file("a.webp", "image/webp"))).toBe("image/webp");
    expect(outputType(file("a.webp", "image/webp"), { webp: false })).toBe("image/jpeg");
    expect(outputType(file("a.heic", ""))).toBe("image/jpeg");
    expect(outputType(file("a.gif", "image/gif"))).toBe("image/png");
    expect(outputType(file("a.avif", "image/avif"), { avif: true })).toBe("image/avif");
  });
});
