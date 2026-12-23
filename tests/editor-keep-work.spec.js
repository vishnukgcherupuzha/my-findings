// PDF editor: work is not lost by a reload mid-line, or by a print dialog that saved nothing.
import { test, expect } from "./fixtures.js";
import { blockAnalytics, fixture, hideDoneModal, upload } from "./helpers.js";

test.use({ serviceWorkers: "block" }); // it would serve the file a test blocks
test.beforeEach(async ({ page }) => { await blockAnalytics(page); await hideDoneModal(page); });

async function typeLine(page, isMobile) {
  await page.goto("/tools/pdf/pdf-editor");
  await upload(page, fixture("sample.pdf"));
  await expect(page.locator(".pe-page")).toHaveCount(2, { timeout: 30_000 });
  const line = page.locator(".pe-page").first().locator(".pe-it.k-text").first();
  if (isMobile) { await line.tap(); await line.tap(); } else await line.dblclick();
  await expect(page.locator(".pe-it.editing")).toBeVisible();
  await page.keyboard.type("ZZZ");
}

test("a line still being typed survives a reload", async ({ page, isMobile }) => {
  page.on("dialog", (d) => d.accept());
  await typeLine(page, isMobile);
  await page.waitForTimeout(2500); // the pause a person makes; the line is not finished
  await page.reload();
  await expect(page.locator(".pe-page").first()).toContainText("ZZZ", { timeout: 15_000 });
});

test("Download & close: after printing instead, the edits stay until the person says the PDF saved", async ({ page, isMobile }) => {
  await page.addInitScript(() => { window.print = () => {}; });
  await page.route("**/_astro/exportPdf*.js", (r) => r.abort()); // the file can't be made
  await typeLine(page, isMobile);
  await upload(page, fixture("mixed.pdf"));
  await page.getByRole("button", { name: "Download & close" }).click();
  await page.getByRole("button", { name: "Print instead" }).click();
  await page.getByRole("button", { name: "Not yet, keep editing" }).click();
  await expect(page.locator(".pe-page").first()).toContainText("ZZZ");
});
