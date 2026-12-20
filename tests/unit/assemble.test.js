import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { PDFDocument, PDFName, StandardFonts, degrees } from "pdf-lib";
import { assemble, inspect } from "../../src/lib/pdf/engine/assemble.js";

/** A PDF whose page n says "P<n>" and has a distinctive width (100 + n), so order can be checked from sizes. */
async function numbered(count, { rotateFirst = 0 } = {}) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let n = 1; n <= count; n++) doc.addPage([100 + n, 200]).drawText(`P${n}`, { x: 10, y: 10, size: 12, font });
  if (rotateFirst) doc.getPage(0).setRotation(degrees(rotateFirst));
  return doc.save();
}
const widths = async (bytes) => (await PDFDocument.load(bytes)).getPages().map((p) => Math.round(p.getWidth()));
const rotations = async (bytes) => (await PDFDocument.load(bytes)).getPages().map((p) => p.getRotation().angle);

describe("inspect", () => {
  it("describes pages", async () => {
    const { info } = await inspect(await numbered(3, { rotateFirst: 90 }));
    expect(info.pages).toEqual([{ w: 101, h: 200, rot: 90 }, { w: 102, h: 200, rot: 0 }, { w: 103, h: 200, rot: 0 }]);
    expect(info.hasForm).toBe(false);
  });
  it("flags password-protected files", async () => {
    await expect(inspect(readFileSync(new URL("../fixtures/locked.pdf", import.meta.url)))).rejects.toMatchObject({ code: "encrypted" });
  });
  it("flags damaged files", async () => {
    await expect(inspect(new TextEncoder().encode("%PDF-1.7 nonsense"))).rejects.toMatchObject({ code: "damaged" });
  });
});

describe("assemble", () => {
  it("merges documents in the given order with chosen pages", async () => {
    const a = (await inspect(await numbered(3))).doc, b = (await inspect(await numbered(2))).doc;
    const out = await assemble(new Map([["a", a], ["b", b]]), [
      { src: "b", index: 1 }, { src: "a", index: 2 }, { src: "a", index: 0 }, { src: "b", index: 0 },
    ]);
    expect(await widths(out)).toEqual([102, 103, 101, 101]);
  });
  it("duplicates pages as independent copies", async () => {
    const a = (await inspect(await numbered(2))).doc;
    const out = await assemble(new Map([["a", a]]), [{ src: "a", index: 0 }, { src: "a", index: 0, rotate: 90 }, { src: "a", index: 1 }]);
    expect(await widths(out)).toEqual([101, 101, 102]);
    expect(await rotations(out)).toEqual([0, 90, 0]);
  });
  it("rotates losslessly on top of the existing rotation", async () => {
    const a = (await inspect(await numbered(2, { rotateFirst: 90 }))).doc;
    const out = await assemble(new Map([["a", a]]), [{ src: "a", index: 0, rotate: 270 }, { src: "a", index: 1, rotate: -90 }]);
    expect(await rotations(out)).toEqual([0, 270]);
    // Content stream is untouched: the text is still there as text.
    const text = new TextDecoder("latin1").decode(out);
    expect(text).not.toMatch(/\/Subtype\s*\/Image/);
  });
  it("keeps form fields fillable and drops bookmarks", async () => {
    const { doc, info } = await inspect(readFileSync(new URL("../fixtures/form.pdf", import.meta.url)));
    expect(info).toMatchObject({ hasForm: true, hasOutline: true });
    const out = await PDFDocument.load(await assemble(new Map([["f", doc]]), [{ src: "f", index: 1 }, { src: "f", index: 0 }]));
    const form = out.getForm();
    expect(form.getFields().map((f) => f.getName()).sort()).toEqual(["agree", "name"]);
    expect(form.getTextField("name").getText()).toBe("Ada Lovelace");
    expect(out.catalog.get(PDFName.of("Outlines"))).toBeUndefined();
  });
  it("inserts blank pages", async () => {
    const a = (await inspect(await numbered(1))).doc;
    const out = await assemble(new Map([["a", a]]), [{ blank: { w: 300, h: 400 } }, { src: "a", index: 0 }]);
    const pages = (await PDFDocument.load(out)).getPages();
    expect(pages.map((p) => [p.getWidth(), p.getHeight()])).toEqual([[300, 400], [101, 200]]);
  });
});
