// Page numbers and Watermark: drop a PDF, download a stamped PDF.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { PDFDocument, PDFName } from "pdf-lib";

async function pdfFile(n = 2) {
  const d = await PDFDocument.create();
  for (let i = 0; i < n; i++) d.addPage([595, 842]);
  return { name: "sample.pdf", mimeType: "application/pdf", buffer: Buffer.from(await d.save()) };
}

for (const [slug, button, suffix] of [["add-page-numbers", "Add page numbers and download", "numbered"], ["watermark-pdf", "Add watermark and download", "watermarked"]]) {
  test(`${slug} downloads a stamped PDF`, async ({ page }) => {
    await page.goto(`/tools/pdf/${slug}`);
    await page.locator('input[type="file"][accept^="application/pdf"]').setInputFiles(await pdfFile(2));
    await expect(page.locator(".side .stat")).toContainText("2");
    await expect(page.locator(".stp-overlay").first()).toBeVisible(); // live preview drawn on the page
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: button }).click()]);
    expect(dl.suggestedFilename()).toBe(`sample_${suffix}.pdf`);
    const out = await PDFDocument.load(readFileSync(await dl.path()));
    expect(out.getPageCount()).toBe(2);
  });
}

test("watermark with a logo image: preview and download", async ({ page }) => {
  await page.goto("/tools/pdf/watermark-pdf");
  await page.locator('input[type="file"][accept^="application/pdf"]').setInputFiles(await pdfFile(2));
  await page.getByLabel("Choose a logo image").setInputFiles("tests/fixtures/image.png");
  await expect(page.locator(".stp-logo")).toBeVisible();
  await expect(page.locator(".stp-overlay image").first()).toBeVisible();
  await page.getByRole("radio", { name: "Bottom right" }).click();
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Add watermark and download/ }).click()]);
  const out = await PDFDocument.load(readFileSync(await dl.path()));
  expect(out.getPageCount()).toBe(2);
  const imgs = [...out.context.enumerateIndirectObjects()].filter(([, o]) => o?.dict?.get?.(PDFName.of("Subtype"))?.toString() === "/Image");
  expect(imgs.length).toBe(1);
});
