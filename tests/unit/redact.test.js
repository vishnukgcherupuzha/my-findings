// Proof that Redact PDF removes content rather than covering it. All personal data here is made up.
import { describe, it, expect, beforeAll } from "vitest";
import { PDFDocument, PDFName, PDFString, StandardFonts, rgb } from "pdf-lib";
import { inflateSync } from "node:zlib";
import { createCanvas } from "@napi-rs/canvas";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import { redactPdf, stripJpegMetadata } from "../../src/lib/pdf/redact.js";
import { protectPdf } from "../../src/lib/pdf/qpdf.js";

// PDF.js in Node needs the standard font files to render Helvetica.
const fonts = new URL("../../node_modules/pdfjs-dist/standard_fonts/", import.meta.url).pathname;
const pdfjs = { ...pdfjsLib, getDocument: (o) => pdfjsLib.getDocument({ standardFontDataUrl: fonts, ...o }) };

const NAME = "Jane Example", NI = "QQ123456C", EMAIL = "jane.example@example.com";
const SECRETS = [NAME, NI, EMAIL, "Jane", "QQ123456"];

const nodeCanvas = (w, h) => {
  const canvas = createCanvas(w, h);
  return { canvas, context: canvas.getContext("2d"), toJpeg: async (q) => new Uint8Array(await canvas.encode("jpeg", Math.round(q * 100))) };
};
const run = (bytes, o = {}) => redactPdf(bytes, { pdfjs, createCanvas: nodeCanvas, dpi: 100, ...o });

/** Fixture: 4 pages.
 * 0: personal details as text + a note annotation (gets redacted)
 * 1: a filled form field (flattened by rasterising)
 * 2: public text, a web link and a JavaScript link (kept as text)
 * 3: a hidden optional-content layer holding the name (rasterised) */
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

describe("redactPdf", () => {
  let src, res, boxes;
  beforeAll(async () => {
    ({ bytes: src, boxes } = await fixture());
    // Sanity: the fixture really contains the data.
    expect((await pageTexts(src))[0]).toContain(NAME);
    res = await run(src, { redactions: [{ page: 0, rects: boxes }] });
  }, 60_000);

  it("rasterises the redacted page, the form page and the layered page, and says why", () => {
    expect(res.pageCount).toBe(4);
    expect(res.rasterised).toEqual([0, 1, 3]);
    expect(res.reasons).toEqual({ 0: "redaction", 1: "form", 3: "layers" });
    expect(res.removed).toMatchObject({ metadata: true, attachments: 1, formFields: 1, layers: 1 });
    expect(res.removed.javascript).toBeGreaterThanOrEqual(3);
    expect(res.removed.annotations).toBeGreaterThanOrEqual(1);
  });

  it("(a) extracted text has no redacted strings, and rasterised pages have no text at all", async () => {
    const t = await pageTexts(res.bytes);
    for (const s of SECRETS) expect(t.join("\n")).not.toContain(s);
    expect(t[0].trim()).toBe("");
    expect(t[1].trim()).toBe("");
    expect(t[3].trim()).toBe("");
  });

  it("(b) the raw bytes and every inflated stream are free of the strings", () => {
    const views = rawViews(res.bytes);
    expect(views.length).toBeGreaterThan(1);
    for (const v of views) for (const s of SECRETS) for (const enc of variants(s)) expect(v.includes(enc), `found ${s}`).toBe(false);
    // Control: the same scan finds them in the source.
    expect(rawViews(src).some((v) => v.includes(NAME))).toBe(true);
  });

  it("(c) no attachments, scripts, open actions, layers, forms or metadata remain", async () => {
    const all = rawViews(res.bytes).join("\n");
    for (const key of ["/EmbeddedFiles", "/JavaScript", "/JS", "/OpenAction", "/OCProperties", "/OCG", "/AcroForm", "/Widget", "/Metadata", "/FileAttachment", "/Title", "/Author", "/Subject", "/Keywords", "/Outlines", "/Prev"]) {
      expect(all.includes(key), key).toBe(false);
    }
    const out = await PDFDocument.load(res.bytes);
    expect(out.getForm().getFields()).toHaveLength(0);
    expect(out.getTitle()).toBeUndefined();
    expect(out.getAuthor()).toBeUndefined();
  });

  it("(d) unredacted pages keep selectable text and their web link, but not internal or script links", async () => {
    const t = await pageTexts(res.bytes);
    expect(t[2]).toContain("Public page text");
    const out = await PDFDocument.load(res.bytes);
    const annots = out.getPage(2).node.Annots();
    expect(annots?.size()).toBe(1);
    const a = out.context.lookup(annots.get(0));
    expect(a.lookup(PDFName.of("A")).lookup(PDFName.of("URI")).decodeText()).toBe("https://example.org/");
    expect(a.get(PDFName.of("P"))).toBeUndefined();
  });

  it("paints solid black boxes into the page image, and leaves the rest visible", async () => {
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
    await task.destroy();
  });

  it("with forms: 'remove', the form page stays as text and the field value is gone", async () => {
    const r = await run(src, { redactions: [{ page: 0, rects: boxes }], forms: "remove" });
    expect(r.rasterised).toEqual([0, 3]);
    const t = await pageTexts(r.bytes);
    expect(t[1]).toContain("Applicant");
    for (const v of rawViews(r.bytes)) expect(v.includes(NAME)).toBe(false);
  }, 30_000);

  it("cleans the whole document even with no redactions", async () => {
    const r = await run(src, { forms: "remove" });
    expect(r.rasterised).toEqual([3]);
    const all = rawViews(r.bytes).join("\n");
    expect(all.includes("/EmbeddedFiles") || all.includes("/JavaScript") || all.includes("/Metadata")).toBe(false);
    expect((await pageTexts(r.bytes))[0]).toContain(NAME); // not redacted: still there, by design
  }, 30_000);

  it("opens password-protected files with the right password only", async () => {
    const locked = await protectPdf(src, { password: "pa55 word" });
    await expect(run(locked, {})).rejects.toMatchObject({ code: "password" });
    await expect(run(locked, { password: "nope" })).rejects.toMatchObject({ code: "wrong-password" });
    const r = await run(locked, { password: "pa55 word", redactions: [{ page: 0, rects: boxes }] });
    expect(r.rasterised).toContain(0);
    expect(Buffer.from(r.bytes).toString("latin1")).not.toContain("/Encrypt");
    for (const v of rawViews(r.bytes)) expect(v.includes(NI)).toBe(false);
  }, 30_000);

  it("rejects a page that doesn't exist", async () => {
    await expect(run(src, { redactions: [{ page: 9, rects: boxes }] })).rejects.toThrow(/doesn't exist/);
  });
});

describe("stripJpegMetadata", () => {
  it("drops EXIF and comments, keeps the rest", () => {
    const seg = (m, body) => [0xff, m, 0, body.length + 2, ...body];
    const jpg = new Uint8Array([0xff, 0xd8, ...seg(0xe0, [1, 2]), ...seg(0xe1, [...Buffer.from("Exif Jane")]), ...seg(0xfe, [7]), 0xff, 0xda, 0, 2, 9, 9, 0xff, 0xd9]);
    const out = stripJpegMetadata(jpg);
    expect(Buffer.from(out).includes("Jane")).toBe(false);
    expect([...out]).toEqual([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, 0xff, 0xda, 0, 2, 9, 9, 0xff, 0xd9]);
    const plain = new Uint8Array([1, 2, 3]);
    expect(stripJpegMetadata(plain)).toBe(plain);
  });
});
