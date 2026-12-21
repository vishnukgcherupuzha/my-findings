// Page numbers and Watermark: drop a PDF, download a stamped PDF.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";

async function pdfFile(n = 2) {
  const d = await PDFDocument.create();
  for (let i = 0; i < n; i++) d.addPage([595, 842]);
  return { name: "sample.pdf", mimeType: "application/pdf", buffer: Buffer.from(await d.save()) };
}

for (const [slug, button, suffix] of [["add-page-numbers", "Add page numbers and download", "numbered"], ["watermark-pdf", "Add watermark and download", "watermarked"]]) {
  test(`${slug} downloads a stamped PDF`, async ({ page }) => {
    await page.goto(`/tools/pdf/${slug}`);
    await page.locator('input[type="file"]').setInputFiles(await pdfFile(2));
    await expect(page.locator(".side .stat")).toContainText("2");
    await expect(page.locator(".stp-overlay").first()).toBeVisible(); // live preview drawn on the page
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: button }).click()]);
    expect(dl.suggestedFilename()).toBe(`sample_${suffix}.pdf`);
    const out = await PDFDocument.load(readFileSync(await dl.path()));
    expect(out.getPageCount()).toBe(2);
  });
}
