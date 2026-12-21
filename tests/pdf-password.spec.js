// Protect then Unlock in a real browser: qpdf WASM loads, encrypts, and decrypts.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";

test("protect then unlock round trip", async ({ page }) => {
  const d = await PDFDocument.create(); d.addPage(); d.addPage();
  await page.goto("/tools/pdf/protect-pdf");
  await page.locator('input[type="file"]').setInputFiles({ name: "doc.pdf", mimeType: "application/pdf", buffer: Buffer.from(await d.save()) });
  await page.locator('input[autocomplete="new-password"]').first().fill("hunter2!");
  await page.locator('input[autocomplete="new-password"]').nth(1).fill("hunter2!");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Protect and download" }).click()]);
  expect(dl.suggestedFilename()).toBe("doc_protected.pdf");
  const locked = readFileSync(await dl.path());
  await expect(PDFDocument.load(locked)).rejects.toThrow();

  await page.goto("/tools/pdf/unlock-pdf");
  await page.locator('input[type="file"]').setInputFiles({ name: "doc_protected.pdf", mimeType: "application/pdf", buffer: locked });
  await page.getByRole("textbox", { name: "Password" }).or(page.locator('input[autocomplete="current-password"]')).first().fill("wrong");
  await page.getByRole("button", { name: "Unlock and download" }).click();
  await expect(page.getByText("That password isn't right")).toBeVisible();
  await page.getByRole("textbox", { name: "Password" }).or(page.locator('input[autocomplete="current-password"]')).first().fill("hunter2!");
  const [dl2] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Unlock and download" }).click()]);
  expect((await PDFDocument.load(readFileSync(await dl2.path()))).getPageCount()).toBe(2);
});

test("unlock refuses a PDF with no password", async ({ page }) => {
  const d = await PDFDocument.create(); d.addPage();
  await page.goto("/tools/pdf/unlock-pdf");
  await page.locator('input[type="file"]').setInputFiles({ name: "plain.pdf", mimeType: "application/pdf", buffer: Buffer.from(await d.save()) });
  await expect(page.getByText("has no password")).toBeVisible();
});
