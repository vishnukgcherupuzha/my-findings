// Pixel baselines of every page. Any styling refactor must keep these green.
import { test, expect } from "./fixtures.js";
import { openStable } from "./helpers.js";
import { TOOLS, CATEGORIES } from "../src/tools.js";
import { TOPICS } from "../src/topics/index.js";

const ROUTES = [
  "/", "/articles", "/about", "/contact", "/privacy", "/terms", "/tools", "/404",
  "/articles/free-pdf-tools-guide",
  ...CATEGORIES.map((c) => c.url), ...TOOLS.map((t) => t.url),
  ...TOPICS.map((t) => `/${t.slug}`),
];

for (const route of ROUTES) {
  for (const theme of ["light", "dark"]) {
    test(`${route} ${theme}`, async ({ page }) => {
      await openStable(page, route, theme);
      // The password generator shows a new random password every time.
      await expect(page).toHaveScreenshot(`${route === "/" ? "home" : route.slice(1).replace(/\W+/g, "-")}-${theme}.png`, { fullPage: true, timeout: 20_000, mask: [page.locator(".pgx-secret")] });
    });
  }
}
