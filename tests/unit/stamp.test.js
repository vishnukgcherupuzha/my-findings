import { describe, it, expect } from "vitest";
import { PDFDocument, degrees } from "pdf-lib";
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
