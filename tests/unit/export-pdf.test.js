// The editor's Download PDF, on real files, without a browser. How it looks is compared in Chromium by hand;
// here: what is in the file, what is gone from it, and what still works.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFNumber, PDFRawStream, PDFString, StandardFonts, decodePDFRawStream } from "pdf-lib";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { rotateModel } from "../../src/components/tools/pdf-editor/rotate.js";
import { exportPdf, inspectSource } from "../../src/lib/pdf/exportPdf.js";
import { protectPdf } from "../../src/lib/pdf/qpdf.js";
import { CSS_SCALE, mergeRuns, r2, runBox } from "../../src/lib/pdf/textRuns.js";
import { samples } from "../fixtures/edit-samples.mjs";

const N = (s) => PDFName.of(s);
const fixture = (n) => new Uint8Array(readFileSync(new URL(`../fixtures/${n}`, import.meta.url)));
const PNG = `data:image/png;base64,${readFileSync(new URL("../fixtures/transparent.png", import.meta.url)).toString("base64")}`;
const JPG = `data:image/jpeg;base64,${readFileSync(new URL("../fixtures/photo-iphone-rot6.jpg", import.meta.url)).toString("base64")}`;
const open = (data) => pdfjs.getDocument({ data: new Uint8Array(data), fontExtraProperties: true, verbosity: 0 }).promise;

/** The editor's document for a file: what extractPdf and PdfEditor.jsx make of it, with a stand-in for the page pictures. */
async function modelOf(data) {
  const pdf = await open(data), pages = [];
  for (let index = 0; index < pdf.numPages; index++) {
    const page = await pdf.getPage(index + 1), text = await page.getTextContent(), view = page.getViewport({ scale: CSS_SCALE });
    const items = mergeRuns(text.items.flatMap((i) => {
      const style = text.styles[i.fontName] || {}, box = runBox(i, style, view.transform, pdfjs.Util);
      return box ? [{ ...box, text: i.str, font: `"pdf_${i.fontName}",${style.fontFamily}`, color: "#000000" }] : [];
    })).map((b, k) => ({ id: `p${index}t${k}`, oid: `p${index}t${k}`, type: "text", text: b.text, x: r2(b.x), y: r2(b.y), size: r2(b.size), tw: r2(b.tw), angle: b.angle, font: b.font, psName: "", color: b.color, sx: 1, bold: false, italic: false, underline: false, opacity: 1 }));
    for (const a of await page.getAnnotations()) {
      if (a.subtype !== "FreeText") continue;
      const [x, y] = [a.rect[0], a.rect[3]].map((v, i) => view.convertToViewportPoint(a.rect[0], a.rect[3])[i]), size = (a.defaultAppearanceData?.fontSize || 12) * CSS_SCALE;
      a.textContent.forEach((t, i) => items.push({ id: `p${index}f${i}`, oid: `p${index}f${i}`, type: "text", text: t, x: r2(x + 2 * CSS_SCALE), y: r2(y + 2 * CSS_SCALE + i * size * 1.15), size: r2(size), tw: 50, angle: 0, font: "Helvetica, Arial, sans-serif", psName: "Helvetica", color: "#000000", sx: 1, opacity: 1 }));
    }
    pages.push({ id: `p${index}`, w: r2(view.width), h: r2(view.height), bg: PNG, thumb: "", items, links: [], src: { index, rot: 0, items } });
  }
  return { title: "Test", fontCss: "", pages };
}
const change = (p, text, patch) => {
  expect(p.items.filter((it) => it.text === text)).toHaveLength(1);
  return { ...p, items: p.items.map((it) => (it.text === text ? { ...it, ...patch } : it)) };
};
const without = (p, text) => ({ ...p, items: p.items.filter((it) => it.text !== text) });
const adding = (p, ...items) => ({ ...p, items: [...p.items, ...items.map((it, i) => ({ id: `new${i}`, opacity: 1, angle: 0, ...it }))] });
const HELV = "Helvetica, Arial, sans-serif";
const words = (text, more) => ({ type: "text", text, x: 60, y: 300, size: 16, font: HELV, color: "#112233", ...more });
const twin = (p) => ({ ...p, id: `${p.id}-copy`, items: p.items.map((it) => ({ ...it, id: `${it.id}-copy` })) });

async function run(source, model, more) {
  const { bytes, notes } = await exportPdf({ model, source, pdfjs, ...more });
  const pdf = await open(bytes), text = [];
  for (let i = 1; i <= pdf.numPages; i++) text.push((await (await pdf.getPage(i)).getTextContent()).items.map((t) => t.str).join(" ").replace(/\s+/g, " ").trim());
  return { bytes, notes, pdf, text, doc: await PDFDocument.load(bytes) };
}
/** Everything in the file, unpacked: streams, strings and names. */
function unpacked(doc) {
  let out = "";
  const seen = new Set(), look = (o) => {
    if (!o || seen.has(o)) return;
    if (o instanceof PDFRawStream) { try { out += `${Buffer.from(decodePDFRawStream(o).decode()).toString("latin1")}\n`; } catch { /* a picture */ } o = o.dict; }
    if (o instanceof PDFString || o instanceof PDFHexString) { out += `${o.decodeText()}\n`; return; }
    if (o instanceof PDFDict || o instanceof PDFArray) { seen.add(o); for (const v of o instanceof PDFDict ? o.values() : o.asArray()) look(v); }
  };
  for (const [, o] of doc.context.enumerateIndirectObjects()) look(o);
  return out;
}

/** Four pages with everything that can point at a page. The words are written as plain strings, so they can be searched for. */
async function richPdf() {
  const doc = await PDFDocument.create({ updateMetadata: false }), { context: ctx } = doc, font = await doc.embedFont(StandardFonts.Helvetica);
  const ascii = (s) => `(${s})`, pages = [];
  for (let i = 0; i < 4; i++) {
    const page = doc.addPage([400, 500]);
    page.node.set(N("Resources"), ctx.obj({ Font: { F1: font.ref } }));
    page.node.set(N("Contents"), ctx.register(ctx.stream(`BT /F1 18 Tf 50 440 Td ${ascii(`Heading ${i + 1}`)} Tj 0 -40 Td ${ascii(`Secret${i + 1} words`)} Tj ET`)));
    pages.push(page);
  }
  const dest = (i) => [pages[i].ref, "Fit"], str = (s) => PDFString.of(s);
  const link = (more) => ctx.register(ctx.obj({ Type: "Annot", Subtype: "Link", Rect: [50, 300, 150, 320], Border: [0, 0, 0], ...more }));
  const note = ctx.register(ctx.stream("q 0 0 1 RG 0 0 120 40 re S Q BT /F1 12 Tf 4 24 Td (Typed one) Tj 0 -14 Td (Typed two) Tj ET", { Type: "XObject", Subtype: "Form", BBox: [0, 0, 120, 40], Resources: { Font: { F1: font.ref } } }));
  pages[0].node.set(N("Annots"), ctx.obj([
    link({ Dest: dest(1) }), link({ Dest: dest(2) }), link({ A: { S: "GoTo", D: str("third") } }), link({ A: { S: "URI", URI: str("https://example.com/") } }),
    ctx.register(ctx.obj({ Type: "Annot", Subtype: "FreeText", Rect: [200, 200, 320, 240], Contents: str("Typed one\nTyped two"), DA: str("/Helv 12 Tf 0 g"), AP: { N: note } })),
  ]));
  const form = doc.getForm(), field = (name, value, on) => { const f = form.createTextField(name); f.setText(value); for (const i of on) f.addToPage(pages[i], { x: 50, y: 100, width: 120, height: 20 }); };
  field("first", "Value one", [0]); field("third", "Value three", [2]); field("both", "Value both", [0, 2]);
  const marks = [["One", 0], ["Two", 1], ["Three", 2], ["Four", 3]].map(([t, i]) => [ctx.nextRef(), t, i]), root = ctx.nextRef(), kid = ctx.nextRef();
  marks.forEach(([ref, t, i], k) => ctx.assign(ref, ctx.obj({ Title: str(t), Parent: root, Dest: dest(i), ...(k ? { Prev: marks[k - 1][0] } : {}), ...(k < 3 ? { Next: marks[k + 1][0] } : {}), ...(k === 2 ? { First: kid, Last: kid, Count: 1 } : {}) })));
  ctx.assign(kid, ctx.obj({ Title: str("Inside three, on four"), Parent: marks[2][0], Dest: dest(3) }));
  ctx.assign(root, ctx.obj({ Type: "Outlines", First: marks[0][0], Last: marks[3][0], Count: 5 }));
  doc.catalog.set(N("Outlines"), root);
  doc.catalog.set(N("Names"), ctx.obj({ Dests: { Names: [str("fourth"), dest(3), str("third"), dest(2)] } }));
  doc.catalog.set(N("PageLabels"), ctx.obj({ Nums: [0, { S: "r" }, 2, { S: "D", St: 7 }] }));
  const elems = pages.map(() => ctx.nextRef()), tree = ctx.nextRef();
  elems.forEach((ref, i) => ctx.assign(ref, ctx.obj({ Type: "StructElem", S: "P", P: tree, Pg: pages[i].ref, K: 0, Alt: str(`Described${i + 1}`) })));
  ctx.assign(tree, ctx.obj({ Type: "StructTreeRoot", K: elems, ParentTree: { Nums: elems.flatMap((r, i) => [i, [r]]) } }));
  pages.forEach((p, i) => p.node.set(N("StructParents"), PDFNumber.of(i)));
  doc.catalog.set(N("StructTreeRoot"), tree);
  return new Uint8Array(await doc.save({ useObjectStreams: false }));
}
const rich = await richPdf();
const outline = async (pdf) => {
  const flat = async (list) => (await Promise.all((list || []).map(async (o) => [[o.title, o.dest ? await pdf.getPageIndex((typeof o.dest === "string" ? await pdf.getDestination(o.dest) : o.dest)[0]) : null], ...await flat(o.items)]))).flat();
  return flat(await pdf.getOutline());
};
const annots = async (pdf, i, type) => (await (await pdf.getPage(i + 1)).getAnnotations()).filter((a) => a.subtype === type);

describe("a file nobody changed", () => {
  it("comes back byte for byte", async () => {
    const { bytes, notes } = await exportPdf({ model: await modelOf(rich), source: rich, pdfjs });
    expect(bytes).toBe(rich);
    expect(notes).toEqual({ pictureText: 0, picturePages: [], keptWords: [], unlocked: false, signatureBroken: false });
  });
  it("keeps fields, links, bookmarks and labels when only one page gets something new", async () => {
    const model = await modelOf(rich);
    model.pages[3] = adding(model.pages[3], words("Brand new"));
    const { pdf, doc, text, notes } = await run(rich, model);
    expect(text[3]).toContain("Brand new");
    expect(text.slice(0, 3).join()).toContain("Secret1 words");
    expect(await outline(pdf)).toEqual([["One", 0], ["Two", 1], ["Three", 2], ["Inside three, on four", 3], ["Four", 3]]);
    expect(await annots(pdf, 0, "Link")).toHaveLength(4);
    expect(await annots(pdf, 0, "FreeText")).toHaveLength(1);
    expect(doc.getForm().getFields().map((f) => f.getName())).toEqual(["first", "third", "both"]);
    expect(await pdf.getPageLabels()).toEqual(["i", "ii", "7", "8"]);
    expect(notes.picturePages).toEqual([]);
  });
});

describe("pages", () => {
  it("deleting one removes all that pointed only to it", async () => {
    const model = await modelOf(rich);
    model.pages.splice(2, 1);
    const { pdf, doc, text } = await run(rich, model);
    expect(text).toHaveLength(3);
    expect(await outline(pdf)).toEqual([["One", 0], ["Two", 1], ["Three", null], ["Inside three, on four", 2], ["Four", 2]]);
    expect((await annots(pdf, 0, "Link")).map((a) => a.url ?? "page")).toEqual(["page", "https://example.com/"]);
    expect(doc.getForm().getFields().map((f) => f.getName())).toEqual(["first", "both"]);
    expect(doc.getForm().getTextField("both").acroField.getWidgets()).toHaveLength(1);
    expect([...(await pdf.getDestinations()).keys()]).toEqual(["fourth"]);
    expect(await pdf.getPageLabels()).toEqual(["i", "ii", "8"]);
    for (const gone of ["Secret3", "Value three", "Described3"]) expect(unpacked(doc)).not.toContain(gone);
    for (const kept of ["Secret1", "Secret2", "Secret4", "Value both", "Described4"]) expect(unpacked(doc)).toContain(kept);
  });
  it("move, copy, turn and insert together", async () => {
    const model = await modelOf(rich), [a, b, c, d] = model.pages;
    model.pages = [d, { id: "blank", w: 200, h: 400, bg: "", items: [], links: [] }, rotateModel(a), change(twin(a), "Secret1 words", { text: "Secret1 swords" }), c];
    const { pdf, doc, text } = await run(rich, model);
    expect(text[0]).toContain("Secret4"); expect(text[1]).toBe(""); expect(text[2]).toContain("Secret1 words"); expect(text[3]).toContain("Secret1 swords"); expect(text[4]).toContain("Secret3");
    expect(doc.getPage(1).getSize()).toEqual({ width: 150, height: 300 });
    expect(doc.getPages().map((p) => p.getRotation().angle)).toEqual([0, 0, 90, 0, 0]);
    expect(await outline(pdf)).toEqual([["One", 2], ["Three", 4], ["Inside three, on four", 0], ["Four", 0]]);
    expect(doc.getForm().getTextField("first").acroField.getWidgets()).toHaveLength(2);
    expect(await annots(pdf, 3, "Widget")).toHaveLength(2);
    expect(unpacked(doc)).not.toContain("Secret2");
    expect(b.src.index).toBe(1);
  });
  it("a turned page adds to the turn it already had", async () => {
    const source = await PDFDocument.load(rich);
    source.getPage(0).node.set(N("Rotate"), PDFNumber.of(270));
    const data = await source.save(), model = await modelOf(data);
    model.pages[0] = change(rotateModel(rotateModel(model.pages[0])), "Heading 1", { text: "Heading one" });
    const { doc, text, notes } = await run(data, model);
    expect(doc.getPage(0).getRotation().angle).toBe(90);
    expect(text[0]).toContain("Heading one");
    expect(notes.picturePages).toEqual([]);
  });
});

describe("text", () => {
  it("changed, deleted and moved words are written again and the old ones are gone", async () => {
    const model = await modelOf(rich);
    model.pages[0] = change(model.pages[0], "Secret1 words", { text: "Public words" });
    model.pages[1] = without(model.pages[1], "Secret2 words");
    const heading = model.pages[2].items[0];
    model.pages[2] = change(change(model.pages[2], "Heading 3", { x: heading.x + 100, y: heading.y + 50, bold: true }), "Secret3 words", { size: 30, text: "Large" });
    const { pdf, doc, text, notes } = await run(rich, model);
    expect(text.slice(0, 3)).toEqual([expect.stringContaining("Public words"), "Heading 2", expect.stringMatching(/Heading 3.*Large/)]);
    for (const s of ["Secret1", "Secret2", "Secret3"]) expect(unpacked(doc)).not.toContain(s);
    const moved = (await (await pdf.getPage(3)).getTextContent()).items.find((t) => t.str.includes("Heading"));
    expect(moved.transform[4]).toBeCloseTo(50 + 75, 0);
    expect(moved.transform[5]).toBeCloseTo(440 - 37.5, 0);
    expect(notes).toMatchObject({ pictureText: 0, picturePages: [] });
  });
  it("what the eraser covers is taken out, letter by letter", async () => {
    const model = await modelOf(rich), [head, line] = model.pages[1].items;
    model.pages[1] = adding(model.pages[1], { type: "rect", kind: "whiteout", fill: "#FFFFFF", x: head.x - 2, y: head.y - 2, w: head.tw + 4, h: head.size * 1.4 }, { type: "rect", kind: "whiteout", fill: "#FFFFFF", x: line.x - 2, y: line.y - 2, w: line.tw * 0.53, h: line.size * 1.4 });
    const { doc, text } = await run(rich, model);
    expect(text[1]).toBe("words");
    expect(unpacked(doc)).not.toMatch(/Heading 2|Secret2/);
  });
  it("the eraser also works on moved, retyped and new words, and on pages that become a picture", async () => {
    const half = (it, w = it.tw * 0.53) => ({ type: "rect", kind: "whiteout", fill: "#FFFFFF", x: it.x - 2, y: it.y - 2, w, h: it.size * 1.4 });
    const model = await modelOf(rich), [, line] = model.pages[0].items, down = { ...line, y: line.y + 60 };
    model.pages[0] = adding({ ...model.pages[0], items: [model.pages[0].items[0], down] }, half(down));
    model.pages[1] = adding(change(model.pages[1], "Secret2 words", { text: "Hidden2 words" }), half(model.pages[1].items[1], model.pages[1].items[1].tw * 0.57));
    const fresh = words("Private words"), p = model.pages[2];
    model.pages[2] = adding(p, fresh, half(fresh, 58));
    model.pages[3] = { ...adding(model.pages[3], half(model.pages[3].items[1])), slices: [{ sy: 0, y: 0, h: 300 }, { sy: 300, y: 310, h: p.h - 310 }] };
    const { doc, text, notes } = await run(rich, model);
    expect(notes.picturePages).toEqual([4]);
    expect(text[0]).toMatch(/^Heading 1 words$/);
    expect(text[1]).toMatch(/^Heading 2 words$/);
    expect(text[2]).toMatch(/^Heading 3 Secret3 words\W*words$/);
    expect(text[3]).toMatch(/^Heading 4 words$/);
    expect(unpacked(doc)).not.toMatch(/Secret[124]|Hidden|Private/);
  });
  it("text covered by a box that was sent to the back is drawn on top of it", async () => {
    const model = await modelOf(rich);
    model.pages[0] = { ...model.pages[0], items: [{ id: "box", type: "rect", x: 0, y: 0, w: 400, h: 200, fill: "#ff0000", opacity: 1 }, ...model.pages[0].items] };
    const { pdf, text } = await run(rich, model);
    expect(text[0]).toContain("Secret1 words");
    const { fnArray, argsArray } = await (await pdf.getPage(1)).getOperatorList(), last = (f) => fnArray.lastIndexOf(f);
    expect(fnArray.findIndex((f, i) => f === pdfjs.OPS.constructPath && argsArray[i])).toBeLessThan(last(pdfjs.OPS.showText));
  });
  it("a typed-on note with a changed line becomes part of the page and keeps its frame", async () => {
    const model = await modelOf(rich);
    model.pages[0] = change(model.pages[0], "Typed one", { text: "Retyped" });
    const { pdf, doc, text } = await run(rich, model);
    expect(await annots(pdf, 0, "FreeText")).toEqual([]);
    expect(text[0]).toMatch(/Retyped.*Typed two/);
    expect(unpacked(doc)).not.toContain("Typed one");
    expect(unpacked(doc)).toContain("0 0 1 RG 0 0 120 40 re S");
  });
  it("says where removed words may still be", async () => {
    const source = await PDFDocument.load(rich, { updateMetadata: false });
    source.setTitle("About Secret1");
    const data = await source.save(), model = await modelOf(data);
    model.pages[0] = without(model.pages[0], "Secret1 words");
    expect((await run(data, model)).notes.keptWords).toEqual([]); // "secret1 words" isn't in the title, only half of it
    model.pages[0] = change({ ...model.pages[0], items: model.pages[0].src.items }, "Secret1 words", { text: "words" });
    expect((await run(data, model)).notes.keptWords).toEqual(["title"]);
  });
  it("a new name becomes the title everywhere it is kept, and nothing else changes it", async () => {
    const source = await PDFDocument.load(rich, { updateMetadata: false }), { context: ctx } = source;
    source.setTitle("Secret1 report");
    source.catalog.set(N("Metadata"), ctx.register(ctx.stream('<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="r"><rdf:Description><dc:title><rdf:Alt><rdf:li xml:lang="x-default">Secret1 report</rdf:li></rdf:Alt></dc:title><dc:creator><rdf:Seq><rdf:li>Ann</rdf:li></rdf:Seq></dc:creator></rdf:Description></rdf:RDF></x:xmpmeta>', { Type: "Metadata", Subtype: "XML" })));
    const data = new Uint8Array(await source.save()), model = await modelOf(data);
    model.pages[0] = change(model.pages[0], "Secret1 words", { text: "words" });
    const kept = await run(data, model);
    expect(kept.doc.getTitle()).toBe("Secret1 report");
    expect(kept.notes.keptWords).toEqual(["title"]);
    const { doc, notes } = await run(data, { ...model, title: "Tea & <cake>", renamed: true });
    expect(doc.getTitle()).toBe("Tea & <cake>");
    expect(unpacked(doc)).toContain('<rdf:li xml:lang="x-default">Tea &amp; &lt;cake&gt;</rdf:li>');
    expect(unpacked(doc)).toContain("<rdf:li>Ann</rdf:li>");
    expect(unpacked(doc)).not.toContain("Secret1");
    expect(notes.keptWords).toEqual([]);
    const only = await run(data, { ...await modelOf(data), title: "Renamed only", renamed: true });
    expect(only.doc.getTitle()).toBe("Renamed only");
  });
  it("letters no font has become a picture that can still be searched", async () => {
    const model = await modelOf(rich), drawn = [];
    model.pages[0] = adding(model.pages[0], words("മലയാളം വാക്ക്"));
    const renderText = async (item) => { drawn.push(item.text); return { png: Uint8Array.from(Buffer.from(PNG.split(",")[1], "base64")), x: 0, y: 0, w: 100, h: 20 }; };
    const { text, notes } = await run(rich, model, { renderText });
    expect(drawn).toEqual(["മലയാളം വാക്ക്"]);
    expect(notes.pictureText).toBe(1);
    expect(text[0]).toContain("മലയാളം വാക്ക്");
  });
});

describe("pages that can't be changed safely", () => {
  it("use the editor's picture, with the words drawn on it", async () => {
    // The same line drawn twice in one place: which one the user changed can't be known.
    const source = new Uint8Array(await samples["hand-duplicate"]()), model = await modelOf(source), [first] = model.pages[0].items;
    model.pages[0] = { ...model.pages[0], items: model.pages[0].items.map((it) => (it === first ? { ...it, text: "Changed" } : it)) };
    const { doc, notes, text } = await run(source, model);
    expect(notes.picturePages).toEqual([1]);
    expect(text[0]).toContain("Changed");
    expect(doc.getPage(0).node.Resources().lookup(N("XObject")).keys()).toHaveLength(1);
  });
  it("reflowed pages keep their fields, moved along with the page", async () => {
    const model = await modelOf(rich), p = model.pages[0];
    model.pages[0] = { ...p, slices: [{ sy: 0, y: 0, h: 300 }, { fill: PNG, y: 300, h: 40, by: "x" }, { sy: 300, y: 340, h: p.h - 340 }], links: [{ url: "https://example.com/", x: 10, y: 10, w: 50, h: 10 }] };
    const { pdf, doc, text, notes } = await run(rich, model);
    expect(notes.picturePages).toEqual([1]);
    expect(text[0]).toContain("Secret1 words");
    const [field] = await annots(pdf, 0, "Widget");
    expect(field.rect[1]).toBeCloseTo(99.5 - 30, 0); // 40 px down is 30 points
    expect((await annots(pdf, 0, "Link")).filter((a) => a.url)).toHaveLength(1);
    expect(doc.getForm().getTextField("first").getText()).toBe("Value one");
  });
});

describe("other kinds of file", () => {
  it("without an original, everything comes from the model", async () => {
    const items = [
      { type: "image", src: JPG, x: 0, y: 0, w: 300, h: 400, crop: { l: 0.1, r: 0.1 } }, { type: "image", src: PNG, x: 10, y: 10, w: 50, h: 50, opacity: 0.5 },
      { type: "table", x: 20, y: 200, size: 12, font: HELV, color: "#000", cols: [100, 100], cells: [["Name", "Price"], ["Tea", "€3"]], header: true, strokeWidth: 1, pad: 6 },
      { type: "rect", x: 5, y: 5, w: 90, h: 20, fill: "#F6E94B", blend: "multiply", radius: 2 }, words("Wrapped text in a narrow box", { w: 90, align: "center" }), { ...words("Hidden"), hidden: true },
    ].map((it, i) => ({ id: `i${i}`, opacity: 1, angle: 0, ...it }));
    const { text, notes, doc, pdf } = await run(null, { title: "Photos", pages: [{ id: "a", w: 300, h: 400, bg: "", items, links: [{ url: "https://example.com/a(b)?q=é", x: 0, y: 0, w: 10, h: 10 }] }] });
    expect(text[0]).toBe("Name Price Tea €3 Wrapped text in a narrow box");
    expect(notes).toEqual({ pictureText: 0, picturePages: [], keptWords: [], unlocked: false, signatureBroken: false });
    expect(doc.getTitle()).toBe("Photos");
    expect(doc.getPage(0).getSize()).toEqual({ width: 225, height: 300 });
    expect((await annots(pdf, 0, "Link"))[0].url).toBe("https://example.com/a(b)?q=%C3%A9");
  });
  it("a locked file needs its password and comes out unlocked", async () => {
    const locked = await protectPdf(rich, { password: "tea" });
    await expect(inspectSource(locked, "wrong")).rejects.toMatchObject({ code: "wrong-password" });
    expect(await inspectSource(locked, "tea")).toEqual({ encrypted: true, signed: false });
    const model = await modelOf(rich);
    model.pages[0] = change(model.pages[0], "Heading 1", { text: "Title 1" });
    const { text, notes } = await run(locked, model, { password: "tea" });
    expect(text[0]).toContain("Title 1");
    expect(notes.unlocked).toBe(true);
  });
  it("a real signature stays valid in an unchanged file; otherwise it is reported and its data taken out", async () => {
    const data = fixture("signed.pdf"), model = await modelOf(data);
    expect(await inspectSource(data)).toEqual({ encrypted: false, signed: true });
    const same = await exportPdf({ model, source: data, pdfjs });
    expect(same.bytes).toBe(data);
    expect(same.notes.signatureBroken).toBe(false);
    model.pages[0] = adding(model.pages[0], words("More"));
    const { bytes, doc, notes, text } = await run(data, model);
    expect(notes.signatureBroken).toBe(true);
    expect(text[0]).toContain("Signed by a test");
    expect(unpacked(doc)).not.toContain("ByteRange");
    expect(await inspectSource(bytes)).toEqual({ encrypted: false, signed: false });
    expect(doc.getForm().getFields().map((f) => f.getName())).toEqual(["Signature"]);
  });
  it("a long file with changes all through it is quick", async () => {
    const source = fixture("long-220.pdf"), model = await modelOf(source);
    model.pages = model.pages.map((p, i) => (i % 2 ? p : change(p, p.items.at(-1).text, { y: p.items.at(-1).y + 20 })));
    const at = performance.now(), { bytes } = await exportPdf({ model, source, pdfjs });
    expect(performance.now() - at).toBeLessThan(20_000);
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(220);
  }, 60_000);
});
