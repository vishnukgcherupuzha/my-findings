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

test("a table you add pushes the page down and continues on the next page", async ({ page }) => {
  await page.goto("/tools/pdf/pdf-editor");
  await upload(page, fixture("table-footer.pdf"));
  const pages = page.locator(".pe-page");
  await expect(pages.first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Got it" }).click().catch(() => {});
  await page.keyboard.press("/");
  await page.keyboard.type("Table 3");
  await page.keyboard.press("Enter");
  const table = page.locator(".pe-it.k-table");
  await expect(table).toHaveCount(1);
  await table.locator("tr").nth(1).locator("td").first().dblclick();
  for (let i = 0; i < 60; i++) await page.keyboard.type(`my note ${i} lorem ipsum `);
  await page.mouse.click(5, 300);
  await expect(pages).toHaveCount(2);
  // The table is split: its first part ends above page 1's footer, the rest (with the header row) is on page 2.
  await expect(page.locator(".pe-it.k-table")).toHaveCount(2);
  const foot = await pages.nth(0).getByText("Health Trust").boundingBox();
  const t1 = await pages.nth(0).locator(".pe-it.k-table").boundingBox();
  expect(t1.y + t1.height).toBeLessThan(foot.y);
  await expect(pages.nth(1).locator(".pe-it.k-table").getByText("my note 59")).toBeVisible();
  await expect(pages.nth(1).getByText("Health Trust")).toBeVisible();
});

test("a reflowed document with an added table survives a reload", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/tools/pdf/pdf-editor");
  await upload(page, fixture("table-footer.pdf"));
  const pages = page.locator(".pe-page");
  await expect(pages.first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Got it" }).click().catch(() => {});
  await page.keyboard.press("/");
  await page.keyboard.type("Table 3");
  await page.keyboard.press("Enter");
  await page.locator(".pe-it.k-table tr").nth(1).locator("td").first().dblclick();
  for (let i = 0; i < 60; i++) await page.keyboard.type(`my note ${i} lorem ipsum `);
  await page.mouse.click(5, 300);
  await expect(pages).toHaveCount(2);
  await page.waitForTimeout(1500); // browser copy is saved after a short delay
  await page.reload();
  await expect(pages).toHaveCount(2, { timeout: 30_000 });
  expect(errors).toEqual([]);
});
