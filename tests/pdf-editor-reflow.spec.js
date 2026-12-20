// PDF editor table reflow: typing past the bottom of a table cell grows the cell, pushes the rest of
// the page down and spills onto a continuation page that repeats the header and footer.
import { test, expect } from "@playwright/test";
import { fixture, upload } from "./helpers.js";

test.skip(({ isMobile }) => isMobile, "keyboard-driven desktop flow");

const PT = 96 / 72;
// table-footer.pdf: Notes column of the second body row.
const CELL = { x: 290 * PT, y: 237 * PT };

async function typeInCell(page, lines) {
  await page.goto("/tools/pdf/pdf-editor");
  await upload(page, fixture("table-footer.pdf"));
  const pg = page.locator(".pe-page").first();
  await expect(pg).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Got it" }).click().catch(() => {});
  const z = (await pg.boundingBox()).width / (595.28 * PT);
  const at = { x: CELL.x * z, y: CELL.y * z };
  await pg.hover({ position: at });
  await expect(page.locator(".pe-cell")).toBeVisible();
  await page.keyboard.press("t");
  await pg.click({ position: at });
  for (let i = 0; i < lines; i++) await page.keyboard.type(`line of notes ${i} lorem ipsum dolor `);
  await page.mouse.click(5, 300); // blur: commit
  return pg;
}

test("growing a cell pushes content onto a continuation page", async ({ page }) => {
  await typeInCell(page, 25);
  const pages = page.locator(".pe-page");
  await expect(pages).toHaveCount(2);
  // Header and footer repeat on the new page, the content below the table moved there.
  await expect(pages.nth(1).getByText("Patient Care Record")).toBeVisible();
  await expect(pages.nth(1).getByText("Health Trust")).toBeVisible();
  await expect(pages.nth(1).getByText("Reviewed by:")).toBeVisible();
  await expect(pages.nth(0).getByText("Reviewed by:")).toHaveCount(0);
  // Undo takes it all back.
  await page.keyboard.press("ControlOrMeta+z");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(pages).toHaveCount(1);
});

test("text that no longer fits continues in the same column on the next page", async ({ page }) => {
  await typeInCell(page, 70);
  const pages = page.locator(".pe-page");
  await expect(pages).toHaveCount(2);
  await expect(pages.nth(0).getByText("line of notes 0 ")).toBeVisible();
  await expect(pages.nth(1).getByText("line of notes 69")).toBeVisible();
  await expect(pages.nth(0).getByText("line of notes 69")).toHaveCount(0);
  // Export keeps the reflowed layout.
  const [dl] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("ControlOrMeta+s")]);
  const html = await (await dl.createReadStream()).toArray().then((c) => Buffer.concat(c).toString());
  expect((html.match(/class="pg"/g) || []).length).toBe(2);
  expect(html).toContain('class="bgs"');
});
