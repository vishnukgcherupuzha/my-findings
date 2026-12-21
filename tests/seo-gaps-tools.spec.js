// New Linemend tools: Fill PDF form, Word to PDF, and the Organise intent pages.
import { test, expect } from "@playwright/test";
import { fixture, upload } from "./helpers.js";

test("fill-pdf: lists fields and downloads a filled PDF", async ({ page }) => {
  await page.goto("/tools/pdf/fill-pdf");
  await upload(page, fixture("form.pdf"));
  const first = page.locator(".fill-list input[type=text]").first();
  await expect(first).toBeVisible({ timeout: 30_000 });
  await first.fill("Vishnu");
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download filled PDF" }).click();
  expect((await dl).suggestedFilename()).toMatch(/_filled\.pdf$/);
});

test("fill-pdf: flat PDF points to Add text", async ({ page }) => {
  await page.goto("/tools/pdf/fill-pdf");
  await upload(page, fixture("one-page.pdf"));
  await expect(page.getByRole("alert").getByRole("link", { name: /Add text to PDF/ })).toBeVisible({ timeout: 30_000 });
});

test("word-to-pdf: renders a preview and enables save", async ({ page }) => {
  await page.goto("/tools/pdf/word-to-pdf");
  await upload(page, fixture("sample.docx"));
  await expect(page.locator(".w2p-view").getByText("Word fixture heading")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Save as PDF" })).toBeEnabled();
});

for (const slug of ["rotate-pdf", "delete-pdf-pages"]) {
  test(`${slug}: opens pages`, async ({ page }) => {
    await page.goto(`/tools/pdf/${slug}`);
    await upload(page, fixture("sample.pdf"));
    await expect(page.getByRole("button", { name: /Undo/ })).toBeVisible({ timeout: 30_000 });
  });
}
