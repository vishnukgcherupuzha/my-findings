import { describe, expect, it } from "vitest";
import { capSize, layout, outName, isHeic, PRESETS } from "../../src/lib/image/core.js";
import { isPicmendPath, picmendTitle } from "../../src/picmend.js";
import { getCategory, REDIRECTS } from "../../src/tools.js";

describe("layout", () => {
  it("fit keeps aspect inside the box", () => expect(layout(4000, 3000, 1000, 1000, "fit")).toEqual({ w: 1000, h: 750, dx: 0, dy: 0, dw: 1000, dh: 750 }));
  it("crop fills and centres", () => {
    const l = layout(4000, 3000, 1080, 1080, "crop");
    expect([l.w, l.h, l.dh]).toEqual([1080, 1080, 1080]);
    expect(l.dw).toBe(1440); expect(l.dx).toBe(-180);
  });
  it("pad keeps whole image with gaps", () => {
    const l = layout(4000, 3000, 1000, 1000, "pad");
    expect([l.w, l.h, l.dw, l.dh, l.dy]).toEqual([1000, 1000, 1000, 750, 125]);
  });
  it("stretch ignores ratio", () => expect(layout(10, 10, 30, 20, "stretch")).toMatchObject({ w: 30, h: 20, dw: 30, dh: 20 }));
});

describe("helpers", () => {
  it("capSize only shrinks", () => {
    expect(capSize(4000, 2000, 1000)).toEqual({ w: 1000, h: 500 });
    expect(capSize(800, 600, 1000)).toEqual({ w: 800, h: 600 });
  });
  it("outName swaps extension", () => {
    expect(outName("IMG_1.HEIC", "jpg")).toBe("IMG_1.jpg");
    expect(outName("a.b.png", "webp", "-x")).toBe("a.b-x.webp");
  });
  it("detects HEIC", () => {
    expect(isHeic({ name: "x.heic", type: "" })).toBe(true);
    expect(isHeic({ name: "x", type: "image/heif" })).toBe(true);
    expect(isHeic({ name: "x.jpg", type: "image/jpeg" })).toBe(false);
  });
  it("passport UK preset is 35x45mm at 600dpi", () => {
    const p = PRESETS.find((x) => x.id === "passport-uk");
    expect([p.w, p.h]).toEqual([Math.round(35 / 25.4 * 600), Math.round(45 / 25.4 * 600)]);
  });
});

describe("Picmend brand", () => {
  it("paths and titles", () => {
    expect(isPicmendPath("/tools/image")).toBe(true);
    expect(isPicmendPath("/tools/image/remove-background")).toBe(true);
    expect(isPicmendPath("/tools/images")).toBe(false);
    expect(picmendTitle("X")).toBe("X · Picmend");
  });
  it("image category is live with the editor first, the core tools and heic short URL", () => {
    const slugs = getCategory("image").tools.map((t) => t.slug);
    expect(slugs[0]).toBe("image-editor");
    expect(slugs).toEqual(expect.arrayContaining(["remove-background", "compress-image", "resize-image", "convert-image", "blur-face", "image-to-text"]));
    // /tools/image/heic-to-jpg is now a landing page (src/picmendVariants.js); the short URL points at it.
    expect(REDIRECTS).toContainEqual({ from: "/heic-to-jpg", to: "/tools/image/heic-to-jpg" });
    expect(REDIRECTS.some((r) => r.from === "/tools/image/heic-to-jpg")).toBe(false);
  });
});
