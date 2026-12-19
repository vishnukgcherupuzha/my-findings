// Share + feedback band: sits after About/FAQ, floating pill still opens it in a dialog.
import { test, expect } from "@playwright/test";

test("band comes after About and the pill opens it as a dialog", async ({ page }) => {
  await page.goto("/tools/pdf/image-to-pdf");
  const about = page.locator(".tool-about"), band = page.locator(".te-band");
  expect((await about.boundingBox()).y).toBeLessThan((await band.boundingBox()).y);
  await page.locator(".te-fab").getByRole("button", { name: "Feedback" }).click();
  const dlg = page.locator(".te-dialog[open]");
  await expect(dlg.locator("textarea")).toBeFocused();
  await dlg.getByRole("button", { name: "Close" }).click();
  await expect(band.locator(".tool-engage")).toHaveCount(1);
});
