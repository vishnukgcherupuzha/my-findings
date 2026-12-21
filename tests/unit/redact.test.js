// Proof that Redact PDF removes content rather than covering it. All personal data here is made up.
import { describe, it, expect, beforeAll } from "vitest";
import { PDFDocument, PDFName, PDFString, PDFHexString, StandardFonts, rgb } from "pdf-lib";
import { inflateSync } from "node:zlib";
import { createCanvas } from "@napi-rs/canvas";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import { redactPdf, stripJpegMetadata, cleanJpeg, safeUrl } from "../../src/lib/pdf/redact.js";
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

// ---------- Security review regressions ----------

const seg = (m, body) => [0xff, m, 0, body.length + 2, ...body];
const exifJpeg = () => new Uint8Array([0xff, 0xd8, ...seg(0xe0, [1, 2]), ...seg(0xe1, [...Buffer.from(`Exif ${NAME}`)]), 0xff, 0xda, 0, 2, 9, 9, 0xff, 0xd9]);

/** Raw-built PDF: pages 0 and 1 have NO Resources of their own and inherit them from the page tree.
 * The inherited dict holds a form XObject with the secret text. `drawOnBoth` makes page 1 draw it too. */
async function inheritedFixture({ drawOnBoth = false } = {}) {
  const doc = await PDFDocument.create();
  const font = doc.context.register(doc.context.obj({ Type: "Font", Subtype: "Type1", BaseFont: "Helvetica" }));
  const secretForm = doc.context.register(doc.context.flateStream(`BT /F1 14 Tf 0 0 Td (${NAME} ${NI}) Tj ET`, {
    Type: "XObject", Subtype: "Form", BBox: [0, 0, 400, 40], Resources: { Font: { F1: font } },
  }));
  const p0 = doc.addPage([600, 800]), p1 = doc.addPage([600, 800]);
  const pagesRoot = doc.catalog.Pages();
  pagesRoot.set(PDFName.of("Resources"), doc.context.obj({ Font: { F1: font }, XObject: { Fx: secretForm } }));
  for (const p of [p0, p1]) p.node.delete(PDFName.of("Resources"));
  p0.node.set(PDFName.of("Contents"), doc.context.register(doc.context.flateStream("q 1 0 0 1 50 700 cm /Fx Do Q")));
  p1.node.set(PDFName.of("Contents"), doc.context.register(doc.context.flateStream(`BT /F1 14 Tf 50 700 Td (Public) Tj ET${drawOnBoth ? " q 1 0 0 1 50 600 cm /Fx Do Q" : ""}`)));
  return doc.save({ useObjectStreams: false });
}

describe("redactPdf security", () => {
  const box = [{ page: 0, rects: [{ x: 40, y: 690, w: 400, h: 40 }] }];
  const clean = (bytes) => { for (const v of rawViews(bytes)) for (const t of [NAME, NI]) for (const e of variants(t)) expect(v.includes(e), t).toBe(false); };

  it("1. a kept page does not carry inherited resources that only a redacted page uses", async () => {
    const src = await inheritedFixture();
    expect(rawViews(src).some((v) => v.includes(NAME))).toBe(true);
    const r = await run(src, { redactions: box });
    expect(r.rasterised).toEqual([0]);
    clean(r.bytes);
    expect((await pageTexts(r.bytes))[1]).toContain("Public");
  });

  it("1. a kept page that draws a form also drawn on a redacted page is rasterised too", async () => {
    const r = await run(await inheritedFixture({ drawOnBoth: true }), { redactions: box });
    expect(r.reasons).toEqual({ 0: "redaction", 1: "shared" });
    clean(r.bytes);
  });

  it("2. link URIs are parsed and written as hex strings, so ) and \\ can't inject objects", async () => {
    expect(safeUrl("javascript:alert(1)")).toBe("");
    expect(safeUrl("file:///etc/passwd")).toBe("");
    expect(safeUrl("not a url")).toBe("");
    const doc = await PDFDocument.create();
    const p = doc.addPage([600, 800]);
    const evil = "https://example.org/a)>>/JS(app.alert(1))/S/JavaScript<<\\x";
    const mk = (uri) => doc.context.register(doc.context.obj({ Type: "Annot", Subtype: "Link", Rect: [0, 0, 100, 20], A: { S: "URI", URI: PDFHexString.fromText(uri) } }));
    p.node.set(PDFName.of("Annots"), doc.context.obj([mk(evil), mk("javascript:alert(1)")]));
    const r = await run(await doc.save());
    const out = await PDFDocument.load(r.bytes);
    const annots = out.getPage(0).node.Annots();
    expect(annots.size()).toBe(1);
    const a = out.context.lookup(annots.get(0));
    const act = a.lookup(PDFName.of("A"));
    expect(act.keys().map((k) => k.decodeText()).sort()).toEqual(["S", "URI"]);
    expect(act.get(PDFName.of("URI"))).toBeInstanceOf(PDFHexString);
    expect(act.lookup(PDFName.of("URI")).decodeText()).toBe(new URL(evil).href);
    expect(rawViews(r.bytes).join("\n")).not.toMatch(/\/JavaScript|\/JS\b/);
  });

  it("3. page dictionaries are rebuilt from an allowlist, and associated files are counted and removed", async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const p = doc.addPage([600, 800]);
    p.drawText("Kept", { x: 50, y: 700, size: 14, font });
    const spec = doc.context.register(doc.context.obj({ Type: "Filespec", F: PDFString.of("a.txt"), EF: { F: doc.context.register(doc.context.flateStream(`${NAME}`)) } }));
    p.node.set(PDFName.of("AF"), doc.context.obj([spec]));
    p.node.set(PDFName.of("PieceInfo"), doc.context.obj({ App: { Private: PDFString.of(NAME) } }));
    p.node.set(PDFName.of("SeparationInfo"), doc.context.obj({ DeviceColorant: PDFString.of(NI) }));
    const r = await run(await doc.save());
    expect(r.removed.attachments).toBe(1);
    const node = (await PDFDocument.load(r.bytes)).getPage(0).node;
    for (const k of node.keys().map((x) => x.decodeText())) expect(["Type", "Parent", "Resources", "Contents", "MediaBox", "CropBox", "BleedBox", "TrimBox", "ArtBox", "Rotate", "UserUnit", "Group", "Annots"]).toContain(k);
    clean(r.bytes);
    expect(rawViews(r.bytes).join("\n")).not.toContain("/AF");
  });

  it("4. EXIF is stripped from JPEGs behind a filter chain, and pages with images it can't decode are rasterised", async () => {
    const { deflateSync } = await import("node:zlib");
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const mkImg = (filter, data) => doc.context.register(doc.context.stream(data, { Type: "XObject", Subtype: "Image", Width: 1, Height: 1, ColorSpace: "DeviceGray", BitsPerComponent: 8, Filter: filter, Metadata: doc.context.register(doc.context.stream(`<x>${NAME}</x>`)) }));
    const chained = mkImg(["FlateDecode", "DCTDecode"], deflateSync(exifJpeg()));
    const smask = mkImg("DCTDecode", exifJpeg());
    doc.context.lookup(chained).dict.set(PDFName.of("SMask"), smask);
    const p0 = doc.addPage([600, 800]);
    p0.drawText("Photo page", { x: 50, y: 700, size: 14, font });
    p0.node.normalizedEntries().Resources.set(PDFName.of("XObject"), doc.context.obj({ Im1: chained }));
    p0.node.addContentStream(doc.context.register(doc.context.flateStream("q 10 0 0 10 50 500 cm /Im1 Do Q")));
    const p1 = doc.addPage([600, 800]);
    p1.node.normalizedEntries().Resources.set(PDFName.of("XObject"), doc.context.obj({ Im2: mkImg(["JBIG2Decode", "DCTDecode"], new Uint8Array([1, 2, 3])) }));
    p1.node.addContentStream(doc.context.register(doc.context.flateStream("q 10 0 0 10 50 500 cm /Im2 Do Q")));
    const src = await doc.save({ useObjectStreams: false });
    expect(rawViews(src).some((v) => v.includes(NAME))).toBe(true);
    const r = await run(src);
    expect(r.reasons).toEqual({ 1: "unsafe" });
    clean(r.bytes);
    expect((await pageTexts(r.bytes))[0]).toContain("Photo page");
  });

  it("5. invalid boxes fail closed, negative sizes are normalised", async () => {
    const { bytes: src, boxes } = await fixture();
    for (const rects of [[{ x: NaN, y: 0, w: 10, h: 10 }], [{ x: 0, y: 0, w: 0, h: 10 }], [{ x: 0, y: 0, w: Infinity, h: 10 }], [{ x: "1", y: 0, w: 10, h: 10 }], [null], []]) {
      await expect(run(src, { redactions: [{ page: 0, rects }] })).rejects.toMatchObject({ code: "invalid" });
    }
    await expect(run(src, { redactions: [{ page: 0.5, rects: boxes }] })).rejects.toMatchObject({ code: "invalid" });
    const flipped = boxes.map((b) => ({ x: b.x + b.w, y: b.y + b.h, w: -b.w, h: -b.h }));
    const r = await run(src, { redactions: [{ page: 0, rects: flipped }], forms: "remove" });
    const t = (await pageTexts(r.bytes)).join(" ");
    expect(t).not.toContain(NAME);
  }, 30_000);
});

// ---------- Second security review: prove-safe-or-rasterise ----------

/** A raw two-page PDF. `setup(doc, h)` gets helpers and returns { res0, res1, c0, c1 } (resources + content per page). */
async function rawDoc(setup) {
  const doc = await PDFDocument.create();
  const ctx = doc.context;
  const F1 = ctx.register(ctx.obj({ Type: "Font", Subtype: "Type1", BaseFont: "Helvetica" }));
  const h = {
    F1,
    form: (content, extra = {}) => ctx.register(ctx.flateStream(content, { Type: "XObject", Subtype: "Form", BBox: [0, 0, 400, 40], Resources: { Font: { F1 } }, ...extra })),
    gray: (bytes, extra = {}) => ctx.register(ctx.flateStream(bytes, { Type: "XObject", Subtype: "Image", Width: bytes.length, Height: 1, ColorSpace: "DeviceGray", BitsPerComponent: 8, ...extra })),
    raw: (bytes, dict) => ctx.register(ctx.stream(bytes, dict)),
  };
  const { res0, res1, c0, c1 } = setup(doc, h);
  const pages = [[res0, c0], [res1, c1]].map(([res, c]) => {
    const p = doc.addPage([600, 800]);
    p.node.set(PDFName.of("Resources"), ctx.obj(res));
    p.node.set(PDFName.of("Contents"), ctx.register(ctx.flateStream(c)));
    return p;
  });
  return { bytes: await doc.save({ useObjectStreams: false }), pages };
}
const TXT = (t) => `BT /F1 14 Tf 50 700 Td (${t}) Tj ET`;

describe("redactPdf: only provably safe pages stay as text", () => {
  const box = [{ page: 0, rects: [{ x: 0, y: 0, w: 600, h: 800 }] }];
  const noSecrets = (bytes) => { for (const v of rawViews(bytes)) for (const t of [NAME, NI, "Jane"]) for (const e of variants(t)) expect(v.includes(e), t).toBe(false); };

  it("1. ExtGState soft-mask groups are walked: shared with a redacted page means rasterised", async () => {
    const { bytes } = await rawDoc((doc, h) => {
      const G = h.form(TXT(NAME), { Group: { S: "Transparency" } });
      const GS0 = doc.context.obj({ Type: "ExtGState", SMask: { S: "Luminosity", G } });
      return { res0: { Font: { F1: h.F1 }, ExtGState: { GS0 } }, c0: `/GS0 gs ${TXT("x")}`, res1: { Font: { F1: h.F1 }, ExtGState: { GS0 } }, c1: `/GS0 gs ${TXT("Public")}` };
    });
    const r = await run(bytes, { redactions: box });
    expect(r.reasons).toEqual({ 0: "redaction", 1: "shared" });
    noSecrets(r.bytes);
  });

  it("1. an ExtGState with keys it doesn't know makes the page rasterised", async () => {
    const { bytes } = await rawDoc((doc, h) => ({
      res0: { Font: { F1: h.F1 } }, c0: TXT("a"),
      res1: { Font: { F1: h.F1 }, ExtGState: { GS9: { Type: "ExtGState", Private: PDFString.of(NAME) } } }, c1: `/GS9 gs ${TXT("b")}`,
    }));
    const r = await run(bytes);
    expect(r.reasons).toEqual({ 1: "unsafe" });
    expect(r.notes[1]).toMatch(/graphics state/);
    noSecrets(r.bytes);
  });

  it("2. an image drawn on both a redacted and a kept page rasterises the kept page", async () => {
    const { bytes } = await rawDoc((doc, h) => {
      const Im = h.gray(Buffer.from(`${NAME} ${NI}`));
      return { res0: { XObject: { Im } }, c0: "q 100 0 0 10 50 500 cm /Im Do Q", res1: { XObject: { Im }, Font: { F1: h.F1 } }, c1: `${TXT("Public")} q 100 0 0 10 50 500 cm /Im Do Q` };
    });
    const r = await run(bytes, { redactions: box });
    expect(r.reasons).toEqual({ 0: "redaction", 1: "shared" });
    noSecrets(r.bytes);
  });

  it("3. cleanJpeg handles fill bytes, non-ICC APP2, trailing data and broken files", () => {
    const icc = [...Buffer.from("ICC_PROFILE\0"), 1, 1];
    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xff, ...seg(0xe0, [1]), ...seg(0xe2, icc), ...seg(0xe2, [...Buffer.from(`FPXR ${NAME}`)]),
      ...seg(0xda, [0]), 5, 0xff, 0x00, 6, 0xff, 0xd0, 7, 0xff, 0xd9, ...Buffer.from(`trailer ${NI}`)]);
    const r = cleanJpeg(jpg);
    expect(r.status).toBe("stripped");
    const out = Buffer.from(r.bytes);
    expect(out.includes(NAME) || out.includes(NI)).toBe(false);
    expect(out.includes("ICC_PROFILE")).toBe(true);
    expect([...out.subarray(-2)]).toEqual([0xff, 0xd9]);
    expect(Buffer.from(r.bytes).includes(Buffer.from([5, 0xff, 0x00, 6, 0xff, 0xd0, 7]))).toBe(true); // scan data intact
    expect(cleanJpeg(new Uint8Array([0xff, 0xd8, ...seg(0xe0, [1]), 0xff, 0xd9])).status).toBe("clean");
    expect(cleanJpeg(new Uint8Array([0xff, 0xd8, ...seg(0xda, [0]), 1, 2, 3])).status).toBe("unparseable"); // no EOI
    expect(cleanJpeg(new Uint8Array([1, 2, 3])).status).toBe("unparseable");
  });

  it("3. a kept page with a JPEG that can't be parsed is rasterised", async () => {
    const { bytes } = await rawDoc((doc, h) => ({
      res0: { Font: { F1: h.F1 } }, c0: TXT("a"),
      res1: { XObject: { Im: h.raw(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0, 20, ...Buffer.from(NAME)]), { Type: "XObject", Subtype: "Image", Width: 1, Height: 1, ColorSpace: "DeviceGray", BitsPerComponent: 8, Filter: "DCTDecode" }) } },
      c1: "q 10 0 0 10 50 500 cm /Im Do Q",
    }));
    const r = await run(bytes);
    expect(r.reasons).toEqual({ 1: "unsafe" });
    noSecrets(r.bytes);
  });

  it("4. JPEG 2000 images make the page rasterised", async () => {
    const { bytes } = await rawDoc((doc, h) => ({
      res0: { Font: { F1: h.F1 } }, c0: TXT("a"),
      res1: { XObject: { Im: h.raw(Buffer.from(`jp2 xml ${NAME}`), { Type: "XObject", Subtype: "Image", Width: 1, Height: 1, Filter: "JPXDecode" }) } },
      c1: "q 10 0 0 10 50 500 cm /Im Do Q",
    }));
    const r = await run(bytes);
    expect(r.reasons).toEqual({ 1: "unsafe" });
    expect(r.notes[1]).toMatch(/JPEG 2000/);
    noSecrets(r.bytes);
  });

  it("5. optional content on nested forms is found even without OCProperties", async () => {
    const { bytes } = await rawDoc((doc, h) => {
      const ocg = doc.context.register(doc.context.obj({ Type: "OCG", Name: PDFString.of("x") }));
      const inner = h.form(`/OC /MC0 BDC ${TXT(NAME)} EMC`, { Resources: { Font: { F1: h.F1 }, Properties: { MC0: ocg } } });
      const outer = h.form("/In Do", { Resources: { XObject: { In: inner } } });
      const hiddenForm = h.form(TXT(NI), { OC: ocg });
      return { res0: { XObject: { Fo: outer } }, c0: "/Fo Do", res1: { XObject: { H: hiddenForm } }, c1: "/H Do" };
    });
    const r = await run(bytes);
    expect(r.reasons).toEqual({ 0: "layers", 1: "layers" });
  });

  it("6. everything reachable from kept pages is scrubbed of metadata, and content stream dicts are rebuilt", async () => {
    const { bytes } = await rawDoc((doc, h) => {
      const meta = h.raw(Buffer.from(`<x>${NAME}</x>`), { Type: "Metadata", Subtype: "XML" });
      const fd = doc.context.obj({ Type: "FontDescriptor", FontName: "Helvetica", Flags: 32, Metadata: meta, PieceInfo: { A: { Private: PDFString.of(NI) } } });
      const F2 = doc.context.register(doc.context.obj({ Type: "Font", Subtype: "Type1", BaseFont: "Helvetica", FontDescriptor: fd }));
      return { res0: { Font: { F1: F2 } }, c0: TXT("Kept one"), res1: { Font: { F1: F2 } }, c1: TXT("Kept two") };
    });
    const doc = await PDFDocument.load(bytes);
    const c = doc.context.lookup(doc.getPage(1).node.get(PDFName.of("Contents")));
    c.dict.set(PDFName.of("Note"), PDFString.of(NAME));
    const r = await run(await doc.save({ useObjectStreams: false }));
    expect(r.kept).toEqual([0, 1]);
    noSecrets(r.bytes);
    expect((await pageTexts(r.bytes))[1]).toContain("Kept two");
  });

  it("flattenAll rasterises every page", async () => {
    const { bytes } = await fixture();
    const r = await run(bytes, { flattenAll: true });
    expect(r.kept).toEqual([]);
    expect(r.rasterised).toEqual([0, 1, 2, 3]);
    expect((await pageTexts(r.bytes)).join("").trim()).toBe("");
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
    const r = await run(bytes, { redactions: [...byPage].map(([page, rects]) => ({ page, rects })), forms: "remove" });
    for (const v of rawViews(r.bytes)) for (const t of [NAME, NI, EMAIL]) expect(v.includes(t)).toBe(false);
  }, 30_000);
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
