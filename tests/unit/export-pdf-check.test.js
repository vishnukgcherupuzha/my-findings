// The exporter reads its own result back. If a changed page doesn't hold exactly the right words, it must be made again as a picture.
import { expect, it, vi } from "vitest";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { exportPdf } from "../../src/lib/pdf/exportPdf.js";
import { CSS_SCALE, runBox } from "../../src/lib/pdf/textRuns.js";
import { rawPdf } from "../fixtures/edit-samples.mjs";

const checked = vi.hoisted(() => vi.fn(async () => false));
vi.mock("../../src/lib/pdf/contentEdit.js", async (real) => ({ ...await real(), verifyPageText: checked }));

it("a page that fails the check is made again as a picture", async () => {
  const source = new Uint8Array(await rawPdf("BT /F1 12 Tf 40 250 Td (Old words) Tj ET")), pdf = await pdfjs.getDocument({ data: source.slice(), verbosity: 0 }).promise;
  const page = await pdf.getPage(1), text = await page.getTextContent(), view = page.getViewport({ scale: CSS_SCALE }), [i] = text.items;
  const o = { id: "a", oid: "a", type: "text", text: i.str, ...runBox(i, text.styles[i.fontName], view.transform, pdfjs.Util), font: "Helvetica, Arial, sans-serif", color: "#000000", opacity: 1, sx: 1 };
  for (const k of ["x", "y", "size", "tw"]) o[k] = Math.round(o[k] * 100) / 100;
  const model = { title: "T", pages: [{ id: "p", w: view.width, h: view.height, bg: "", links: [], items: [{ ...o, text: "New words" }], src: { index: 0, rot: 0, items: [o] } }] };
  const { bytes, notes } = await exportPdf({ model, source, pdfjs });
  expect(checked).toHaveBeenCalledOnce();
  expect(notes.picturePages).toEqual([1]);
  const after = await (await pdfjs.getDocument({ data: bytes, verbosity: 0 }).promise).getPage(1);
  expect((await after.getTextContent()).items.map((t) => t.str).join("")).toBe("New words");
});
