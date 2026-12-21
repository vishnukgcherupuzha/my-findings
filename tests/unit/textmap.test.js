// textmap: text with positions from a real (tiny) PDF made with pdf-lib. Fake data only.
import { describe, it, expect } from "vitest";
import { PDFDocument, StandardFonts, degrees } from "pdf-lib";
import { loadPdfText, rectsFor, highlightRectsFor, mapItems, addAnnotations, isTextless } from "../../src/lib/pdf/textmap.js";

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

  it("gives highlight boxes over the matched words, redaction boxes over their whole run", async () => {
    const { pages: [p1] } = await loadPdfText(await makePdf(), { open });
    const s = p1.text.indexOf("jane.doe@example.com");
    const [r] = highlightRectsFor(p1, s, s + "jane.doe@example.com".length);
    const [line] = rectsFor(p1, s, s + 4);
    expect(r.x).toBeGreaterThan(line.x);
    expect(r.x + r.w).toBeLessThan(line.x + line.w);
    expect(line.y).toBeLessThan(200 - 3);
    expect(line.y + line.h).toBeGreaterThan(200 + 11);
    const phone = p1.text.indexOf("07700");
    const [pr] = rectsFor(p1, phone, phone + 12);
    expect(pr.y).toBeLessThan(line.y); // second line is lower on the page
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

const contains = (outer, inner) => outer.x <= inner.x + 1e-9 && outer.y <= inner.y + 1e-9 && outer.x + outer.w >= inner.x + inner.w - 1e-9 && outer.y + outer.h >= inner.y + inner.h - 1e-9;

describe("rectsFor is fail safe (redaction)", () => {
  const MATCH = "jane.doe@example.com";
  for (const [name, before, after] of [["narrow glyphs", "iiiiiiiiiiiiiiii ", " llll"], ["wide glyphs", "WWWWWWWWWWWWWWWW ", " MMMM"]]) {
    it(`a partial match covers the whole run (${name})`, async () => {
      const d = await PDFDocument.create();
      const font = await d.embedFont(StandardFonts.Helvetica);
      const line = before + MATCH + after;
      d.addPage([600, 200]).drawText(line, { x: 20, y: 100, size: 14, font });
      const { pages: [p] } = await loadPdfText(await d.save(), { open });
      expect(p.items).toHaveLength(1);
      const s = p.text.indexOf(MATCH);
      const [r] = rectsFor(p, s, s + MATCH.length);
      const run = { x: 20, y: 100 - 14 * 0.25, w: font.widthOfTextAtSize(line, 14), h: 14 * 1.2 };
      expect(contains(r, run)).toBe(true);
      expect(r.x).toBeLessThan(20); // margin
      expect(r.x + r.w).toBeGreaterThan(20 + run.w);
      // The on-screen highlight is tighter but still around the match.
      const [hl] = highlightRectsFor(p, s, s + MATCH.length);
      expect(hl.w).toBeLessThan(r.w);
    });
  }

  const run = (str, transform, extra = {}) => ({ str, transform, width: 120, height: 12, fontName: "F", dir: "ltr", hasEOL: false, ...extra });
  // Expected run extents for a 120 pt run of size 12 at (100, 300): [along range, cross range].
  for (const [deg, transform, expectBox] of [
    [0, [12, 0, 0, 12, 100, 300], { x: 100, y: 297, w: 120, h: 14.4 }],
    [90, [0, 12, -12, 0, 100, 300], { x: 100 - 11.4, y: 300, w: 14.4, h: 120 }],
    [180, [-12, 0, 0, -12, 100, 300], { x: -20, y: 300 - 11.4, w: 120, h: 14.4 }],
    [270, [0, -12, 12, 0, 100, 300], { x: 97, y: 180, w: 14.4, h: 120 }],
  ]) {
    it(`covers a run rotated ${deg}°`, () => {
      const { text, items } = mapItems([run("Fake Name 12345678", transform)], [0, 0, 600, 800]);
      const [r] = rectsFor({ text, items }, 5, 9);
      expect(contains(r, expectBox)).toBe(true);
      expect(r.w * r.h).toBeLessThan(200 * 200); // still a box around the run, not the page
    });
  }

  it("covers a vertical run whole, using its own axes", () => {
    for (const transform of [[12, 0, 0, 12, 100, 300], [0, 12, -12, 0, 100, 300]]) {
      const { text, items } = mapItems([run("縦書きのテスト文", transform, { width: 0, height: 96 })], [0, 0, 600, 800], { F: { vertical: true } });
      const [r] = rectsFor({ text, items }, 2, 4);
      expect(r).toEqual(items[0].rect);
      if (transform[1] === 0) expect(contains(r, { x: 88, y: 204, w: 24, h: 96 })).toBe(true); // runs down from the origin
      else expect(contains(r, { x: 100, y: 288, w: 96, h: 24 })).toBe(true); // rotated 90°: runs right
    }
  });

  it("covers a right-to-left run whole", () => {
    for (const extra of [{ str: "שלום jane@example.com עולם", dir: "rtl" }, { str: "مرحبا jane@example.com", dir: "ltr" }]) {
      const { text, items } = mapItems([run(extra.str, [12, 0, 0, 12, 100, 300], extra)], [0, 0, 600, 800]);
      const s = text.indexOf("jane");
      expect(rectsFor({ text, items }, s, s + 4)).toEqual([items[0].rect]);
      expect(highlightRectsFor({ text, items }, s, s + 4)).toEqual([items[0].rect]);
      expect(items[0].rect.w).toBeGreaterThanOrEqual(120);
    }
  });

  it("never returns a zero-area rect", () => {
    for (const extra of [{ width: 0 }, { width: NaN }, { width: 0, height: 0, transform: [0, 0, 0, 0, 100, 300] }]) {
      const { text, items } = mapItems([run("Jane Example", [12, 0, 0, 12, 100, 300], extra)], [0, 0, 600, 800]);
      const [r] = rectsFor({ text, items }, 0, 4);
      expect(r.w).toBeGreaterThan(12 * 4);
      expect(r.h).toBeGreaterThan(0);
    }
  });

  it("covers the whole page when a run can't be placed", () => {
    const { text, items } = mapItems([run("Jane", [NaN, 0, 0, 12, 100, 300])], [0, 0, 600, 800]);
    expect(rectsFor({ text, items }, 0, 4)).toEqual([{ x: 0, y: 0, w: 600, h: 800 }]);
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
    expect(items[0].rect.x).toBeCloseTo(10 - 2); // minus the margin (0.2 em)
  });
});

describe("annotations and form fields", () => {
  it("adds comment text, authors, field values and link URLs as their own items", async () => {
    const { PDFName, PDFString } = await import("pdf-lib");
    const d = await PDFDocument.create();
    const font = await d.embedFont(StandardFonts.Helvetica);
    const page = d.addPage([400, 300]);
    page.drawText("Body text", { x: 40, y: 250, size: 12, font });
    const form = d.getForm();
    const field = form.createTextField("email");
    field.setText("jo.bloggs@example.com");
    field.addToPage(page, { x: 40, y: 150, width: 200, height: 20, font });
    const ctx = d.context;
    const note = ctx.register(ctx.obj({ Type: "Annot", Subtype: "Text", Rect: [300, 200, 320, 220], Contents: PDFString.of("Call 07700 900123"), T: PDFString.of("Fake Reviewer") }));
    const link = ctx.register(ctx.obj({ Type: "Annot", Subtype: "Link", Rect: [40, 60, 200, 80], Border: [0, 0, 0], A: { S: "URI", URI: PDFString.of("https://example.com/?token=fake123") } }));
    page.node.lookup(PDFName.of("Annots")).push(note);
    page.node.lookup(PDFName.of("Annots")).push(link);
    const { pages: [p] } = await loadPdfText(await d.save(), { open });
    expect(p.text.startsWith("Body text\n")).toBe(true);
    expect(p.text).toContain("[Form field] jo.bloggs@example.com");
    expect(p.text).toContain("[Comment] Call 07700 900123");
    expect(p.text).toContain("[Comment] Fake Reviewer");
    expect(p.text).toContain("[Link] https://example.com/?token=fake123");
    const s = p.text.indexOf("07700");
    const [r] = rectsFor(p, s, s + 5);
    expect(contains(r, { x: 300, y: 200, w: 20, h: 20 })).toBe(true);
    const e = p.text.indexOf("jo.bloggs");
    expect(contains(rectsFor(p, e, e + 3)[0], { x: 40, y: 150, w: 200, h: 20 })).toBe(true);
    expect(isTextless(p)).toBe(false);
    for (const it of p.items) expect(p.text.slice(it.start, it.end)).toBe(it.str);
  });
  it("a scan with only a form field still counts as textless", () => {
    const { text, items } = addAnnotations({ text: "", items: [] }, [{ subtype: "Widget", rect: [0, 0, 10, 10], fieldValue: "Jane" }], [0, 0, 100, 100]);
    expect(isTextless({ text, items })).toBe(true);
  });
});
