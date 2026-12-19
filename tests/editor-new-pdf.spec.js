// PDF editor "New PDF": toolbar button + Ctrl/Cmd+O open the picker; unsaved edits ask Download & close / Discard / Cancel.
import { test, expect } from "@playwright/test";
import { fixture, upload } from "./helpers.js";

test.beforeEach(({ page }) => { page.on("dialog", (d) => { throw new Error(`native dialog: ${d.message()}`); }); });

async function openDirty(page) {
  await page.goto("/tools/pdf/pdf-editor");
  await upload(page, fixture("sample.pdf"));
  await expect(page.locator(".pe-page")).toHaveCount(2, { timeout: 30_000 });
  await page.keyboard.press("t");
  await page.locator(".pe-page").first().click({ position: { x: 200, y: 300 } });
  await page.keyboard.type("dirty");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
}

test("New PDF button and shortcut open the file picker", async ({ page, isMobile }) => {
  await page.goto("/tools/pdf/pdf-editor");
  await upload(page, fixture("sample.pdf"));
  await expect(page.locator(".pe-page").first()).toBeVisible({ timeout: 30_000 });
  const btn = page.getByRole("button", { name: "New PDF" });
  if (await btn.isVisible()) {
    const [fc] = await Promise.all([page.waitForEvent("filechooser"), btn.click()]);
    expect(fc.isMultiple()).toBe(false);
  }
  if (!isMobile) {
    const [fc2] = await Promise.all([page.waitForEvent("filechooser"), page.keyboard.press("ControlOrMeta+o")]);
    expect(fc2).toBeTruthy();
  }
});

test("unsaved edits: Cancel keeps the document", async ({ page }) => {
  await openDirty(page);
  await upload(page, fixture("locked.pdf"));
  const modal = page.getByRole("alertdialog", { name: "Save your edits first?" });
  await expect(modal.getByRole("button")).toHaveText(["Cancel", "Discard", "Download & close"]);
  await modal.getByRole("button", { name: "Cancel" }).click();
  await expect(modal).toBeHidden();
  await expect(page.getByText("dirty")).toBeVisible();
});

test("unsaved edits: Discard opens the new PDF", async ({ page }) => {
  await openDirty(page);
  await upload(page, fixture("locked.pdf"));
  await page.getByRole("alertdialog").getByRole("button", { name: "Discard" }).click();
  const pw = page.getByRole("dialog", { name: "This PDF is password protected" });
  await pw.getByLabel("Password").fill("secret");
  await page.keyboard.press("Enter");
  await expect(page.locator(".pe-page")).toHaveCount(2, { timeout: 30_000 });
  await expect(page.getByText("dirty")).toHaveCount(0);
});

test("no unsaved edits: opens directly without asking", async ({ page }) => {
  await page.goto("/tools/pdf/pdf-editor");
  await upload(page, fixture("sample.pdf"));
  await expect(page.locator(".pe-page").first()).toBeVisible({ timeout: 30_000 });
  // a freshly opened doc is not dirty: the next PDF (password protected) opens straight to its password prompt
  await upload(page, fixture("locked.pdf"));
  await expect(page.getByRole("dialog", { name: "This PDF is password protected" })).toBeVisible();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
});
