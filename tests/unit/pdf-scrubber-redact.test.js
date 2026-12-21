// The PDF scrubber's boxes (textmap, view-relative) must land on the text when painted by Redact PDF (user space),
// also on pages whose CropBox/MediaBox does not start at 0,0. Made-up data only.
import { describe, it, expect } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { createCanvas } from "@napi-rs/canvas";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import { loadPdfText, rectsFor, toUserSpace } from "../../src/lib/pdf/textmap.js";
import { redactPdf } from "../../src/lib/pdf/redact.js";

const fonts = new URL("../../node_modules/pdfjs-dist/standard_fonts/", import.meta.url).pathname;
const pdfjs = { ...pdfjsLib, getDocument: (o) => pdfjsLib.getDocument({ standardFontDataUrl: fonts, verbosity: 0, ...o }) };
const open = async (data, password) => {
  const task = pdfjs.getDocument({ data: new Uint8Array(data).slice(), password, isEvalSupported: false });
  return { pdf: await task.promise, close: () => task.destroy() };
};
const nodeCanvas = (w, h) => {
  const canvas = createCanvas(w, h);
  return { canvas, context: canvas.getContext("2d"), toJpeg: async (q) => new Uint8Array(await canvas.encode("jpeg", Math.round(q * 100))) };
};
const EMAIL = "jane.doe@example.com";

async function offsetPdf() {
  const d = await PDFDocument.create();
  const font = await d.embedFont(StandardFonts.Helvetica);
  const p = d.addPage([400, 300]);
  p.setMediaBox(150, 120, 400, 300); // visible area starts at (150, 120), not 0,0
  p.drawText(`Contact ${EMAIL} today`, { x: 180, y: 320, size: 14, font });
  return d.save();
}

describe("PDF scrubber boxes in Redact PDF", () => {
  it("cover the match on a page whose view box does not start at 0,0", async () => {
    const bytes = await offsetPdf();
    const { pages: [p] } = await loadPdfText(bytes, { open });
    const start = p.text.indexOf(EMAIL);
    expect(start).toBeGreaterThanOrEqual(0);
    const { pdf, close } = await open(bytes);
    const redactions = await toUserSpace(pdf, [{ page: 0, rects: rectsFor(p, start, start + EMAIL.length) }]);
    await close();
    const res = await redactPdf(bytes, { redactions, pdfjs, createCanvas: nodeCanvas, dpi: 100 });

    // Render the output and check the email's position (user space 180+, 320 → view-relative 30+, 200) is black.
    const task = pdfjs.getDocument({ data: res.bytes.slice() });
    const page = await (await task.promise).getPage(1);
    const vp = page.getViewport({ scale: 1 });
    const c = createCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
    const ctx = c.getContext("2d");
    await page.render({ canvas: c, canvasContext: ctx, viewport: vp }).promise;
    const strip = ctx.getImageData(90, Math.round(vp.height - 205), 120, 6).data; // across the email's middle
    let light = 0;
    for (let i = 0; i < strip.length; i += 4) if (strip[i] > 80) light++;
    expect(light).toBe(0);
    await task.destroy();
  });

  it("leaves rects unchanged on pages that start at 0,0", async () => {
    const d = await PDFDocument.create(); d.addPage([200, 200]);
    const { pdf, close } = await open(await d.save());
    const out = await toUserSpace(pdf, [{ page: 0, rects: [{ x: 10, y: 20, w: 30, h: 40 }] }]);
    await close();
    expect(out[0].rects[0]).toEqual({ x: 10, y: 20, w: 30, h: 40 });
  });
});
