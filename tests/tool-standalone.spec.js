// With a file open a tool stands alone: no FAQ, tutorial or footer around it, and on phones the editors can't be scrolled away.
import { test, expect } from "@playwright/test";
import { blockAnalytics, fixture, hideDoneModal, upload } from "./helpers.js";

const PHONE = { width: 393, height: 659 };
test.use({ serviceWorkers: "block" });
test.beforeEach(async ({ page }) => { await blockAnalytics(page); await hideDoneModal(page); });

const EXTRAS = [".tool-after", ".tool-aside", ".tut-link", ".site-foot"];
const TOOLS = [
  { url: "/tools/pdf/pdf-editor", file: "sample.pdf", open: ".pe", editor: true, bar: ".pe-top", last: ".pe-dock" },
  { url: "/tools/pdf/sign-pdf", file: "sample.pdf", open: ".pe", editor: true, bar: ".pe-top", last: ".pe-dock" },
  { url: "/tools/image/image-editor", file: "image.png", open: ".ie", editor: true, bar: ".ie-top", last: ".ie-mbar" },
  { url: "/tools/pdf/compress-pdf", file: "sample.pdf", open: ".p2h.ws" },
  { url: "/tools/pdf/redact-pdf", file: "sample.pdf", open: ".p2h.ws" },
  { url: "/tools/pdf/watermark-pdf", file: "sample.pdf", open: ".p2h.ws" },
];

for (const t of TOOLS) {
  for (const [name, size] of [["phone", PHONE], ["desktop", { width: 1440, height: 900 }]]) {
    test(`${t.url} stands alone on ${name}`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto(t.url);
      await expect(page.locator(".tool-after")).toBeVisible(); // the start screen keeps its FAQ
      await upload(page, fixture(t.file));
      await expect(page.locator(t.open)).toBeVisible({ timeout: 30_000 });
      for (const x of EXTRAS) for (const el of await page.locator(x).all()) await expect(el).toBeHidden();
      if (name === "desktop") await expect(page.locator(".nav")).toBeVisible();
      if (!t.editor || name !== "phone") return;

      // Nothing behind the editor to scroll to, even for a script (iOS does the same around its keyboard).
      expect(await page.evaluate(() => { const d = document.scrollingElement; return Math.max(d.scrollHeight, document.body.scrollHeight) - innerHeight; })).toBeLessThanOrEqual(0);
      await page.evaluate(() => scrollTo(0, 600));
      const top = await page.locator(t.bar).boundingBox(), dock = await page.locator(t.last).first().boundingBox();
      expect(top.y).toBeGreaterThanOrEqual(0);
      expect(top.y).toBeLessThan(10);
      expect(Math.abs(dock.y + dock.height - size.height)).toBeLessThan(2);
    });
  }
}

test("the PDF editor stays in place before, during and after typing on a phone", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto("/tools/pdf/pdf-editor");
  await upload(page, fixture("sample.pdf"));
  const line = page.locator(".pe-it.k-text").first(), top = page.locator(".pe-top");
  await expect(line).toBeVisible({ timeout: 30_000 });
  const stays = async () => { await page.evaluate(() => scrollTo(0, 400)); await expect.poll(async () => Math.round((await top.boundingBox()).y)).toBe(0); };
  await stays();
  await line.dblclick();
  await expect(page.locator(".pe-it.editing")).toBeVisible();
  await stays();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await stays();
});
