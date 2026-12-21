// Proof that Redact PDF removes content rather than covering it. All personal data here is made up.
import { describe, it, expect, beforeAll } from "vitest";
import { PDFDocument, PDFName, PDFString, StandardFonts, rgb, degrees } from "pdf-lib";
import { inflateSync } from "node:zlib";
import { createCanvas } from "@napi-rs/canvas";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import { redactPdf, PRODUCER } from "../../src/lib/pdf/redact.js";
import { protectPdf } from "../../src/lib/pdf/qpdf.js";

// PDF.js in Node needs the standard font files to render Helvetica.
const fonts = new URL("../../node_modules/pdfjs-dist/standard_fonts/", import.meta.url).pathname;
const pdfjs = { ...pdfjsLib, getDocument: (o) => pdfjsLib.getDocument({ standardFontDataUrl: fonts, ...o }) };

const NAME = "Jane Example", NI = "JG 10 37 59 A", EMAIL = "jane.example@example.com";
const SECRETS = [NAME, NI, EMAIL, "Jane", "JG 10 37"];

const nodeCanvas = (w, h) => {
  const canvas = createCanvas(w, h);
  return { canvas, context: canvas.getContext("2d"), toJpeg: async (q) => new Uint8Array(await canvas.encode("jpeg", Math.round(q * 100))) };
};
const run = (bytes, o = {}) => redactPdf(bytes, { pdfjs, createCanvas: nodeCanvas, dpi: 100, ...o });

/** Fixture: 5 pages, every kind of place personal data can hide.
 * 0: personal details as text + a note annotation (gets redacted)
 * 1: a filled form field
 * 2: public text, a web link, a JavaScript link and an internal link
 * 3: a hidden optional-content layer holding the name
 * 4: a smaller, rotated page */
async function fixture() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.setTitle(`${NAME} CV`); doc.setAuthor(NAME); doc.setSubject(NI); doc.setKeywords([EMAIL]);
  const lines = [`Name: ${NAME}`, `NI number: ${NI}`, `Email: ${EMAIL}`];
  const p0 = doc.addPage([600, 800]);
  const boxes = lines.map((t, i) => {
    const y = 700 - i * 40;
    p0.drawText(t, { x: 50, y, size: 14, font, color: rgb(0, 0, 0) });
    return { x: 46, y: y - 5, w: font.widthOfTextAtSize(t, 14) + 8, h: 22 };
  });
  p0.drawText("Keep this line", { x: 50, y: 400, size: 14, font });
  const note = doc.context.obj({ Type: "Annot", Subtype: "Text", Rect: [400, 700, 420, 720], Contents: PDFString.of(`Call ${NAME} on ${NI}`) });
  p0.node.set(PDFName.of("Annots"), doc.context.obj([doc.context.register(note)]));

  const p1 = doc.addPage([600, 800]);
  p1.drawText("Applicant", { x: 50, y: 720, size: 14, font });
  const field = doc.getForm().createTextField("applicant");
  field.setText(NAME);
  field.addToPage(p1, { x: 50, y: 660, width: 250, height: 24 });

  const p2 = doc.addPage([600, 800]);
  p2.drawText("Public page text", { x: 50, y: 700, size: 14, font });
  const web = doc.context.obj({ Type: "Annot", Subtype: "Link", Rect: [50, 690, 200, 715], P: p0.ref, A: { S: "URI", URI: PDFString.of("https://example.org/") } });
  const js = doc.context.obj({ Type: "Annot", Subtype: "Link", Rect: [50, 600, 200, 620], A: { S: "JavaScript", JS: PDFString.of(`app.alert('${NAME}')`) } });
  const back = doc.context.obj({ Type: "Annot", Subtype: "Link", Rect: [50, 560, 200, 580], Dest: [p0.ref, PDFName.of("Fit")] });
  p2.node.set(PDFName.of("Annots"), doc.context.obj([doc.context.register(web), doc.context.register(js), doc.context.register(back)]));

  // Page 3: a layer that is OFF by default, containing the name.
  const p3 = doc.addPage([600, 800]);
  p3.drawText("Layered page", { x: 50, y: 720, size: 14, font });
  const ocg = doc.context.register(doc.context.obj({ Type: "OCG", Name: PDFString.of("Hidden notes") }));
  doc.catalog.set(PDFName.of("OCProperties"), doc.context.obj({ OCGs: [ocg], D: { Order: [ocg], OFF: [ocg] } }));
  p3.node.normalizedEntries().Resources.set(PDFName.of("Properties"), doc.context.obj({ MC0: ocg }));
  const fontKey = p3.node.normalizedEntries().Resources.lookup(PDFName.of("Font")).keys()[0].decodeText();
  const hidden = doc.context.flateStream(`/OC /MC0 BDC BT /${fontKey} 14 Tf 50 600 Td (${NAME} hidden) Tj ET EMC`);
  p3.node.addContentStream(doc.context.register(hidden));

  const p4 = doc.addPage([300, 500]);
  p4.setRotation(degrees(90));
  p4.drawText("Small rotated page", { x: 20, y: 450, size: 12, font });

  // Document-level extras.
  await doc.attach(new TextEncoder().encode(`${NAME}, ${NI}`), "notes.txt", { mimeType: "text/plain", description: `About ${NAME}` });
  doc.addJavaScript("hello", `app.alert('${NAME}')`);
  doc.catalog.set(PDFName.of("OpenAction"), doc.context.obj({ S: "JavaScript", JS: PDFString.of("app.alert('open')") }));
  const xmp = doc.context.stream(`<x:xmpmeta><dc:creator>${NAME}</dc:creator></x:xmpmeta>`, { Type: "Metadata", Subtype: "XML" });
  doc.catalog.set(PDFName.of("Metadata"), doc.context.register(xmp));
  return { bytes: await doc.save({ useObjectStreams: false }), boxes };
}

/** Every way the strings could hide in the raw file: plain, inflated streams, UTF-16, hex. */
function rawViews(bytes) {
  const latin = Buffer.from(bytes).toString("latin1");
  const views = [latin];
  const re = /stream\r?\n/g;
  let m;
  while ((m = re.exec(latin))) {
    const start = m.index + m[0].length, end = latin.indexOf("endstream", start);
    if (end < 0) break;
    try { views.push(inflateSync(Buffer.from(bytes.subarray(start, end))).toString("latin1")); } catch { /* not Flate (JPEG etc.) */ }
  }
  return views;
}
const variants = (s) => [s, Buffer.from(s, "utf16le").swap16().toString("latin1"), Buffer.from(s).toString("hex"), Buffer.from(s).toString("hex").toUpperCase()];

async function pageTexts(bytes) {
  const task = pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false });
  const d = await task.promise;
  const out = [];
  for (let i = 1; i <= d.numPages; i++) out.push((await (await d.getPage(i)).getTextContent()).items.map((x) => x.str).join(" "));
  await task.destroy();
  return out;
}

describe("redactPdf flattens every page", () => {
  let src, res, boxes;
  beforeAll(async () => {
    ({ bytes: src, boxes } = await fixture());
    // Sanity: the fixture really contains the data, as text and in the raw bytes.
    expect((await pageTexts(src))[0]).toContain(NAME);
    expect(rawViews(src).some((v) => v.includes(NAME))).toBe(true);
    res = await run(src, { redactions: [{ page: 0, rects: boxes }] });
  }, 60_000);

  it("keeps the page count and every page's displayed size", async () => {
    expect(res.pageCount).toBe(5);
    const sizes = async (b) => {
      const task = pdfjs.getDocument({ data: b.slice() });
      const d = await task.promise;
      const out = [];
      for (let i = 1; i <= d.numPages; i++) { const v = (await d.getPage(i)).getViewport({ scale: 1 }); out.push([Math.round(v.width), Math.round(v.height)]); }
      await task.destroy();
      return out;
    };
    expect(await sizes(res.bytes)).toEqual(await sizes(src));
    expect((await sizes(res.bytes))[4]).toEqual([500, 300]);
  });

  it("(a) the output has no extractable text at all", async () => {
    const t = await pageTexts(res.bytes);
    expect(t).toHaveLength(5);
    for (const p of t) expect(p.trim()).toBe("");
  });

  it("(b) the raw bytes and every inflated stream are free of the strings", () => {
    const views = rawViews(res.bytes);
    expect(views.length).toBeGreaterThan(1);
    for (const v of views) for (const s of SECRETS) for (const enc of variants(s)) expect(v.includes(enc), `found ${s}`).toBe(false);
  });

  it("(c) no metadata, attachments, scripts, layers, forms, annotations or bookmarks remain", async () => {
    const all = rawViews(res.bytes).join("\n");
    for (const key of ["/EmbeddedFiles", "/JavaScript", "/JS", "/OpenAction", "/OCProperties", "/OCG", "/AcroForm", "/Widget", "/Annots", "/Metadata", "/AF", "/FileAttachment", "/Title", "/Author", "/Subject", "/Keywords", "/Outlines", "/Font", "/Prev"]) {
      expect(all.includes(key), key).toBe(false);
    }
    const out = await PDFDocument.load(res.bytes, { updateMetadata: false });
    expect(out.getForm().getFields()).toHaveLength(0);
    expect(out.getTitle()).toBeUndefined();
    expect(out.getAuthor()).toBeUndefined();
    expect(out.getProducer()).toBe(PRODUCER);
    // Each page draws exactly one image and nothing else.
    for (const p of out.getPages()) {
      const xo = p.node.Resources().lookup(PDFName.of("XObject"));
      expect(xo.keys()).toHaveLength(1);
      expect(xo.lookup(xo.keys()[0]).dict.get(PDFName.of("Subtype"))).toBe(PDFName.of("Image"));
      expect(p.node.Resources().get(PDFName.of("Font"))).toBeUndefined();
    }
  });

  it("reports what the source had that was removed", () => {
    expect(res.removed).toMatchObject({ text: true, metadata: true, attachments: 1, formFields: 1, layers: 1 });
    expect(res.removed.javascript).toBeGreaterThanOrEqual(3);
    expect(res.removed.annotations).toBeGreaterThanOrEqual(3);
    expect(res.boxes).toBe(3);
    expect(res.decrypted).toBe(false);
  });

  it("paints solid black boxes into the page image and keeps the rest of the page visible", async () => {
    const task = pdfjs.getDocument({ data: res.bytes.slice() });
    const d = await task.promise;
    const page = await d.getPage(1);
    const vp = page.getViewport({ scale: 1 });
    const c = createCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
    const ctx = c.getContext("2d");
    await page.render({ canvas: c, canvasContext: ctx, viewport: vp }).promise;
    const px = (x, y) => [...ctx.getImageData(x, Math.round(vp.height - y), 1, 1).data.slice(0, 3)];
    for (const b of boxes) expect(Math.max(...px(Math.round(b.x + b.w / 2), Math.round(b.y + b.h / 2)))).toBeLessThan(40);
    expect(Math.min(...px(500, 200))).toBeGreaterThan(220); // white paper elsewhere
    // "Keep this line" (unredacted) is still visible as dark pixels.
    const strip = ctx.getImageData(50, Math.round(vp.height - 405), 100, 10).data;
    let dark = 0;
    for (let i = 0; i < strip.length; i += 4) if (strip[i] < 100) dark++;
    expect(dark).toBeGreaterThan(20);
    await task.destroy();
  });

  it("opens password-protected files with the right password only, and saves without one", async () => {
    const locked = await protectPdf(src, { password: "pa55 word" });
    await expect(run(locked, {})).rejects.toMatchObject({ code: "password" });
    await expect(run(locked, { password: "nope" })).rejects.toMatchObject({ code: "wrong-password" });
    const r = await run(locked, { password: "pa55 word", redactions: [{ page: 0, rects: boxes }] });
    expect(r.decrypted).toBe(true);
    expect(r.pageCount).toBe(5);
    expect(Buffer.from(r.bytes).toString("latin1")).not.toContain("/Encrypt");
    for (const v of rawViews(r.bytes)) for (const s of SECRETS) expect(v.includes(s)).toBe(false);
  }, 30_000);

  it("gives a clear error for empty, corrupt and truncated files", async () => {
    await expect(run(new Uint8Array())).rejects.toMatchObject({ code: "unreadable" });
    await expect(run(new TextEncoder().encode("not a pdf at all, just text"))).rejects.toMatchObject({ code: "unreadable" });
    await expect(run(src.slice(0, 40))).rejects.toMatchObject({ code: "unreadable" });
  });

  it("invalid boxes fail closed, negative sizes are normalised", async () => {
    for (const rects of [[{ x: NaN, y: 0, w: 10, h: 10 }], [{ x: 0, y: 0, w: 0, h: 10 }], [{ x: 0, y: 0, w: Infinity, h: 10 }], [{ x: "1", y: 0, w: 10, h: 10 }], [null], []]) {
      await expect(run(src, { redactions: [{ page: 0, rects }] })).rejects.toMatchObject({ code: "invalid" });
    }
    await expect(run(src, { redactions: [{ page: 0.5, rects: boxes }] })).rejects.toMatchObject({ code: "invalid" });
    await expect(run(src, { redactions: [{ page: 9, rects: boxes }] })).rejects.toMatchObject({ code: "invalid" });
    const flipped = boxes.map((b) => ({ x: b.x + b.w, y: b.y + b.h, w: -b.w, h: -b.h }));
    const r = await run(src, { redactions: [{ page: 0, rects: flipped }] });
    expect(r.boxes).toBe(3);
  }, 30_000);
});

describe("finding text to redact", () => {
  it("search and personal-detail finding produce boxes that redact the strings", async () => {
    const { textFromDoc, searchText, findPersonal } = await import("../../src/lib/pdf/redact-find.js");
    const { bytes } = await fixture();
    const task = pdfjs.getDocument({ data: bytes.slice() });
    const map = await textFromDoc(await task.promise);
    await task.destroy();
    const hits = searchText(map, "jane example");
    expect(hits.map((h) => h.page)).toContain(0); // page 3 also has it, in a hidden layer
    const found = findPersonal(map, { custom: [NAME] });
    expect(found.map((f) => f.value)).toEqual(expect.arrayContaining([EMAIL, NI]));
    // Whole text runs are covered, not a guessed slice of them.
    const run0 = map.pages[0].items.find((it) => it.str.includes(EMAIL));
    expect(found.find((f) => f.value === EMAIL).rects[0]).toEqual(run0.rect);
    const byPage = new Map();
    for (const h of [...hits, ...found]) byPage.set(h.page, [...(byPage.get(h.page) || []), ...h.rects]);
    const r = await run(bytes, { redactions: [...byPage].map(([page, rects]) => ({ page, rects })) });
    for (const v of rawViews(r.bytes)) for (const t of [NAME, NI, EMAIL]) expect(v.includes(t)).toBe(false);
  }, 30_000);
});
