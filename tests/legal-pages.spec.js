// Privacy, Terms and Contact: shared layout, working contents list, accurate content, no overflow.
import { test, expect } from "./fixtures.js";

for (const p of ["privacy", "terms", "contact"]) {
  for (const w of [320, 360, 768, 1440]) {
    test(`/${p} fits at ${w}px`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: 900 });
      await page.goto(`/${p}`);
      await expect(page.locator("main.lg h1")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      // Findings isn't highlighted in the nav on these pages.
      await expect(page.locator('nav .nav-link.on')).toHaveCount(0);
    });
  }
}

for (const p of ["privacy", "terms"]) {
  test(`/${p} contents links point at real sections`, async ({ page }) => {
    await page.goto(`/${p}`);
    const ids = await page.locator(".lg-toc a").evaluateAll((as) => as.map((a) => a.hash.slice(1)));
    expect(ids.length).toBeGreaterThan(3);
    for (const id of ids) await expect(page.locator(`section#${id}`)).toHaveCount(1);
  });
}

test("privacy lists the feedback data we actually store", async ({ page }) => {
  await page.goto("/privacy");
  const text = await page.locator("#collect").innerText();
  for (const w of ["name", "country", "browser", "email"]) expect(text.toLowerCase()).toContain(w);
});

test("contact offers each address with a copy button", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/contact");
  for (const a of ["feedback@", "support@", "admin@"]) await expect(page.locator(`.ct-card[href^="mailto:${a}"]`)).toHaveCount(1);
  const btn = page.locator(".ct-copy").first();
  await btn.click();
  await expect(btn).toHaveText(/Copied|Ctrl\+C/);
});

test("privacy says what loads from YouTube", async ({ page }) => {
  await page.goto("/privacy");
  const item = page.locator(".lg-data > div", { hasText: "YouTube videos" });
  await expect(item).toContainText("only when you press play");
  await expect(item).toContainText("Veilmend's tool pages");
});
