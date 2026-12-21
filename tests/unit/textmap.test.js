// textmap: text with positions from a real (tiny) PDF made with pdf-lib. Fake data only.
import { describe, it, expect } from "vitest";
import { PDFDocument, StandardFonts, degrees } from "pdf-lib";
import { loadPdfText, rectsFor, mapItems, isTextless } from "../../src/lib/pdf/textmap.js";

// Node can't use the browser worker URL, so open with PDF.js's legacy build (it runs its worker in-process).
const open = async (data, password) => {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = pdfjs.getDocument({ data: new Uint8Array(data).slice(), password, isEvalSupported: false, verbosity: 0 });
  const pdf = await task.promise;
  return { pdf, close: () => task.destroy() };
};

async function makePdf() {
  const d = await PDFDocument.create();
  const font = await d.embedFont(StandardFonts.Helvetica);
  const p1 = d.addPage([400, 300]);
  p1.drawText("Contact jane.doe@example.com today", { x: 50, y: 200, size: 12, font });
  p1.drawText("Phone 07700 900123", { x: 50, y: 180, size: 12, font });
  d.addPage([400, 300]); // blank, like a scan with no text layer
  const p3 = d.addPage([300, 400]);
  p3.drawText("Sideways", { x: 100, y: 100, size: 10, font, rotate: degrees(90) });
  return d.save();
}

describe("loadPdfText", () => {
  it("reads every page with text and positions", async () => {
    const pages = [];
    const { pages: out } = await loadPdfText(await makePdf(), { open, onPage: (p, done, total) => pages.push([p.index, done, total]) });
    expect(pages).toEqual([[0, 1, 3], [1, 2, 3], [2, 3, 3]]);
    expect(out).toHaveLength(3);
    const [p1, p2] = out;
    expect(p1.width).toBe(400);
    expect(p1.height).toBe(300);
    expect(p1.text).toBe("Contact jane.doe@example.com today\nPhone 07700 900123");
    expect(isTextless(p1)).toBe(false);
    expect(isTextless(p2)).toBe(true);
    expect(p2.text).toBe("");
    for (const it of p1.items) expect(p1.text.slice(it.start, it.end)).toBe(it.str);
  });

  it("gives rectangles that sit over the matched words", async () => {
    const { pages: [p1] } = await loadPdfText(await makePdf(), { open });
    const s = p1.text.indexOf("jane.doe@example.com");
    const [r] = rectsFor(p1, s, s + "jane.doe@example.com".length);
    const [line] = rectsFor(p1, 0, p1.text.indexOf("\n"));
    expect(r.x).toBeGreaterThan(line.x);
    expect(r.x + r.w).toBeLessThan(line.x + line.w);
    expect(r.y).toBeLessThan(200);
    expect(r.y + r.h).toBeGreaterThan(200 + 8);
    const phone = p1.text.indexOf("07700");
    const [pr] = rectsFor(p1, phone, phone + 12);
    expect(pr.y).toBeLessThan(r.y); // second line is lower on the page
  });

  it("handles rotated text", async () => {
    const { pages: [, , p3] } = await loadPdfText(await makePdf(), { open });
    expect(p3.text).toBe("Sideways");
    const [r] = rectsFor(p3, 0, 8);
    expect(r.h).toBeGreaterThan(r.w); // runs up the page
  });

  it("asks for a password", async () => {
    // Encrypted fixture shared with the password tests.
    const { readFileSync } = await import("node:fs");
    const locked = readFileSync(new URL("../fixtures/locked.pdf", import.meta.url));
    await expect(loadPdfText(locked, { open })).rejects.toMatchObject({ name: "PasswordException" });
    const { pages } = await loadPdfText(locked, { open, password: "secret" });
    expect(pages.length).toBeGreaterThan(0);
  });

  it("stops when cancelled", async () => {
    const ac = new AbortController();
    ac.abort();
    await expect(loadPdfText(await makePdf(), { open, signal: ac.signal })).rejects.toMatchObject({ name: "AbortError" });
  });
});

describe("mapItems", () => {
  const run = (str, x, y, width, hasEOL = false) => ({ str, transform: [10, 0, 0, 10, x, y], width, height: 10, hasEOL });
  it("adds a space between separate runs on a line, a newline between lines", () => {
    const { text, items } = mapItems([run("Hello", 0, 100, 25), run("world", 40, 100, 25), run("Next", 0, 80, 20)], [0, 0, 200, 200]);
    expect(text).toBe("Hello world\nNext");
    expect(items.map((i) => [i.start, i.end])).toEqual([[0, 5], [6, 11], [12, 16]]);
  });
  it("doesn't add a space between touching runs and ignores markers", () => {
    const { text } = mapItems([run("Ja", 0, 100, 10), { type: "beginMarkedContent" }, run("ne", 10, 100, 10, true), run("", 0, 0, 0, true)], [0, 0, 200, 200]);
    expect(text).toBe("Jane");
  });
  it("offsets by the page box origin", () => {
    const { items } = mapItems([run("X", 110, 120, 6)], [100, 100, 300, 300]);
    expect(items[0].rect.x).toBeCloseTo(10);
  });
});
