// Tool page layout across screen sizes: no sideways scroll, sticky scrollable tool list, right panel on wide screens.
import { test, expect } from "@playwright/test";

const PAGES = ["/tools/pdf/pdf-editor", "/tools/pdf/merge-pdf", "/tools/pdf/pdf-to-word"];
const SIZES = [[360, 740], [768, 1024], [1024, 768], [1440, 900], [1920, 1080]];

for (const url of PAGES) {
  for (const [w, h] of SIZES) {
    test(`layout ${url} at ${w}x${h}`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(url);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      const aside = page.locator(".tool-aside");
      if (w >= 1440) {
        await expect(aside).toBeVisible();
        // Main column fills the space: no big empty gutters.
        const box = await page.locator("main.tool").boundingBox();
        expect(box.width).toBeGreaterThan(w * 0.9);
        await page.mouse.wheel(0, 1200);
        await expect(page.locator("nav.tool-nav")).toBeInViewport();
        await expect(aside).toBeInViewport();
      } else {
        await expect(aside).toBeHidden();
      }
      if (w >= 900) {
        const nav = await page.locator("nav.tool-nav").evaluate((n) => ({ oy: getComputedStyle(n).overflowY, pos: getComputedStyle(n).position }));
        expect(nav.pos).toBe("sticky");
        expect(nav.oy).toBe("auto");
      }
      await page.screenshot({ path: `test-output/layout/${url.split("/").pop()}-${w}.png` });
    });
  }
}
