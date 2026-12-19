// Custom AlertModal / PromptModal: never a native browser dialog, keyboard accessible, themed.
import { test, expect } from "@playwright/test";
import { fixture, openStable, upload } from "./helpers.js";

test.beforeEach(({ page }) => { page.on("dialog", (d) => { throw new Error(`native ${d.type()} dialog shown: ${d.message()}`); }); });

test("password modal: Esc cancels, shows error state", async ({ page }) => {
  await page.goto("/tools/pdf/compress-pdf");
  await upload(page, fixture("locked.pdf"));
  const modal = page.getByRole("dialog", { name: "This PDF is password protected" });
  await expect(modal).toBeVisible();
  await expect(modal.getByLabel("Password")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(modal).toBeHidden();
  await expect(page.getByText("Password required.")).toBeVisible();
});

test("password modal: wrong password shows inline error, Enter submits", async ({ page }) => {
  await page.goto("/tools/pdf/pdf-to-html");
  await upload(page, fixture("locked.pdf"));
  const modal = page.getByRole("dialog");
  await modal.getByLabel("Password").fill("nope");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog").getByText("Wrong password. Try again.")).toBeVisible();
  await page.getByRole("dialog").getByLabel("Password").fill("secret");
  await page.keyboard.press("Enter");
  await expect(page.frameLocator("iframe.out").getByText("Fixture page 1")).toBeVisible({ timeout: 30_000 });
});

test("editor: Close and clear asks with AlertModal, Cancel keeps document", async ({ page }) => {
  await page.goto("/tools/pdf/pdf-editor");
  await upload(page, fixture("sample.pdf"));
  await expect(page.locator(".pe-page").first()).toBeVisible({ timeout: 30_000 });
  // make the document dirty: add a text box via the T tool
  await page.keyboard.press("t");
  await page.locator(".pe-page").first().click({ position: { x: 200, y: 300 } });
  await page.keyboard.type("dirty");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.keyboard.press("ControlOrMeta+k");
  await page.keyboard.type("Close and clear");
  await page.keyboard.press("Enter");
  const modal = page.getByRole("alertdialog", { name: "Close this PDF?" });
  await expect(modal).toBeVisible();
  await modal.getByRole("button", { name: "Cancel" }).click();
  await expect(modal).toBeHidden();
  await expect(page.locator(".pe-page").first()).toBeVisible();
  await page.keyboard.press("ControlOrMeta+k");
  await page.keyboard.type("Close and clear");
  await page.keyboard.press("Enter");
  await page.getByRole("alertdialog").getByRole("button", { name: "Close and clear" }).click();
  await expect(page.getByRole("button", { name: "Choose a PDF" })).toBeVisible();
});

for (const theme of ["light", "dark"]) {
  test(`password modal look ${theme}`, async ({ page }) => {
    await openStable(page, "/tools/pdf/compress-pdf", theme);
    await upload(page, fixture("locked.pdf"));
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveScreenshot(`password-modal-${theme}.png`);
  });
}
