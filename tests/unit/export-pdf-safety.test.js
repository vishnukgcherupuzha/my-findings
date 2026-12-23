// The editor's Download PDF on damaged, unusual and hostile files: never a wrong page, never a silent leftover, never stuck.
import { readFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import { PDFDocument, PDFName, PDFRawStream, PDFString, StandardFonts, decodePDFRawStream } from "pdf-lib";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { noteLines } from "../../src/components/tools/pdf-editor/download.js";
import { rotateModel } from "../../src/components/tools/pdf-editor/rotate.js";
import { stateBalance, withoutText } from "../../src/lib/pdf/contentEdit.js";
import { itemCss } from "../../src/lib/pdf/convert.js";
import { ContentError, parseContent } from "../../src/lib/pdf/contentStream.js";
import { exportPdf, isUnchanged } from "../../src/lib/pdf/exportPdf.js";
import { PNG, modelOf, open, unpacked } from "../fixtures/export-model.mjs";

const N = (s) => PDFName.of(s), str = (s) => PDFString.of(s);
const enc = (s) => new TextEncoder().encode(s);

/** Pages of 400 x 500 points with one line of text per 40 points. */
async function pdfWith(lines, { pages = 1, setup } = {}) {
  const doc = await PDFDocument.create({ updateMetadata: false }), { context: ctx } = doc, font = await doc.embedFont(StandardFonts.Helvetica), list = [];
  for (let i = 0; i < pages; i++) {
    const page = doc.addPage([400, 500]);
    page.node.set(N("Resources"), ctx.obj({ Font: { F1: font.ref } }));
    page.node.set(N("Contents"), ctx.register(ctx.stream(`BT /F1 18 Tf 50 440 Td ${(typeof lines === "function" ? lines(i) : lines).map((l) => `(${l}) Tj 0 -40 Td`).join(" ")} ET`)));
    list.push(page);
  }
  await setup?.(doc, list, ctx, font);
  return new Uint8Array(await doc.save({ useObjectStreams: false }));
}
const without = (p, ...texts) => ({ ...p, items: p.items.filter((it) => !texts.includes(it.text)) });
const adding = (p, ...items) => ({ ...p, items: [...p.items, ...items.map((it, i) => ({ id: `new${i}`, opacity: 1, angle: 0, ...it }))] });
const added = { type: "text", text: "Added", x: 100, y: 100, size: 20, font: "Helvetica, Arial, sans-serif", color: "#000000" };
/** An eraser over a box given in the PDF's points. */
const erase = ([x1, y1, x2, y2], height = 500, more = {}) => ({ type: "rect", kind: "whiteout", fill: "#ffffff", x: (x1 * 4) / 3, y: ((height - y2) * 4) / 3, w: ((x2 - x1) * 4) / 3, h: ((y2 - y1) * 4) / 3, ...more });
const firstLine = erase([30, 425, 300, 465]);
const reflow = (p) => ({ ...p, slices: [{ sy: 0, y: 0, h: 300 }, { fill: PNG, y: 300, h: 40, by: "x" }, { sy: 300, y: 340, h: p.h - 340 }] });
/** Export after `edit`; `text` is what each page of the result says. */
async function save(source, edit) {
  const model = await modelOf(source);
  await edit(model);
  const { bytes, notes } = await exportPdf({ model, source, pdfjs }), pdf = await open(bytes), text = [];
  for (let i = 1; i <= pdf.numPages; i++) text.push((await (await pdf.getPage(i)).getTextContent()).items.map((t) => t.str).join(" ").replace(/\s+/g, " ").trim());
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  return { bytes, notes, pdf, text, doc, all: unpacked(doc) };
}
const annot = (ctx, more) => ctx.register(ctx.obj({ Type: "Annot", Rect: [300, 100, 320, 120], ...more }));
const annotate = (...list) => (doc, [page], ctx) => page.node.set(N("Annots"), ctx.obj(list.map((a) => annot(ctx, a))));

describe("files whose pages PDF.js and pdf-lib see differently", () => {
  const three = (setup) => pdfWith((i) => [`page${i + 1}`], { pages: 3, setup }), kids = (doc) => doc.catalog.Pages().Kids();
  it.each([
    ["a page without a type", (doc, [first]) => first.node.delete(N("Type"))],
    ["a page listed twice", (doc, _, ctx) => { const k = kids(doc); doc.catalog.Pages().set(N("Kids"), ctx.obj([k.get(0), k.get(0), k.get(1), k.get(2)])); doc.catalog.Pages().set(N("Count"), ctx.obj(4)); }],
    ["a wrong page count", (doc, _, ctx) => doc.catalog.Pages().set(N("Count"), ctx.obj(2))],
  ])("%s: no file rather than a wrong one, unless nothing changed", async (_, setup) => {
    const source = await three(setup), model = await modelOf(source);
    expect((await exportPdf({ model, source, pdfjs })).bytes).toBe(source);
    await expect(save(source, (m) => m.pages.splice(1, 1))).rejects.toThrow(/told apart/);
    await expect(save(source, (m) => m.pages.pop())).rejects.toThrow(/told apart/);
  });
  it("an empty branch in the page tree does no harm", async () => {
    const source = await three((doc, _, ctx) => { const k = kids(doc); doc.catalog.Pages().set(N("Kids"), ctx.obj([ctx.register(ctx.obj({ Type: "Pages", Kids: [], Count: 0 })), ...k.asArray()])); });
    expect((await save(source, (m) => m.pages.splice(1, 1))).text).toEqual(["page1", "page3"]);
  });
});

describe("where removed words are still kept", () => {
  const info = (key, value) => (doc) => { doc.setProducer("x"); doc.context.lookup(doc.context.trailerInfo.Info).set(N(key), str(value)); };
  const xmp = (body) => (doc, _, ctx) => doc.catalog.set(N("Metadata"), ctx.register(ctx.flateStream(body, { Type: "Metadata", Subtype: "XML" })));
  /** One tagged line, "Jane Doe". */
  const tagged = (extra, parents) => (doc, [page], ctx) => {
    const elem = ctx.nextRef(), root = ctx.nextRef();
    page.node.set(N("Contents"), ctx.register(ctx.stream("/P <</MCID 0>> BDC BT /F1 18 Tf 50 440 Td (Jane Doe) Tj ET EMC BT /F1 18 Tf 50 400 Td (other) Tj ET")));
    ctx.assign(elem, ctx.obj({ Type: "StructElem", S: "P", P: root, Pg: page.ref, K: 0, ...extra }));
    ctx.assign(root, ctx.obj({ Type: "StructTreeRoot", K: [elem], ParentTree: { Nums: [0, [elem]] } }));
    if (parents) page.node.set(N("StructParents"), ctx.obj(0));
    doc.catalog.set(N("StructTreeRoot"), root);
  };
  const bookmarks = (levels, title) => (doc, _, ctx) => {
    let ref = null;
    for (let i = 0; i < levels; i++) ref = ctx.register(ctx.obj({ Title: str(i ? "x" : title), ...(ref ? { First: ref, Last: ref } : {}) }));
    doc.catalog.set(N("Outlines"), ctx.register(ctx.obj({ First: ref, Last: ref })));
  };
  const field = (doc, [page]) => { const f = doc.getForm().createTextField("a"); f.setText("Jane Doe"); f.addToPage(page, { x: 50, y: 50, width: 100, height: 20 }); };
  it.each([
    ["the title", "Jane Doe", (doc) => doc.setTitle("Jane Doe"), "title"],
    ["a title with other words around them", "Dear Jane Doe,", (doc) => doc.setTitle("Letter to Jane Doe"), "title"],
    ["a short name", "Lee", (doc) => doc.setTitle("Contract Lee"), "title"],
    ["a two-letter name", "Mrs Xu", (doc) => doc.setTitle("Contract Xu"), "title"],
    ["the author", "Jane Doe", (doc) => doc.setAuthor("Doe, J."), "details"],
    ["a custom detail", "Jane Doe", info("Client", "Jane Doe"), "details"],
    ["XMP text", "Jane Doe", xmp("<rdf:RDF><dc:creator><rdf:Seq><rdf:li>Jane &#68;oe</rdf:li></rdf:Seq></dc:creator></rdf:RDF>"), "details"],
    ["an XMP attribute", "Jane Doe", xmp('<rdf:RDF><rdf:Description xmlns:c="Client" c:client="Jane Doe"/></rdf:RDF>'), "details"],
    ["a phone link, the number written with gaps", "+44 7700 900123", annotate({ Subtype: "Link", A: { S: "URI", URI: str("tel:+447700900123") } }), "links"],
    ["a phone number in its national form", "+44 7700 900123", (doc) => doc.setTitle("tel 07700900123"), "title"],
    ["an IBAN without its gaps", "DE89 3704 0044 0532 0130 00", (doc) => doc.setTitle("DE89370400440532013000"), "title"],
    ["an IBAN with gaps", "DE89370400440532013000", (doc) => doc.setTitle("To DE89 3704 0044 0532 0130 00"), "title"],
    ["a card number", "Card 4111 1111 1111 1111", (doc) => doc.setSubject("card 4111111111111111"), "details"],
    ["an amount without its comma", "Salary: 95,000 EUR", (doc) => doc.setTitle("Offer 95000"), "title"],
    ["a short number", "950", (doc) => doc.setTitle("Offer 950"), "title"],
    ["a name without its apostrophe", "Sean O'Brien", (doc) => doc.setTitle("obrien file"), "title"],
    ["a name with an apostrophe", "obrien", (doc) => doc.setTitle("Sean O'Brien"), "title"],
    ["a name without its accents", "Zo\\353 M\\374ller", (doc) => doc.setTitle("Zoe Muller"), "title"],
    ["one uncommon word of a longer line", "the patient has diabetes and needs care", (doc) => doc.setTitle("diabetes"), "title"],
    ["a comment", "Salary 58,250 per year", annotate({ Subtype: "Text", Contents: str("Check salary 58,250 with HR") }), "comments"],
    ["a comment's author", "Jane Doe", annotate({ Subtype: "Text", T: str("Jane Doe"), Contents: str("ok") }), "comments"],
    ["a link address", "Jane Doe", annotate({ Subtype: "Link", A: { S: "URI", URI: str("https://example.com/jane%20doe") } }), "links"],
    ["a form field", "Jane Doe", field, "form fields"],
    ["a bookmark 20,000 levels down", "Jane Doe", bookmarks(20000, "Jane"), "bookmarks"],
    ["the structure's titles", "Jane Doe", tagged({ T: str("Jane Doe") }, true), "screen reader text"],
    ["text for screen readers on a page that isn't linked to it", "Jane Doe", tagged({ ActualText: str("Jane Doe") }, false), "screen reader text"],
    ["an attached e-invoice", "Jane Doe", (doc) => doc.attach(enc("<xml>Jane Doe</xml>"), "factur-x.xml", { mimeType: "text/xml" }), "attached files"],
    ["an attached file's name", "Jane Doe", (doc) => doc.attach(enc("ok"), "jane-doe.txt"), "attached files"],
    ["an attached file that can't be searched", "Jane Doe", (doc) => doc.attach(new Uint8Array([80, 75, 3, 4, 0, 255]), "a.xlsx"), "attached files"],
  ])("%s", async (_, line, setup, where) => {
    const source = await pdfWith([line, "other"], { setup });
    const { notes, text } = await save(source, (m) => { m.pages[0] = { ...m.pages[0], items: m.pages[0].items.slice(1) }; });
    expect(text).toEqual(["other"]);
    expect(notes.keptWords).toEqual([where]);
    expect(noteLines({ ...notes, filledFields: false })).toHaveLength(1);
  }, 20_000);
  const titled = (doc) => doc.setTitle("Jane Doe");
  it("an erased heading that is also the title and a bookmark", async () => {
    const heading = "Invoice for Margaret Holloway";
    const source = await pdfWith([heading, "other"], { setup: (doc, pages, ctx) => { doc.setTitle(heading); bookmarks(1, heading)(doc, pages, ctx); } });
    const { notes, text } = await save(source, (m) => { m.pages[0] = adding(m.pages[0], erase([30, 425, 390, 465])); });
    expect(text).toEqual(["other"]);
    expect(notes.keptWords).toEqual(["bookmarks", "title"]);
  });
  it("a deleted page whose words are also in the title, keywords and an attachment", async () => {
    const setup = async (doc) => { doc.setTitle("Contract Beatrice Quill"); doc.setKeywords(["Beatrice Quill"]); await doc.attach(enc("Salary of Beatrice Quill"), "salary.txt", { mimeType: "text/plain" }); };
    const source = await pdfWith((i) => [i ? "Contract with Beatrice Quill" : "keep"], { pages: 2, setup });
    const { notes } = await save(source, (m) => m.pages.splice(1, 1));
    expect(notes.keptWords).toEqual(["title", "details", "attached files"]);
    expect(noteLines(notes)[0]).toContain("hidden title details, hidden document details and attached files");
  });
  it("a line deleted from a page that was reflowed and then turned", async () => {
    const source = await pdfWith(["Jane Doe", "other"], { setup: titled });
    expect((await save(source, (m) => { m.pages[0] = rotateModel(reflow(without(m.pages[0], "Jane Doe"))); })).notes.keptWords).toEqual(["title"]);
  });
  it("not for words that can still be seen, common words, or a line that only moved to the next page", async () => {
    const source = await pdfWith(["Jane Doe", "Meet Jane Doe", "and the", "other"], { setup: (doc) => doc.setTitle("Jane Doe and the other") });
    expect((await save(source, (m) => { m.pages[0] = without(m.pages[0], "Jane Doe", "and the"); })).notes.keptWords).toEqual([]);
    const { notes } = await save(await pdfWith(["Heading", "Jane Doe"], { setup: titled }), (m) => {
      const p = m.pages[0], [a, b] = p.items;
      m.pages = [{ ...p, slices: [{ y: 0, sy: 0, h: p.h / 2 }], items: [a] }, { id: "c", contOf: p.id, w: p.w, h: p.h, bg: p.bg, items: [{ ...b, y: 50 }], links: [], slices: [{ y: 0, sy: p.h / 2, h: p.h / 2 }] }];
    });
    expect(notes.keptWords).toEqual([]);
  });
  it("not for the dates and ids every file has", async () => {
    const source = await pdfWith(["2026-12-23", "Report 2026", "other"], { setup: xmp('<rdf:Description xmp:CreateDate="2026-12-23T10:00:00Z" xmpMM:DocumentID="uuid:2026-12-23"><xmp:ModifyDate>2026-12-23T10:00:00+01:00</xmp:ModifyDate></rdf:Description>') });
    expect((await save(source, (m) => { m.pages[0] = without(m.pages[0], "2026-12-23", "Report 2026"); })).notes.keptWords).toEqual([]);
  });
  it("not for the program that made the file, common long words, or numbers that can still be seen", async () => {
    const setup = (doc) => { doc.setProducer("Microsoft Word 2019"); doc.setCreator("Word"); doc.setTitle("Information 95000 important"); xmp("<xmp:CreatorTool>Microsoft Word</xmp:CreatorTool>")(doc, null, doc.context); };
    const source = await pdfWith(["Word count", "some important information for all of you", "95,000", "EUR 95 000"], { setup });
    expect((await save(source, (m) => { m.pages[0] = { ...m.pages[0], items: m.pages[0].items.slice(3) }; })).notes.keptWords).toEqual([]);
  });
  it("an address counts as a whole or by its name, not by the word example", async () => {
    const link = (uri) => annotate({ Subtype: "Link", Rect: [300, 10, 320, 20], A: { S: "URI", URI: str(uri) } });
    const kept = async (line, uri) => (await save(await pdfWith([line, "other"], { setup: link(uri) }), (m) => { m.pages[0] = without(m.pages[0], line); })).notes.keptWords;
    for (const uri of ["https://example.org/help", "https://example.com/", "mailto:info@example.com"]) expect(await kept("jane.doe@example.com", uri)).toEqual([]);
    expect(await kept("https://www.example.com/", "https://example.org")).toEqual([]);
    for (const uri of ["mailto:jane.doe@example.com", "https://example.org/jane.doe", "https://example.org/janedoe"]) expect(await kept("jane.doe@example.com", uri)).toEqual(["links"]);
    expect(await kept("jd@example.com", "mailto:jd@example.com")).toEqual(["links"]);
    expect(await kept("www.example.com", "https://shop.example.com/x")).toEqual(["links"]);
  });
  it("a tiny attachment that unpacks to 200 MB is not unpacked", async () => {
    const z = deflateSync(deflateSync(Buffer.alloc(2e8, 65)));
    const source = await pdfWith(["Jane Doe", "other"], { setup: (doc, _, ctx) => { const file = ctx.register(PDFRawStream.of(ctx.obj({ Type: "EmbeddedFile", Filter: ["FlateDecode", "FlateDecode"], Length: z.length }), new Uint8Array(z))); doc.catalog.set(N("AF"), ctx.obj([ctx.register(ctx.obj({ Type: "Filespec", F: str("a.txt"), EF: { F: file } }))])); } });
    const model = await modelOf(source), decode = vi.spyOn(Uint8Array.prototype, "set"), most = () => Math.max(...decode.mock.calls.map(([a]) => a.length));
    model.pages[0] = without(model.pages[0], "Jane Doe");
    expect((await exportPdf({ model, source, pdfjs })).notes.keptWords).toEqual(["attached files"]);
    const longest = most();
    decode.mockRestore();
    expect(longest).toBeLessThan(1e8);
  });
  it("a link goes with its own text, and stays when other text is under it", async () => {
    const link = { Subtype: "Link", Rect: [50, 430, 250, 460], A: { S: "URI", URI: str("mailto:jane.doe@example.com") } }, line = "jane.doe@example.com";
    const source = await pdfWith([line, "other"], { setup: annotate(link) });
    for (const edit of [(p) => without(p, line), (p) => adding(p, firstLine)]) {
      const gone = await save(source, (m) => { m.pages[0] = edit(m.pages[0]); });
      expect(gone.all).not.toContain("jane.doe");
      expect(gone.notes.keptWords).toEqual([]);
    }
    const both = await pdfWith([line, "other"], { setup: annotate({ ...link, Rect: [50, 390, 250, 460] }) });
    expect((await save(both, (m) => { m.pages[0] = without(m.pages[0], line); })).notes.keptWords).toEqual(["links"]);
    expect((await save(source, (m) => { m.pages[0] = without(m.pages[0], "other"); })).all).toContain("mailto:jane.doe@example.com");
  });
  it("other programs' private copies go when something changed", async () => {
    const setup = (doc, [page], ctx) => {
      xmp("<rdf:Description><xmp:Thumbnails><rdf:li>/9j/SMALLPICTURE</rdf:li></xmp:Thumbnails><dc:format>application/pdf</dc:format></rdf:Description>")(doc, [page], ctx);
      for (const d of [doc.catalog, page.node]) d.set(N("PieceInfo"), ctx.obj({ App: { Private: str("PRIVATECOPY") } }));
    };
    const { all } = await save(await pdfWith(["a", "b"], { setup, pages: 2 }), (m) => m.pages.pop());
    expect(all).not.toMatch(/SMALLPICTURE|PRIVATECOPY/);
    expect(all).toContain("application/pdf");
  });
});

describe("the eraser over what is drawn above the page", () => {
  const form = new Uint8Array(readFileSync(new URL("../fixtures/form.pdf", import.meta.url))), nameBox = [30, 590, 360, 640]; // the field "name"
  const height = async () => (await PDFDocument.load(form)).getPage(0).getHeight();
  const names = (doc) => doc.getForm().getFields().map((f) => f.getName());
  it("a field under it goes, with its value; the others stay", async () => {
    const tall = await height(), { doc, all, notes } = await save(form, (m) => { m.pages[0] = adding(m.pages[0], erase(nameBox, tall)); });
    expect(all).not.toContain("Ada");
    expect(names(doc)).toEqual(["agree"]);
    expect(notes).toMatchObject({ keptWords: [], erasedExtras: { pages: [], kinds: [], outlined: [] }, filledFields: false });
  });
  it("a field partly under it goes too, and the user is told", async () => {
    const tall = await height(), { doc, all, notes } = await save(form, (m) => { m.pages[0] = adding(m.pages[0], erase([200, 590, 360, 640], tall)); });
    expect(all).not.toContain("Ada");
    expect(names(doc)).toEqual(["agree"]);
    expect(notes.erasedExtras).toMatchObject({ pages: [1], kinds: ["form fields"] });
    expect(noteLines(notes)).toEqual([expect.stringMatching(/^The form fields partly under the eraser on page 1 were removed/)]);
  });
  it("a field it only brushes, or doesn't touch, stays, and hidden values are mentioned", async () => {
    const tall = await height();
    for (const box of [[30, 629, 360, 700], [30, 300, 100, 320]]) {
      const { doc, notes } = await save(form, (m) => { m.pages[0] = adding(m.pages[0], erase(box, tall)); });
      expect(doc.getForm().getTextField("name").getText()).toBe("Ada Lovelace");
      expect(notes.filledFields).toBe(true);
      expect(noteLines(notes)).toEqual([expect.stringMatching(/^This PDF has filled-in form fields/)]);
    }
  });
  const twice = (doc, pages) => { const f = doc.getForm().createTextField("a"); f.setText("Jane Doe"); for (const p of pages) f.addToPage(p, { x: 50, y: 50, width: 100, height: 20 }); };
  const fieldBox = [40, 40, 160, 80];
  it("a field that is shown in two places keeps the other one, and the user is told", async () => {
    const { doc, notes } = await save(await pdfWith(["one"], { pages: 2, setup: twice }), (m) => { m.pages[0] = adding(m.pages[0], erase(fieldBox)); });
    expect(doc.getForm().getTextField("a").acroField.getWidgets()).toHaveLength(1);
    expect(notes.keptWords).toEqual(["form fields"]);
  });
  it("on a reflowed page the field is looked for where it now is", async () => {
    const source = await pdfWith(["one"], { setup: twice }), at = (dy) => (m) => { m.pages[0] = adding(reflow(m.pages[0]), { ...erase(fieldBox), y: ((500 - 80) * 4) / 3 + dy }); };
    expect((await save(source, at(40))).all).not.toContain("Jane");
    expect((await save(source, at(-60))).all).toContain("Jane");
  });
  it("the erased value is searched for elsewhere", async () => {
    const source = await pdfWith(["one"], { setup: (doc, pages) => { twice(doc, pages); doc.setTitle("Jane Doe"); } });
    expect((await save(source, (m) => { m.pages[0] = adding(m.pages[0], erase(fieldBox)); })).notes.keptWords).toEqual(["title"]);
  });
  it("comments, stamps and notes go with all their words, whole or in part", async () => {
    const setup = (doc, [page], ctx, font) => {
      const look = ctx.register(ctx.stream("q 0 0 1 RG 0 0 100 40 re S Q BT /F1 12 Tf 4 24 Td (STAMPWORDS) Tj ET", { Type: "XObject", Subtype: "Form", BBox: [0, 0, 100, 40], Resources: { Font: { F1: font.ref } } }));
      const stamp = annot(ctx, { Subtype: "Stamp", Rect: [100, 200, 200, 240], Contents: str("STAMPCOMMENT"), AP: { N: look } }), pop = annot(ctx, { Subtype: "Popup", Contents: str("POPUPTEXT") });
      page.node.set(N("Annots"), ctx.obj([stamp, pop, annot(ctx, { Subtype: "Text", IRT: stamp, Rect: [380, 0, 390, 10], Contents: str("REPLYTEXT") }), annot(ctx, { Subtype: "Text", Rect: [150, 210, 170, 230], Popup: pop, Contents: str("NOTETEXT") }), annot(ctx, { Subtype: "FreeText", Rect: [110, 205, 180, 235], Contents: str("FREEWORDS"), DA: str("/Helv 12 Tf 0 g") })]));
    };
    const source = await pdfWith(["one"], { setup }), words = /STAMPWORDS|STAMPCOMMENT|POPUPTEXT|REPLYTEXT|NOTETEXT|FREEWORDS/;
    const whole = await save(source, (m) => { m.pages[0] = adding(m.pages[0], erase([90, 190, 210, 250])); });
    expect(whole.all).not.toMatch(words);
    const part = await save(source, (m) => { m.pages[0] = adding(m.pages[0], erase([90, 190, 160, 250])); });
    expect(part.all).not.toMatch(/STAMPWORDS|STAMPCOMMENT|POPUPTEXT|REPLYTEXT|NOTETEXT/);
    expect(part.all).toContain("0 0 100 40 re"); // the frame that the editor shows
    expect(part.notes.erasedExtras).toEqual({ pages: [1], kinds: ["stamps", "sticky notes"], outlined: ["stamps"] });
    expect(noteLines(part.notes)[0]).toContain("Only the outline of the stamps is left.");
    const icon = await save(await pdfWith(["one"], { setup: annotate({ Subtype: "Text", Contents: str("hello") }) }), (m) => { m.pages[0] = adding(m.pages[0], erase([290, 90, 310, 130])); });
    expect(noteLines(icon.notes)).toEqual([expect.stringMatching(/sticky notes partly under the eraser.*written in them\.$/)]);
  });
});

it("an eraser takes the text out whatever its opacity, colour or corners, and is drawn solid", async () => {
  for (const more of [{ opacity: 0.5 }, { fill: "rgba(255, 0, 0, .2)" }, { fill: "transparent" }, { radius: 4 }]) {
    const { text, doc } = await save(await pdfWith(["Jane Doe", "other"]), (m) => { m.pages[0] = adding(m.pages[0], { ...firstLine, ...more }); });
    expect(text).toEqual(["other"]);
    expect(unpacked(doc)).not.toMatch(/\/ca 0/);
    expect(itemCss({ ...firstLine, ...more })).not.toMatch(/opacity|rgba|transparent/);
  }
});
it("an annotation that a damaged file lists on two pages stays on the page where it wasn't erased", async () => {
  const setup = (doc, pages) => { const f = doc.getForm().createTextField("n"); f.setText("Ada"); f.addToPage(pages[0], { x: 50, y: 300, width: 120, height: 20 }); pages[1].node.set(N("Annots"), pages[0].node.get(N("Annots"))); };
  const { pdf } = await save(await pdfWith(["one"], { pages: 2, setup }), (m) => { m.pages[0] = adding(m.pages[0], erase([40, 290, 190, 330])); });
  expect(await Promise.all([1, 2].map(async (i) => (await (await pdf.getPage(i)).getAnnotations()).length))).toEqual([0, 1]);
});

describe("hostile and damaged content", () => {
  const image = (more) => parseContent(enc(`BI /CS /G ${more} ID xxxx EI`));
  it.each(["/W 4 /H -4 /BPC 8", "/W -4 /H 4 /BPC 8", "/W 4 /H 4 /BPC -8", "/W 4 /H 400 /BPC 8", "/W 1.5 /H 1 /BPC 8", "/W 4 /BPC 8", "/BPC 8", "/W (a) /H 1", "/W 9999999999 /H 9999999999 /BPC 8"])("inline image %s is refused", (more) => {
    expect(() => image(more)).toThrow(ContentError);
  });
  it("a right one is read", () => expect(image("/W 4 /H 1 /BPC 8").map((o) => o.op)).toEqual(["BI"]));
  it("a form without its text has no copy of it for screen readers either, and keeps its layers", async () => {
    const doc = await PDFDocument.create(), { context: ctx } = doc;
    const Properties = { P1: { ActualText: str("Jane Doe") }, L1: ctx.register(ctx.obj({ Type: "OCG", Name: str("Layer") })) };
    const form = ctx.stream("/Span <</ActualText (Jane Doe) /MCID 0>> BDC (Jane Doe) Tj EMC /Span /P1 BDC EMC /X <</Alt (Jane Doe)>> DP /OC /L1 BDC 0 0 5 5 re f EMC", { Type: "XObject", Subtype: "Form", BBox: [0, 0, 9, 9], Resources: { Properties } });
    const copy = ctx.lookup(withoutText(doc, form)), body = new TextDecoder().decode(decodePDFRawStream(copy).decode());
    expect(body.replace(/\s+/g, " ").trim()).toBe("/Span BMC EMC /Span BMC EMC /OC /L1 BDC 0 0 5 5 re f EMC");
    expect(copy.dict.lookup(N("Resources")).lookup(N("Properties")).keys()).toEqual([N("L1")]);
    expect(form.dict.lookup(N("Resources")).lookup(N("Properties")).keys()).toHaveLength(2); // the original stays as it was
  });
  it("endless nesting and endless numbers are refused, not a crash", () => {
    for (const s of ["[".repeat(2e5), "1".repeat(3e5)]) expect(() => parseContent(enc(s))).toThrow(ContentError);
  });
  it("forms that use each other over and over are copied once each", async () => {
    const doc = await PDFDocument.create(), { context: ctx } = doc, form = (more) => ctx.stream("", { Type: "XObject", Subtype: "Form", BBox: [0, 0, 1, 1], ...more });
    let ref = ctx.register(form({}));
    for (let i = 0; i < 7; i++) ref = ctx.register(form({ Resources: { XObject: Object.fromEntries(Array.from({ length: 6 }, (_, k) => [`X${k}`, ref])) } }));
    const before = ctx.enumerateIndirectObjects().length;
    expect(withoutText(doc, ctx.lookup(ref))).toBeTruthy();
    expect(ctx.enumerateIndirectObjects().length - before).toBe(8);
  });
  it("XML and font tables that never close are read in no time", async () => {
    const setup = (part) => (doc, _, ctx) => doc.catalog.set(N("Metadata"), ctx.register(ctx.flateStream(part.repeat(80000), { Type: "Metadata", Subtype: "XML" })));
    for (const part of ["<rdf:li", "<dc:title ", "<dc:title>", "<xmp:Thumbnails ", '<a b="', "&#"]) {
      const source = await pdfWith(["Jane Doe", "other"], { setup: setup(part) }), model = await modelOf(source), at = performance.now();
      model.pages[0] = without(model.pages[0], "Jane Doe");
      await exportPdf({ model: { ...model, title: "New", renamed: true }, source, pdfjs });
      expect(performance.now() - at).toBeLessThan(2500);
    }
  }, 60000);
  it("small boxes absurdly far away under the eraser, and long rows of dots in an attached file, don't freeze the tab", async () => {
    const boxes = Array.from({ length: 8 }, (_, i) => `100000000000000000000 ${i} 5 5 re f`).join(" ");
    const stamp = (doc, [page], ctx) => page.node.set(N("Annots"), ctx.obj([annot(ctx, { Subtype: "Stamp", Rect: [50, 200, 110, 220], AP: { N: ctx.register(ctx.stream(boxes, { Type: "XObject", Subtype: "Form", BBox: [0, 0, 60, 20] })) } })]));
    const dots = (doc) => doc.attach(enc(`a${".".repeat(1e6)}a`), "a.txt", { mimeType: "text/plain" });
    for (const [setup, edit] of [[stamp, (p) => adding(p, erase([45, 190, 75, 230]))], [dots, (p) => without(p, "jane@example.com")]]) {
      const source = await pdfWith(["jane@example.com", "other"], { setup }), model = await modelOf(source), at = performance.now();
      model.pages[0] = edit(model.pages[0]);
      await exportPdf({ model, source, pdfjs });
      expect(performance.now() - at).toBeLessThan(2500);
    }
  }, 60000);
  const odd = " BI /BPC 8 /CS /G ID x EI";
  it("a page that can't be read doesn't stop changes to a form it shares; the other page keeps its own", async () => {
    const shared = (draws) => (doc, pages, ctx, font) => {
      const form = ctx.register(ctx.stream("BT /F1 12 Tf 50 300 Td (Jane Doe) Tj ET", { Type: "XObject", Subtype: "Form", BBox: [0, 0, 400, 500], Resources: { Font: { F1: font.ref } } }));
      pages.forEach((p, i) => { p.node.Resources().set(N("XObject"), ctx.obj({ Fm: form })); p.node.set(N("Contents"), ctx.register(ctx.stream(`BT /F1 18 Tf 50 440 Td (p${i + 1}) Tj ET ${!i || draws ? "/Fm Do" : ""} ${i ? odd : ""}`))); });
    };
    const edit = (m) => { m.pages[0] = without(m.pages[0], "Jane Doe"); };
    const both = await save(await pdfWith(["x"], { pages: 2, setup: shared(true) }), edit);
    expect(both.text).toEqual(["p1", "p2 Jane Doe"]);
    expect(both.notes).toMatchObject({ picturePages: [], keptWords: [] });
    // Page 2 may or may not use it: the words can't be seen, but the file still has them.
    expect((await save(await pdfWith(["x"], { pages: 2, setup: shared(false) }), edit)).notes.keptWords).toEqual(["other pages"]);
  });
  it("where the page's drawing state is unknown, new text goes on the picture instead of somewhere wrong", async () => {
    const source = await pdfWith(["x"], { setup: (doc, [page], ctx) => page.node.set(N("Contents"), ctx.register(ctx.stream(`BT /F1 18 Tf 50 440 Td (Jane) Tj ET q q 0.5 0 0 0.5 0 0 cm q${odd}`))) });
    const doc = await PDFDocument.load(source);
    expect(stateBalance(doc, doc.getPage(0))).toBeNull();
    const { notes, pdf } = await save(source, (m) => { m.pages[0] = adding(m.pages[0], added); });
    expect(notes.picturePages).toEqual([1]);
    const at = (await (await pdf.getPage(1)).getTextContent()).items.find((t) => t.str === "Added").transform;
    expect(at[0]).toBeCloseTo(15, 1);
    expect(at[4]).toBeCloseTo(75, 0);
  });
});

describe("added pages", () => {
  it.each([["Rotate", 90], ["CropBox", [0, 0, 200, 250]]])("don't take over /%s from the original's page tree", async (key, value) => {
    const source = await pdfWith(["hello"], { pages: 2, setup: (doc, _, ctx) => doc.catalog.Pages().set(N(key), ctx.obj(value)) });
    const { pdf } = await save(source, (m) => m.pages.splice(1, 0, { id: "b", w: 400, h: 600, bg: "", items: [{ id: "n", opacity: 1, angle: 0, ...added }], links: [] }));
    const [one, two] = [await pdf.getPage(1), await pdf.getPage(2)];
    expect([two.rotate, two.view]).toEqual([0, [0, 0, 300, 450]]);
    expect(key === "Rotate" ? one.rotate : one.view).toEqual(value); // the original's own pages keep it
  });
});

describe("what a page loses", () => {
  const marks = annotate({ Subtype: "Text", Contents: str("note") }, { Subtype: "Stamp" });
  const setup = (doc, pages, ctx) => { marks(doc, pages, ctx); doc.getForm().createTextField("a").addToPage(pages[0], { x: 50, y: 50, width: 100, height: 20 }); };
  it("notes and stamps when it is reflowed; form fields too when it is then turned", async () => {
    const source = await pdfWith(["one", "two"], { setup });
    const moved = (await save(source, (m) => { m.pages[0] = reflow(m.pages[0]); })).notes;
    expect(moved.lostExtras).toEqual({ pages: [1], kinds: ["sticky notes", "stamps"] });
    expect(noteLines(moved).join(" ")).toContain("On page 1, the sticky notes and stamps couldn't be kept");
    expect((await save(source, (m) => { m.pages[0] = rotateModel(rotateModel(reflow(m.pages[0]))); })).notes.lostExtras).toEqual({ pages: [1], kinds: ["sticky notes", "stamps", "form fields"] });
    expect((await save(source, (m) => { m.pages[0] = adding(m.pages[0], added); })).notes.lostExtras.kinds).toEqual([]);
  });
});

describe("the eraser over a picture", () => {
  const box = [100, 100, 200, 200], setup = async (doc, [page]) => page.drawImage(await doc.embedPng(PNG), { x: box[0], y: box[1], width: 100, height: 100 });
  it("is mentioned, and only then", async () => {
    const source = await pdfWith(["one", "two"], { setup });
    const { notes } = await save(source, (m) => { m.pages[0] = adding(m.pages[0], erase([90, 150, 210, 220])); });
    expect(notes.coveredPages).toEqual([1]);
    expect(noteLines(notes)).toEqual([expect.stringMatching(/^The eraser removes text but only covers pictures and drawings: what it hides on page 1 can still be recovered/)]);
    expect((await save(source, (m) => { m.pages[0] = adding(m.pages[0], firstLine); })).notes.coveredPages).toEqual([]);
    expect((await save(await pdfWith(["one", "two"]), (m) => { m.pages[0] = adding(m.pages[0], { type: "image", src: PNG, x: 40, y: 300, w: 80, h: 80 }, { ...firstLine, id: "e", y: 320 }); })).notes.coveredPages).toEqual([1]);
  });
  it("and over text that is saved as a picture", async () => {
    const source = await pdfWith(["one", "two"]), model = await modelOf(source);
    model.pages[0] = adding(model.pages[0], { ...added, text: "\u4f60\u597d".repeat(4), y: 300 }, { ...firstLine, id: "e", x: 90, y: 295, w: 30, h: 40 });
    const { notes } = await exportPdf({ model, source, pdfjs, renderText: async () => ({ png: Uint8Array.from(Buffer.from(PNG.split(",")[1], "base64")), x: 0, y: 0, w: 160, h: 20 }) });
    expect(notes).toMatchObject({ pictureText: 1, coveredPages: [1] });
  });
});

describe("the eraser over a drawing", () => {
  /** What is drawn, before the text, on a page with three lines of it. The eraser is over the first one. */
  const covered = async (drawing, resources = {}, more = {}) => {
    const source = await pdfWith(["one", "two", "three"], { setup: async (doc, [page], ctx, font) => {
      const res = typeof resources === "function" ? await resources(ctx, font) : resources;
      page.node.set(N("Resources"), ctx.obj({ Font: { F1: font.ref, ...res.Font }, ...Object.fromEntries(Object.entries(res).filter(([k]) => k !== "Font")) }));
      page.node.set(N("Contents"), ctx.register(ctx.stream(`q ${drawing} Q BT /F1 18 Tf 0 g 50 440 Td (one) Tj 0 -40 Td (two) Tj 0 -40 Td (three) Tj ET`)));
    } });
    const { notes, text } = await save(source, (m) => { m.pages[0] = adding(m.pages[0], { ...firstLine, ...more }); });
    expect(text).toEqual(["two three"]);
    return notes.coveredPages.length > 0;
  };
  const table = (() => { let s = "0.5 w "; for (let y = 60; y <= 480; y += 20) s += `40 ${y} m 360 ${y} l S `; for (let x = 40; x <= 360; x += 40) s += `${x} 60 m ${x} 480 l S `; return s; })();
  const cells = (() => { let s = ""; for (let y = 60; y < 480; y += 20) for (let x = 40; x < 360; x += 40) s += `${x} ${y} 40 20 re S 0.9 g ${x + 0.5} ${y + 0.5} 39 19 re f `; return s; })();
  const code = (size) => { let s = ""; for (let i = 0; i < 21; i++) for (let j = 0; j < 21; j++) if ((i * 7 + j * 5 + i * j) % 3) s += `${100 + i * size} ${428 + j * size} ${size} ${size} re `; return s; };
  const bars = Array.from({ length: 40 }, (_, i) => `${100 + i * 2.5} 430 ${1 + (i % 3) * 0.4} 25 re`).join(" ");
  const shade = { ShadingType: 2, ColorSpace: "DeviceRGB", Coords: [0, 0, 400, 0], Function: { FunctionType: 2, Domain: [0, 1], C0: [1, 0, 0], C1: [0, 0, 1], N: 1 } };
  const tile = (body) => (ctx) => ({ Pattern: { P1: ctx.register(ctx.stream(body, { Type: "Pattern", PatternType: 1, PaintType: 1, TilingType: 1, BBox: [0, 0, 20, 20], XStep: 20, YStep: 20, Resources: {} })) } });
  it.each([
    ["a signature", "1 w 60 440 m 80 470 100 410 120 440 c 140 460 l S"],
    ["outlined letters", "60 435 m 70 455 l 80 435 l 76 435 l 70 447 l 64 435 l h f"],
    ["a gradient", "50 430 200 30 re W n /S1 sh", { Shading: { S1: shade } }],
    ["a gradient used as a colour", "/Pattern cs /P1 scn 50 430 200 30 re f", (ctx) => ({ Pattern: { P1: ctx.obj({ PatternType: 2, Shading: shade }) } })],
    ["a pattern with a drawing in it", "/Pattern cs /P1 scn 50 430 200 30 re f", tile("0 0 m 10 20 20 0 10 5 c f")],
    ["a QR code of squares, one by one", code(1.5).replaceAll("re", "re f")],
    ["a QR code in one path", `${code(1.5)}f`],
    ["a barcode", `${bars} f`],
    ["a barcode of lines", Array.from({ length: 40 }, (_, i) => `${1 + (i % 3) * 0.4} w ${100 + i * 2.5} 430 m ${100 + i * 2.5} 455 l S`).join(" ")],
    ["a drawing in a form", "/X1 Do", (ctx) => ({ XObject: { X1: ctx.register(ctx.stream("0 0 m 20 30 40 0 60 20 c S", { Type: "XObject", Subtype: "Form", BBox: [0, 0, 100, 40], Matrix: [1, 0, 0, 1, 60, 425] })) } })],
  ])("%s is mentioned", async (_, drawing, resources) => expect(await covered(drawing, resources)).toBe(true));
  it.each([
    ["the lines of a table", table],
    ["cells with borders and colours", cells],
    ["a coloured page", "0.9 0.95 1 rg 0 0 400 500 re f"],
    ["a coloured box with round corners", "0.9 g 48 420 m 292 420 l 296 420 300 424 300 428 c 300 460 l 300 464 296 468 292 468 c 48 468 l 44 468 40 464 40 460 c 40 428 l 40 424 44 420 48 420 c f"],
    ["a few plain boxes", "0.5 g 50 430 60 20 re f 120 430 60 20 re f 190 430 60 20 re f"],
    ["a line under the text", "1 w 50 436 m 120 436 l S"],
    ["a plain pattern", "/Pattern cs /P1 scn 50 430 200 30 re f", tile("0.9 g 0 0 20 20 re f")],
    ["a drawing somewhere else", "60 140 m 80 170 100 110 120 140 c S 200 300 m 210 330 l S"],
    ["a drawing cut off before the eraser", "0 0 400 300 re W n 60 100 m 80 470 100 410 120 440 c S"],
    ["a clip with curves", "0 0 m 0 500 l 200 600 400 600 400 500 c 400 0 l W n 0.9 g 0 0 400 500 re f"],
  ])("%s: no message", async (_, drawing, resources) => expect(await covered(drawing, resources)).toBe(false));
  it("a page with 200,000 pieces of drawing doesn't take long", async () => {
    let s = "";
    for (let i = 0; i < 2e5; i++) s += `${(i * 7) % 400} ${(i * 13) % 400} 1 1 re f `;
    const start = performance.now();
    await covered(s);
    expect(performance.now() - start).toBeLessThan(8000);
  });

  const look = (ctx, body, more) => ctx.register(ctx.stream(body, { Type: "XObject", Subtype: "Form", BBox: [0, 0, 100, 40], ...more }));
  it.each([
    ["an ink signature", "Ink", (ctx) => look(ctx, "0 0 m 20 40 60 0 100 40 c S"), [1]],
    ["a drawing in a form in a stamp", "Stamp", (ctx) => look(ctx, "/A Do", { Resources: { XObject: { A: look(ctx, "/B Do", { Resources: { XObject: { B: look(ctx, "0 0 m 50 40 l S") } } }) } } }), [1]],
    ["a button with an icon", "Widget", async (ctx, doc) => look(ctx, "q 40 0 0 40 0 0 cm /I Do Q", { Resources: { XObject: { I: (await doc.embedPng(PNG)).ref } } }), [1]],
    ["a stamp that is a plain frame", "Stamp", (ctx) => look(ctx, "0 0 1 RG 0 0 100 40 re S"), []],
  ])("partly erased: %s", async (_, kind, make, pages) => {
    const setup = async (doc, [page], ctx) => page.node.set(N("Annots"), ctx.obj([annot(ctx, { Subtype: kind, Rect: [100, 200, 200, 240], AP: { N: await make(ctx, doc) }, ...(kind === "Widget" ? { FT: "Btn", Ff: 65536, T: str("b"), MK: { TP: 1 } } : {}) })]));
    const { notes } = await save(await pdfWith(["one"], { setup }), (m) => { m.pages[0] = adding(m.pages[0], erase([90, 190, 150, 250])); });
    expect(notes.coveredPages).toEqual(pages);
  });

  it("the editor's picture of a page is wiped where that is possible, and mentioned where it isn't", async () => {
    const source = await pdfWith(["one", "two"]), png = Uint8Array.from(Buffer.from(PNG.split(",")[1], "base64")), calls = [];
    const model = async () => { const m = await modelOf(source), p = m.pages[0]; m.pages[0] = { ...reflow(adding(p, { ...firstLine, y: 290 })), bg: PNG }; return m; };
    const wipe = async (src, o) => { calls.push(o); return png; };
    expect((await exportPdf({ model: await model(), source, pdfjs, wipe })).notes.coveredPages).toEqual([]);
    expect(calls).toHaveLength(1);
    expect(calls[0].boxes.map((b) => [b.y, b.strip[0]])).toEqual([[290, 0], [250, 300]]);
    expect((await exportPdf({ model: await model(), source, pdfjs })).notes.coveredPages).toEqual([1]);
    expect((await exportPdf({ model: await model(), source, pdfjs, wipe: async () => { throw new Error("no canvas"); } })).notes.coveredPages).toEqual([1]);
  });
  it("a part of it that went to a page that was then deleted is wiped too, without any eraser", async () => {
    const source = await pdfWith(["one", "two"]), png = Uint8Array.from(Buffer.from(PNG.split(",")[1], "base64")), calls = [];
    const wipe = async (src, o) => { calls.push(o); return png; }, saved = async (more) => { const m = await modelOf(source); m.pages[0] = { ...m.pages[0], bg: PNG, ...more }; return exportPdf({ model: m, source, pdfjs, wipe }); };
    await saved({ slices: [{ sy: 0, y: 0, h: 300 }] });
    expect(calls).toMatchObject([{ keep: [[-2, 304]], boxes: [] }]);
    await saved({}); // the whole page is shown: nothing to wipe
    expect(calls).toHaveLength(1);
  });
});

it("a document counts as unchanged by what is in it, not by what was done to it", async () => {
  const model = await modelOf(await pdfWith(["one", "two"], { pages: 2 })), [a, b] = model.pages;
  expect(isUnchanged(model, 2)).toBe(true);
  expect(isUnchanged({ ...model, pages: [{ ...a, items: a.items.map((it) => ({ ...it })) }, b] }, 2)).toBe(true);
  for (const m of [{ ...model, renamed: true }, { ...model, pages: [b, a] }, { ...model, pages: [a] }, { ...model, pages: [without(a, "one"), b] }, { ...model, pages: [rotateModel(a), b] }]) expect(isUnchanged(m, 2)).toBe(false);
});
