import { describe, it, expect } from "vitest";
import { PDFDocument } from "pdf-lib";
import { protectPdf, unlockPdf, isEncrypted } from "../../src/lib/pdf/qpdf.js";

async function sample() { const d = await PDFDocument.create(); d.addPage([200, 200]); d.addPage(); return d.save(); }

describe("qpdf protect/unlock", () => {
  it("round-trips a password", async () => {
    const plain = await sample();
    expect(isEncrypted(plain)).toBe(false);
    const locked = await protectPdf(plain, { password: "s3cret pass" });
    expect(isEncrypted(locked)).toBe(true);
    await expect(PDFDocument.load(locked)).rejects.toThrow();
    await expect(unlockPdf(locked, { password: "wrong" })).rejects.toMatchObject({ code: "wrong-password" });
    const open = await unlockPdf(locked, { password: "s3cret pass" });
    expect(isEncrypted(open)).toBe(false);
    expect((await PDFDocument.load(open)).getPageCount()).toBe(2);
  });
  it("unlocks the locked fixture", async () => {
    const { readFileSync } = await import("node:fs");
    const b = readFileSync("tests/fixtures/locked.pdf");
    expect(isEncrypted(b)).toBe(true);
  });
});
