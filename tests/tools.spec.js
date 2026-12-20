// Functional flows for each PDF tool: upload -> result -> download.
import { test, expect } from "@playwright/test";
import { fixture, upload, hideDoneModal } from "./helpers.js";

test.beforeEach(({ page }) => hideDoneModal(page));

test.describe("PDF tools", () => {
  test("image to pdf: add image and download", async ({ page }) => {
    await page.goto("/tools/pdf/image-to-pdf");
    await upload(page, [fixture("image.png"), fixture("image.png")]);
    const btn = page.getByRole("button", { name: "Download PDF" });
    await expect(btn).toBeEnabled();
    const [dl] = await Promise.all([page.waitForEvent("download"), btn.click()]);
    expect(dl.suggestedFilename()).toMatch(/\.pdf$/);
  });

  test("compress pdf: compress and download", async ({ page }) => {
    await page.goto("/tools/pdf/compress-pdf");
    await upload(page, fixture("sample.pdf"));
    const btn = page.getByRole("button", { name: "Download PDF" });
    await expect(btn).toBeVisible({ timeout: 30_000 });
    const [dl] = await Promise.all([page.waitForEvent("download"), btn.click()]);
    expect(dl.suggestedFilename()).toBe("sample-compressed.pdf");
  });

  test("pdf to html: convert and preview", async ({ page }) => {
    await page.goto("/tools/pdf/pdf-to-html");
    await upload(page, fixture("sample.pdf"));
    const frame = page.frameLocator("iframe.out");
    await expect(frame.getByText("Fixture page 1")).toBeVisible({ timeout: 30_000 });
  });

  test("pdf editor: open and see pages", async ({ page }) => {
    await page.goto("/tools/pdf/pdf-editor");
    await upload(page, fixture("sample.pdf"));
    await expect(page.locator(".pe-page").first()).toBeVisible({ timeout: 30_000 });
    await expect(page.locator(".pe-page")).toHaveCount(2);
  });
});
