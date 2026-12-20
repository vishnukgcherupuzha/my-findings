// Builds the PDF fixtures used by the Merge, Split and Organise tests. Run: node tests/fixtures/make-pdf-fixtures.mjs
// Output is committed, so tests don't need to run this. locked.pdf (password "secret") already exists.
import { writeFileSync, readFileSync } from "node:fs";
import { PDFDocument, PDFName, PDFNumber, PDFString, StandardFonts, degrees, rgb } from "pdf-lib";

const dir = new URL("./", import.meta.url);
const save = async (name, doc) => writeFileSync(new URL(name, dir), await doc.save());

async function labelled(sizes, { rotate = {} } = {}) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  sizes.forEach((size, i) => {
    const p = doc.addPage(size);
    const { width, height } = p.getSize();
    p.drawRectangle({ x: 12, y: 12, width: width - 24, height: height - 24, borderColor: rgb(0.2, 0.4, 0.2), borderWidth: 3 });
    p.drawText(`Page ${i + 1}`, { x: 40, y: height - 90, size: Math.min(64, width / 6), font });
    p.drawText("TOP", { x: width / 2 - 30, y: height - 40, size: 24, font, color: rgb(0.8, 0.1, 0.1) });
    if (rotate[i]) p.setRotation(degrees(rotate[i]));
  });
  return doc;
}

const A4 = [595.28, 841.89], A4L = [841.89, 595.28], LETTER = [612, 792], A5 = [419.53, 595.28];

await save("one-page.pdf", await labelled([A4]));
await save("long-220.pdf", await labelled(Array.from({ length: 220 }, () => A4)));
await save("mixed.pdf", await labelled([A4, A4L, LETTER, A5, A4], { rotate: { 4: 90 } }));

// Scanned: every page is just a photo, no text layer.
{
  const doc = await PDFDocument.create();
  const jpg = await doc.embedPng(readFileSync(new URL("photo.png", dir)));
  for (let i = 0; i < 3; i++) {
    const p = doc.addPage(A4);
    const s = Math.min((A4[0] - 40) / jpg.width, (A4[1] - 40) / jpg.height);
    p.drawImage(jpg, { x: 20, y: A4[1] - 20 - jpg.height * s, width: jpg.width * s, height: jpg.height * s });
  }
  await save("scanned.pdf", doc);
}

// Form fields and a bookmark.
{
  const doc = await labelled([A4, A4]);
  const form = doc.getForm();
  const name = form.createTextField("name");
  name.setText("Ada Lovelace");
  name.addToPage(doc.getPage(0), { x: 40, y: 600, width: 300, height: 30 });
  form.createCheckBox("agree").addToPage(doc.getPage(1), { x: 40, y: 600, width: 20, height: 20 });
  const ctx = doc.context;
  const outlines = ctx.obj({ Type: "Outlines", Count: PDFNumber.of(1) });
  const outRef = ctx.register(outlines);
  const item = ctx.register(ctx.obj({ Title: PDFString.of("Second page"), Parent: outRef, Dest: [doc.getPage(1).ref, PDFName.of("Fit")] }));
  outlines.set(PDFName.of("First"), item); outlines.set(PDFName.of("Last"), item);
  doc.catalog.set(PDFName.of("Outlines"), outRef);
  await save("form.pdf", doc);
}
console.log("PDF fixtures written");

// Table form with a header and a coloured footer strip, for the PDF editor's table reflow.
{
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const p = doc.addPage(A4);
  const [W, H] = A4;
  p.drawText("Patient Care Record", { x: 40, y: H - 50, size: 18, font: bold });
  p.drawRectangle({ x: 40, y: H - 62, width: W - 80, height: 1.5, color: rgb(0.1, 0.3, 0.6) });
  // 3 x 3 table, rows 70pt tall
  const cols = [40, 200, 380, W - 40], top = H - 110, rh = 70;
  p.drawRectangle({ x: 40, y: top - 22, width: W - 80, height: 22, color: rgb(0.87, 0.9, 0.83) });
  for (let r = 0; r <= 3; r++) p.drawLine({ start: { x: 40, y: top - 22 - r * rh }, end: { x: W - 40, y: top - 22 - r * rh }, thickness: 1 });
  p.drawLine({ start: { x: 40, y: top }, end: { x: W - 40, y: top }, thickness: 1 });
  for (const x of cols) p.drawLine({ start: { x, y: top }, end: { x, y: top - 22 - 3 * rh }, thickness: 1 });
  ["Date", "Notes", "Signed"].forEach((t, i) => p.drawText(t, { x: cols[i] + 6, y: top - 16, size: 11, font: bold }));
  const below = top - 22 - 3 * rh - 40;
  p.drawText("Section 2: Discharge summary", { x: 40, y: below, size: 14, font: bold });
  p.drawRectangle({ x: 40, y: below - 150, width: W - 80, height: 130, borderColor: rgb(0, 0, 0), borderWidth: 1 });
  p.drawText("Reviewed by:", { x: 46, y: below - 40, size: 11, font });
  p.drawText("Final line above the footer", { x: 40, y: 120, size: 11, font });
  // footer: three coloured chevrons and a logo box
  p.drawRectangle({ x: 0, y: 30, width: 150, height: 26, color: rgb(0.35, 0.65, 0.9) });
  p.drawRectangle({ x: 150, y: 30, width: 150, height: 26, color: rgb(0.2, 0.55, 0.35) });
  p.drawRectangle({ x: 300, y: 30, width: 150, height: 26, color: rgb(0.55, 0.15, 0.4) });
  p.drawRectangle({ x: W - 110, y: 50, width: 70, height: 26, color: rgb(0.1, 0.35, 0.75) });
  p.drawText("Health Trust", { x: W - 130, y: 34, size: 12, font: bold });
  await save("table-footer.pdf", doc);
}
