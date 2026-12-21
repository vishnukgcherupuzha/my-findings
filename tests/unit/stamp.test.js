import { describe, it, expect } from "vitest";
import { PDFDocument, PDFName, degrees } from "pdf-lib";
import { stampPdf, numberLabel } from "../../src/lib/pdf/stamp.js";

async function sample(n = 3, rotate = 0) {
  const d = await PDFDocument.create();
  for (let i = 0; i < n; i++) { const p = d.addPage([595, 842]); if (rotate) p.setRotation(degrees(rotate)); }
  return d.save();
}

describe("stampPdf", () => {
  it("labels", () => {
    expect(numberLabel("n", 2, 9)).toBe("2");
    expect(numberLabel("page-n", 2, 9)).toBe("Page 2");
    expect(numberLabel("n-of-total", 2, 9)).toBe("2 of 9");
  });
  it("adds page numbers and keeps page count", async () => {
    const out = await stampPdf(await sample(3), { kind: "numbers", position: "bottom-center", format: "n-of-total" });
    const d = await PDFDocument.load(out);
    expect(d.getPageCount()).toBe(3);
    expect(out.length).toBeGreaterThan((await sample(3)).length);
  });
  it("skips cover and handles rotated pages", async () => {
    const out = await stampPdf(await sample(2, 90), { kind: "numbers", position: "top-right", format: "n", skipFirst: true });
    expect((await PDFDocument.load(out)).getPageCount()).toBe(2);
  });
  it("adds a watermark", async () => {
    const out = await stampPdf(await sample(2), { kind: "watermark", text: "CONFIDENTIAL", opacity: 0.3 });
    expect((await PDFDocument.load(out)).getPageCount()).toBe(2);
  });
});

describe("image watermark", () => {
  // 1x1 red PNG
  const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));
  it("lays out inside the page", async () => {
    const { imageLayout } = await import("../../src/lib/pdf/stamp.js");
    const L = imageLayout({ kind: "image", image: { bytes: png, type: "png", w: 200, h: 100 }, scale: 0.5, position: "bottom-right" }, 600, 800);
    expect(L.w).toBe(300); expect(L.h).toBe(150);
    expect(L.u + L.w).toBeLessThanOrEqual(600); expect(L.v).toBeGreaterThan(0);
    const tall = imageLayout({ kind: "image", image: { bytes: png, type: "png", w: 10, h: 1000 }, scale: 1 }, 600, 800);
    expect(tall.h).toBeLessThanOrEqual(720);
  });
  it("stamps a PNG on every page, embedded once", async () => {
    const out = await stampPdf(await sample(3), { kind: "image", image: { bytes: png, type: "png", w: 1, h: 1 }, opacity: 0.4 });
    const d = await PDFDocument.load(out);
    expect(d.getPageCount()).toBe(3);
    const imgs = [...d.context.enumerateIndirectObjects()].filter(([, o]) => o?.dict?.get?.(PDFName.of("Subtype"))?.toString() === "/Image");
    expect(imgs.length).toBe(1);
  });
});
