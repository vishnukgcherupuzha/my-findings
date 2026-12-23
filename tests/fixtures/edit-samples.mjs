// Small hand-written PDFs that use the less common ways of drawing text. Used by the content edit tests.
import { PDFDocument, PDFName, StandardFonts, degrees } from "pdf-lib";

const F = PDFName.of("Font"), X = PDFName.of("XObject");

/** One page (or more) from raw content. `setup(doc, page, i)` can add resources. */
export async function rawPdf(contents, { setup, pages = 1, size = [400, 300] } = {}) {
  const doc = await PDFDocument.create();
  const helv = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.TimesRomanBold);
  for (let i = 0; i < pages; i++) {
    const page = doc.addPage(size);
    page.node.set(PDFName.of("Resources"), doc.context.obj({ Font: { F1: helv.ref, F2: bold.ref } }));
    const streams = [contents].flat().map((c) => doc.context.register(doc.context.flateStream(c)));
    page.node.set(PDFName.of("Contents"), streams.length > 1 ? doc.context.obj(streams) : streams[0]);
    setup?.(doc, page, i);
  }
  return doc.save();
}

function form(doc, content, resources) {
  return doc.context.register(doc.context.flateStream(content, { Type: "XObject", Subtype: "Form", BBox: [0, 0, 400, 300], ...(resources ? { Resources: resources } : {}) }));
}
const addForms = (doc, page, forms) => page.node.Resources().set(X, doc.context.obj(forms));
const fonts = (page) => page.node.Resources().get(F);

export const samples = {
  "hand-quotes": () => rawPdf(`BT /F1 14 Tf 18 TL 40 250 Td (First quoted line) Tj (Second quoted line) ' 3 1 (Third quoted line) " (Fourth quoted line) ' T* [(Fifth) -300 (quoted) -300 (line)] TJ ET`),
  "hand-sameline": () => rawPdf(`BT /F1 12 Tf 40 250 Td (Alpha ) Tj /F2 12 Tf (Bravo ) Tj /F1 12 Tf (Charlie) Tj 0 -20 Td 0.5 Tc 2 Tw 90 Tz (Delta echo ) Tj 1 0 0 rg (foxtrot golf) Tj 0 g 3 Ts (raised) Tj 0 Ts (after) Tj ET 20 20 100 5 re f`),
  "hand-split": () => rawPdf(["q BT /F1 12 Tf 40 250 Td", "(Split across streams) Tj 0 -20 Td", "(Second in split) Tj ET Q 0 0 1 rg", "BT /F2 16 Tf 40 180 Td (Blue heading) Tj ET"]),
  "hand-inlineimage": () => rawPdf(`BT /F1 12 Tf 40 250 Td (Before the image) Tj ET q 40 0 0 40 40 180 cm BI /W 4 /H 4 /BPC 8 /CS /G ID \x01\xff EI \x02\xf0(\x80\x90[\xa0<<\xb0 EI Q BT /F1 12 Tf 40 150 Td (After the image) Tj ET`),
  "hand-escapes": () => rawPdf(String.raw`BT/F1 12 Tf 40 250 Td(Brackets \(nested (pair)\) and \\ slash)Tj 0 -20 Td(Octal \101\102\103 text)Tj 0 -20 Td<48657820737472696e67>Tj 0 -20 Td(Line\
 continued)Tj ET % comment (Not text) Tj
BT /F1 12 Tf 40 100 Td (Last line)Tj ET`),
  "hand-form-shared": () => rawPdf(`BT /F1 12 Tf 40 250 Td (Page body text) Tj ET /Fm0 Do q 1 0 0 1 0 -60 cm /Fm0 Do Q`, { pages: 2, setup(doc, page) {
    doc.shared ??= form(doc, "BT /F1 12 Tf 40 200 Td (Shared letterhead) Tj 0 -16 Td (Company address) Tj ET", doc.context.obj({ Font: fonts(page) }));
    addForms(doc, page, { Fm0: doc.shared });
  } }),
  "hand-form-nested": () => rawPdf(`q /Outer Do Q BT /F1 12 Tf 40 250 Td (Outside the form) Tj ET`, { setup(doc, page) {
    const inner = form(doc, "BT /F1 12 Tf 40 200 Td (Nested form text) Tj 0 -16 Td (Nested second line) Tj ET"); // no Resources of its own
    addForms(doc, page, { Outer: form(doc, "0.5 g /Inner Do", doc.context.obj({ Font: fonts(page), XObject: { Inner: inner } })) });
  } }),
  "hand-invisible": () => rawPdf(`BT /F1 12 Tf 3 Tr 40 250 Td (Recognised words) Tj 0 -20 Td (Another hidden line) Tj ET`),
  "hand-clip": () => rawPdf(`q BT /F2 40 Tf 7 Tr 40 200 Td (CLIPPED) Tj ET 1 0 0 rg 0 0 400 300 re f Q BT 0 Tr /F1 12 Tf 40 100 Td (Normal words) Tj ET`),
  "hand-actualtext": () => rawPdf(`BT /F1 12 Tf 40 250 Td /Span <</ActualText (Spoken words)>> BDC (Drawn words) Tj EMC 0 -20 Td /Span <</ActualText (Half and other)>> BDC (Half) Tj 0 -20 Td (and other) Tj EMC ET`),
  "hand-duplicate": () => rawPdf(`BT /F1 12 Tf 40 250 Td (Twice drawn) Tj ET BT /F1 12 Tf 40 250 Td (Twice drawn) Tj ET BT /F1 12 Tf 40 200 Td (Shadow line) Tj ET BT /F1 12 Tf 40.4 199.6 Td (Shadow line) Tj ET`),
  "hand-rotated": () => rawPdf(`BT /F1 12 Tf 60 250 Td (Upright words) Tj 0.866 0.5 -0.5 0.866 120 80 Tm (Tilted words here) Tj 0 1 -1 0 300 60 Tm (Sideways words) Tj ET`, { setup(doc, page) { page.setRotation(degrees(90)); page.setCropBox(20, 10, 360, 280); } }),
  "hand-gsfont": () => rawPdf(`/G1 gs BT 40 250 Td (Font from state) Tj ET q /G1 gs Q BT /F2 20 Tf 40 200 Td (Set by operator) Tj ET`, { setup(doc, page) {
    page.node.Resources().set(PDFName.of("ExtGState"), doc.context.obj({ G1: { Type: "ExtGState", Font: [page.node.Resources().lookup(F).get(PDFName.of("F1")), 15] } }));
  } }),
  "hand-type3": () => rawPdf(`BT /T3 20 Tf 40 250 Td (abab) Tj 0 -30 Td (ba) Tj ET BT /F1 12 Tf 40 100 Td (Beside bitmap glyphs) Tj ET`, { setup(doc, page) {
    const glyph = (c) => doc.context.register(doc.context.flateStream(c));
    page.node.Resources().lookup(F).set(PDFName.of("T3"), doc.context.obj({
      Type: "Font", Subtype: "Type3", FontBBox: [0, 0, 750, 750], FontMatrix: [0.001, 0, 0, 0.001, 0, 0], FirstChar: 97, LastChar: 98, Widths: [1000, 800],
      Encoding: { Type: "Encoding", Differences: [97, "a", "b"] }, CharProcs: { a: glyph("1000 0 0 0 750 750 d1 0 0 750 750 re f"), b: glyph("800 0 0 0 750 750 d1 0 0 m 375 750 l 750 0 l f") }, Resources: {},
    }));
  } }),
  "hand-softmask": () => rawPdf(`BT /F1 12 Tf 40 250 Td (Plain words) Tj ET q /M gs 1 0 0 rg 40 190 200 40 re f Q BT /F1 20 Tf 0 0 0 0 k 40 200 Td (Gradient words) Tj ET`, { setup(doc, page) {
    const G = doc.context.register(doc.context.flateStream("1 g BT /F1 20 Tf 40 200 Td (Gradient words) Tj ET", { Type: "XObject", Subtype: "Form", BBox: [0, 0, 400, 300], Group: { S: "Transparency", CS: "DeviceGray" }, Resources: doc.context.obj({ Font: fonts(page) }) }));
    page.node.Resources().set(PDFName.of("ExtGState"), doc.context.obj({ M: { Type: "ExtGState", SMask: { Type: "Mask", S: "Luminosity", G } } }));
  } }),
  "hand-oddletter": () => rawPdf(`BT /F1 12 Tf 40 250 Td 6 Tc (S) Tj 14 0 Td 0 Tc (mall caps style) Tj 0 -20 Td (Next line) Tj ET`),
  "hand-tabbed": () => rawPdf(`BT /F1 11 Tf 40 250 Td 14 TL [(Name) -4000 (City) -4000 (Amount)] TJ T* [(Ada) -4600 (London) -2900 (120.50)] TJ T* 1.5 Tw 0.3 Tc [(Grace Hop) 20 (per) -900 (New York) -1700 (310.00)] TJ T* (Then a Tj ) Tj (with more ) Tj 120 Tz (stretched ) Tj /F2 11 Tf (and bold) Tj ET`),
};
