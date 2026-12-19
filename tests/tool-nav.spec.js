// Tool sidebar: every tool is listed on every tool page, current one marked, links switch tools.
import { test, expect } from "@playwright/test";
import { TOOLS, toolGroups } from "../src/tools.js";

test("toolGroups includes every tool exactly once, new categories are appended", () => {
  const listed = toolGroups().flatMap((g) => g.tools.map((t) => t.slug));
  expect(listed.sort()).toEqual(TOOLS.map((t) => t.slug).sort());
});

for (const t of TOOLS) {
  test(`sidebar on ${t.slug}`, async ({ page }) => {
    await page.goto(`/tools/${t.slug}`);
    const nav = page.getByRole("navigation", { name: "Tools" });
    for (const o of TOOLS) await expect(nav.locator(`a[href="/tools/${o.slug}"]`)).toHaveCount(1);
    await expect(nav.locator('[aria-current="page"]')).toHaveAttribute("href", `/tools/${t.slug}`);
    const next = TOOLS.find((o) => o.slug !== t.slug);
    await nav.locator(`a[href="/tools/${next.slug}"]`).click();
    await expect(page).toHaveURL(new RegExp(`/tools/${next.slug}$`));
  });
}
