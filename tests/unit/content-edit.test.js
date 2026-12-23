import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } from "pdf-lib";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { editPageText, verifyPageText } from "../../src/lib/pdf/contentEdit.js";
import { parseContent, splice } from "../../src/lib/pdf/contentStream.js";
import { pruneObjects } from "../../src/lib/pdf/pruneObjects.js";
import { rewritePdf } from "../../src/lib/pdf/qpdf.js";
import { CSS_SCALE, mergeRuns, r2, runBox } from "../../src/lib/pdf/textRuns.js";
import { rawPdf, samples } from "../fixtures/edit-samples.mjs";

const bytes = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const open = (data) => pdfjs.getDocument({ data: new Uint8Array(data), fontExtraProperties: true, verbosity: 0 }).promise;

/** The page's lines, as the editor would list them. */
async function linesOf(data, n = 1) {
  const page = await (await open(data)).getPage(n), text = await page.getTextContent(), view = page.getViewport({ scale: CSS_SCALE });
  return mergeRuns(text.items.flatMap((i) => {
    const box = runBox(i, text.styles[i.fontName] || {}, view.transform, pdfjs.Util);
    return box ? [{ ...box, text: i.str, font: i.fontName, color: "#000000" }] : [];
  })).map((b) => ({ text: b.text, x: r2(b.x), y: r2(b.y), size: r2(b.size), tw: r2(b.tw) }));
}

/** Everything any stream in the file draws as text, whatever page it is on. */
async function drawnText(data) {
  const doc = await PDFDocument.load(data);
  let out = "";
  for (const [, o] of doc.context.enumerateIndirectObjects()) {
    if (!(o instanceof PDFRawStream)) continue;
    for (const op of parseContent(decodePDFRawStream(o).decode())) {
      const a = op.args.at(-1);
      if (["Tj", "TJ", "'", '"'].includes(op.op)) for (const s of a.k === "arr" ? a.v : [a]) if (s.k === "str") out += Buffer.from(s.v).toString("latin1");
    }
    out += "\n";
  }
  return out;
}

/** Edit `{old: new|null}`, save the way the export will, and return what is needed to check it. */
async function edit(data, wanted, n = 1) {
  const doc = await PDFDocument.load(data), lines = await linesOf(data, n);
  const changes = Object.entries(wanted).map(([old, text]) => ({ item: lines.find((l) => l.text === old), text }));
  expect(changes.every((c) => c.item)).toBe(true);
  const pdfjsPage = await (await open(data)).getPage(n);
  const result = await editPageText({ doc, page: doc.getPage(n - 1), pdfjsPage, pdfjs, changes });
  if (!result.ok) return { result, doc };
  pruneObjects(doc);
  const saved = await rewritePdf(await doc.save()), after = await PDFDocument.load(saved);
  const verified = await verifyPageText({ doc: after, page: after.getPage(n - 1), pdfjsPage: await (await open(saved)).getPage(n), pdfjs, result });
  return { result, saved, verified, lines, after: await linesOf(saved, n), drawn: await drawnText(saved) };
}

describe("parseContent", () => {
  it("splits operators that run together and skips comments", () => {
    expect(parseContent(bytes("BT(a)Tj ETBT % (b) Tj\n/F1 12 Tf[(c)-20<64>]TJ ET")).map((o) => o.op)).toEqual(["BT", "Tj", "ET", "BT", "Tf", "TJ", "ET"]);
  });
  it("reads escapes, nesting and hex", () => {
    const [op] = parseContent(bytes(String.raw`[(a\(b(c)\)\101\
d) <4 1 4>] TJ`));
    expect(op.args[0].v.map((s) => Buffer.from(s.v).toString("latin1"))).toEqual(["a(b(c))Ad", "A@"]);
  });
  it("steps over inline images that look like commands", () => {
    expect(parseContent(bytes("BI /W 4 /H 4 /BPC 8 /CS /G ID \x01\xff EI \x02\xf0(\x80\x90[\xa0<<\xb0 EI Q")).map((o) => o.op)).toEqual(["BI", "Q"]);
  });
  it("refuses broken content", () => {
    expect(() => parseContent(bytes("(never closed Tj"))).toThrow();
  });
  it("splices without touching the rest", () => {
    expect(Buffer.from(splice(bytes("q (a) Tj \xff Q"), [{ s: 2, e: 8, text: "[] TJ" }])).toString("latin1")).toBe("q  [] TJ  \xff Q");
  });
});

describe("editPageText", () => {
  const cases = {
    "hand-quotes": [{ "Second quoted line": null, "Third quoted line": "Third changed line" }],
    "hand-split": [{ "Split across streams": "Joined", "Blue heading": null }],
    "hand-inlineimage": [{ "After the image": "Below the image" }],
    "hand-escapes": [{ "Brackets (nested (pair)) and \\ slash": "Plain (now)", "Hex string": null }],
    "hand-form-nested": [{ "Nested second line": "Nested changed line" }],
    "hand-gsfont": [{ "Font from state": "Fonts state form" }],
    "hand-rotated": [{ "Tilted words here": "Tilted here" }],
    "hand-type3": [{ abab: "bbaa" }],
  };
  for (const [name, [wanted]] of Object.entries(cases)) {
    it(`replaces and deletes: ${name}`, async () => {
      const r = await edit(await samples[name](), wanted);
      expect(r.result).toMatchObject({ ok: true });
      expect(r.result.results.every((x) => x.drawn)).toBe(true);
      expect(r.verified).toBe(true);
      for (const [old, text] of Object.entries(wanted)) {
        expect(r.drawn).not.toContain(old);
        if (text) expect(r.after.map((l) => l.text)).toContain(text);
      }
      const kept = r.lines.filter((l) => !(l.text in wanted));
      expect(r.after).toEqual(expect.arrayContaining(kept));
    });
  }

  it("keeps the rest of a line in place, with its own font and spacing", async () => {
    const data = await rawPdf(`BT /F1 12 Tf 40 250 Td (Left words) Tj 200 0 Td (Right) Tj -200 -20 Td (One ) Tj /F2 12 Tf (Two) Tj ET`);
    const r = await edit(data, { One: "A much longer start" });
    expect(r.verified).toBe(true);
    expect(r.after).toEqual(expect.arrayContaining(r.lines.filter((l) => l.text !== "One")));
  });

  it("changes a shared form on one page only", async () => {
    const data = await samples["hand-form-shared"](), lines = await linesOf(data);
    const r = await edit(data, { "Shared letterhead": "Edited letterhead" });
    expect(r.verified).toBe(true);
    expect(lines.filter((l) => l.text === "Shared letterhead")).toHaveLength(2);
    expect(r.after.map((l) => l.text).filter((t) => /letterhead/.test(t))).toEqual(["Edited letterhead", "Shared letterhead"]);
    expect(await linesOf(r.saved, 2)).toEqual(await linesOf(data, 2));
  });

  it("removes a form's old text for good once nothing else draws it", async () => {
    const r = await edit(await samples["hand-form-nested"](), { "Nested form text": null });
    expect(r.drawn).not.toContain("Nested form text");
    expect(r.drawn).toContain("Nested second line");
  });

  it("takes the spoken copy of removed text too", async () => {
    const r = await edit(await samples["hand-actualtext"](), { "Drawn words": "Drawn sword" });
    expect(r.verified).toBe(true);
    const plain = Buffer.from(await rewritePdf(r.saved, { plain: true })).toString("latin1");
    expect(plain).not.toContain("Spoken words");
    expect(plain).toContain("Half and other");
  });

  it("copies the line's main spacing, not its first letter's", async () => {
    const data = await samples["hand-oddletter"]();
    const item = (await linesOf(data)).find((l) => l.text.endsWith("caps style"));
    const doc = await PDFDocument.load(data);
    const r = await editPageText({ doc, page: doc.getPage(0), pdfjsPage: await (await open(data)).getPage(1), pdfjs, changes: [{ item, text: "Smaller caps style" }] });
    expect(r).toMatchObject({ ok: true, results: [{ drawn: true }] });
    const line = (await linesOf(await doc.save())).find((l) => l.text === "Smaller caps style");
    expect(line.tw).toBeLessThan(item.tw * 1.25);
  });

  it("leaves the unchanged words of a line exactly as they were", async () => {
    // One line in two fonts, with kerning.
    const data = await rawPdf(`BT /F1 12 Tf 40 250 Td [(Pay by )-300(12) 40 (th )] TJ /F2 12 Tf (March) Tj /F1 12 Tf ( to us) Tj ET`);
    const doc = await PDFDocument.load(data), pdfjsPage = await (await open(data)).getPage(1);
    const parts = await linesOf(data), last = parts.at(-1);
    const item = { ...parts[0], text: parts.map((l) => l.text).join(" "), tw: r2(last.x + last.tw - parts[0].x) };
    const result = await editPageText({ doc, page: doc.getPage(0), pdfjsPage, pdfjs, changes: [{ item, text: item.text.replace("12", "2") }] });
    expect(result).toMatchObject({ ok: true, results: [{ drawn: true }] });
    const after = await linesOf(await doc.save());
    expect(after.map((l) => l.text).join(" ").replace(/\s+/g, " ")).toBe(item.text.replace("12", "2"));
    const march = after.find((l) => /March/.test(l.text)), was = parts.find((l) => /March/.test(l.text));
    expect(march.tw).toBeCloseTo(was.tw, 1);
    expect(march.x).toBeLessThan(was.x);
  });

  for (const [what, before, after] of [["adds to the end", "Pay by a", "Pay by approved"], ["adds to the start", "Pay by a", "To pay: Pay by a"], ["adds in the middle", "Pay by a", "Pay it by a"], ["cuts the end", "Pay by a", "Pay"], ["cuts the start", "Pay by a", "by a"], ["changes one repeated letter", "aaaa", "aaa"], ["adds to one letter", "a", "ab"]]) {
    it(`reads exactly as typed: ${what}`, async () => {
      const r = await edit(await rawPdf(`BT /F1 12 Tf 40 250 Td (${before}) Tj 0 -20 Td (Next line) Tj ET`), { [before]: after });
      expect(r.verified).toBe(true);
      expect(r.after.map((l) => l.text)).toEqual([after, "Next line"]);
    });
  }

  it("doesn't let longer text disappear behind a column's edge", async () => {
    const data = await rawPdf(`q 40 200 100 80 re W n BT /F1 12 Tf 40 250 Td (Short) Tj ET Q BT /F1 12 Tf 150 250 Td (Next column) Tj ET`);
    expect((await edit(data, { Short: "Longer text" })).result.results[0]).toMatchObject({ drawn: true });
    const r = await edit(data, { Short: "Far too long for this column" });
    expect(r.result.results[0]).toMatchObject({ drawn: false, reason: "clipped" });
    expect(r.verified).toBe(true);
    expect(r.drawn).not.toContain("Short");
  });

  it("changes one word next to text it could not draw itself", async () => {
    const data = await samples["hand-type3"]();
    const r = await edit(data, { abab: "aab" });
    expect(r.verified).toBe(true);
    expect(r.after.map((l) => l.text)).toContain("aab");
  });

  it("says which characters the font can't draw, with the old text already gone", async () => {
    const r = await edit(await samples["hand-type3"](), { abab: "abc" });
    expect(r.result.results[0]).toMatchObject({ drawn: false, reason: "missing-characters", missing: ["c"] });
    expect(r.verified).toBe(true);
    const m = await edit(await samples["hand-split"](), { "Blue heading": "മലയാളം" });
    expect(m.result.results[0]).toMatchObject({ drawn: false, reason: "needs-shaping" });
  });

  const refused = {
    "hand-invisible": ["Recognised words", "invisible-text"],
    "hand-clip": ["CLIPPED", "clipping-text"],
    "hand-duplicate": ["Twice drawn", "ambiguous"],
    "hand-actualtext": ["Half", "actual-text"],
    "hand-softmask": ["Gradient words", "masked-text"],
  };
  for (const [name, [line, reason]] of Object.entries(refused)) {
    it(`refuses and changes nothing: ${reason}`, async () => {
      const data = await samples[name]();
      const before = (await PDFDocument.load(data)).getPage(0).node.get(PDFName.of("Contents"));
      const { result, doc } = await edit(data, { [line]: "New" });
      expect(result).toMatchObject({ ok: false, reason });
      expect(doc.getPage(0).node.get(PDFName.of("Contents"))).toEqual(before);
      expect(await linesOf(await doc.save())).toEqual(await linesOf(data));
    });
  }

  it("edits other lines on a page with a soft mask", async () => {
    const r = await edit(await samples["hand-softmask"](), { "Plain words": "Plain sword" });
    expect(r.verified).toBe(true);
  });

  it("refuses when PDF.js read a different page", async () => {
    const data = await samples["hand-split"](), doc = await PDFDocument.load(data);
    const pdfjsPage = await (await open(await samples["hand-quotes"]())).getPage(1);
    const [item] = await linesOf(data);
    expect(await editPageText({ doc, page: doc.getPage(0), pdfjsPage, pdfjs, changes: [{ item, text: null }] })).toMatchObject({ ok: false });
  });

  it("leaves the page alone when nothing changed", async () => {
    const doc = await PDFDocument.load(await samples["hand-quotes"]()), page = doc.getPage(0), before = page.node.get(PDFName.of("Contents"));
    expect(await editPageText({ doc, page, pdfjsPage: null, pdfjs, changes: [] })).toMatchObject({ ok: true, results: [] });
    expect(page.node.get(PDFName.of("Contents"))).toBe(before);
  });

  it("keeps form fields and bookmarks", async () => {
    const r = await edit(readFileSync("tests/fixtures/form.pdf"), { "Page 1": "Page 9" });
    const doc = await PDFDocument.load(r.saved);
    expect(r.verified).toBe(true);
    expect(doc.getForm().getTextField("name").getText()).toBe("Ada Lovelace");
    expect(doc.catalog.has(PDFName.of("Outlines"))).toBe(true);
  });
});

describe("verifyPageText", () => {
  it("notices missing and extra text", async () => {
    const data = await samples["hand-quotes"](), r = await edit(data, { "Second quoted line": null });
    const check = async (expected, added = "") => {
      const doc = await PDFDocument.load(r.saved);
      return verifyPageText({ doc, page: doc.getPage(0), pdfjsPage: await (await open(r.saved)).getPage(1), pdfjs, result: { expected, results: [{ added }] } });
    };
    expect(await check(r.result.expected)).toBe(true);
    expect(await check(r.result.expected, "more")).toBe(false);
    expect(await check(r.result.expected.slice(1))).toBe(false);
  });
});
