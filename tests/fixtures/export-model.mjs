// What the editor makes of a PDF, for tests that run without a browser.
import { readFileSync } from "node:fs";
import { PDFArray, PDFDict, PDFHexString, PDFRawStream, PDFString, decodePDFRawStream } from "pdf-lib";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { CSS_SCALE, mergeRuns, r2, runBox } from "../../src/lib/pdf/textRuns.js";

export const PNG = `data:image/png;base64,${readFileSync(new URL("./transparent.png", import.meta.url)).toString("base64")}`;
export const open = (data) => pdfjs.getDocument({ data: new Uint8Array(data), fontExtraProperties: true, verbosity: 0 }).promise;

/** The editor's document for a file: what extractPdf and PdfEditor.jsx make of it, with a stand-in for the page pictures. */
export async function modelOf(data) {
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
/** Everything in the file, unpacked: streams, strings and names. */
export function unpacked(doc) {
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
