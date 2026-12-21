// PDF to Word: upload -> .docx download with one section per page and the PDF's text.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";
import { fixture, upload, hideDoneModal } from "./helpers.js";

test.beforeEach(({ page }) => hideDoneModal(page));

// Minimal zip reader: return the named entry as text.
function zipEntry(buf, name) {
  let i = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const n = buf.readUInt16LE(i + 10);
  let p = buf.readUInt32LE(i + 16);
  for (let k = 0; k < n; k++) {
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20);
    const nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    if (buf.toString("utf8", p + 46, p + 46 + nl) === name) {
      const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
      const data = buf.subarray(start, start + csize);
      return (method === 8 ? inflateRawSync(data) : data).toString("utf8");
    }
    p += 46 + nl + el + cl;
  }
  return null;
}

test("pdf to word: convert and download docx", async ({ page }) => {
  await page.goto("/tools/pdf/pdf-to-word");
  await upload(page, fixture("sample.pdf"));
  const btn = page.getByRole("button", { name: "Download Word file" });
  await expect(btn).toBeVisible({ timeout: 30_000 });
  const [dl] = await Promise.all([page.waitForEvent("download"), btn.click()]);
  expect(dl.suggestedFilename()).toBe("sample.docx");
  const xml = zipEntry(readFileSync(await dl.path()), "word/document.xml");
  expect(xml).toContain("Fixture page 1");
  expect(xml.match(/<w:sectPr/g)).toHaveLength(2);
});

test("pdf to word: shows browser-only notice with Adobe link", async ({ page }) => {
  await page.goto("/tools/pdf/pdf-to-word");
  const note = page.locator(".p2w-note");
  await expect(note).toContainText("only in your browser");
  await expect(note.getByRole("link", { name: /Adobe Acrobat PDF to Word/ })).toHaveAttribute("href", "https://www.adobe.com/acrobat/online/pdf-to-word.html");
  await page.screenshot({ path: process.env.JCODE_SCRATCH_DIR ? `${process.env.JCODE_SCRATCH_DIR}/note.png` : "test-results/note.png" });
});
