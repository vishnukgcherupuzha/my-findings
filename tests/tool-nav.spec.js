// Tool sidebar, categories and redirects config.
import { test, expect } from "./fixtures.js";
import { TOOLS, CATEGORIES, ALL_TOOLS, REDIRECTS, toolGroups } from "../src/tools.js";

test("toolGroups includes every live tool exactly once, and only live categories", () => {
  const listed = toolGroups().flatMap((g) => g.tools.map((t) => t.slug));
  expect(listed.sort()).toEqual(TOOLS.map((t) => t.slug).sort());
  for (const c of CATEGORIES) expect(c.tools.length).toBeGreaterThan(0);
  for (const t of ALL_TOOLS.filter((x) => x.status !== "live")) expect(listed).not.toContain(t.slug);
});

test("every old flat URL redirects to its new category URL", () => {
  const aliases = new Set(TOOLS.flatMap((t) => t.aliases || []));
  const short = new Set(["/pdf", "/pdf/edit", "/pdf/tutorials", "/image", "/remove-bg", "/sitemap.xml"]); // Short URLs and the sitemap alias, not old tool slugs
  for (const r of REDIRECTS.filter((x) => !aliases.has(x.from) && !short.has(x.from))) expect(r.to).toMatch(new RegExp(`^/tools/[a-z]+/${r.from.split("/").pop()}$`));
  // Alternative spellings (organize -> organise) point at a live tool.
  for (const from of aliases) expect(TOOLS.map((t) => t.url)).toContain(REDIRECTS.find((x) => x.from === from)?.to);
});

for (const t of TOOLS) {
  test(`tool nav on ${t.slug}`, async ({ page }) => {
    await page.goto(t.url);
    const nav = page.locator("nav.tool-nav");
    // Linemend (PDF), Picmend (image) and Veilmend (privacy) pages list only their own tools (Veilmend also lists
    // Redact PDF once it is live); other tool pages list every tool.
    const listed = t.category === "pdf" || t.category === "image" ? TOOLS.filter((o) => o.category === t.category)
      : t.category === "privacy" ? TOOLS.filter((o) => o.category === "privacy" || o.slug === "redact-pdf") : TOOLS;
    for (const o of TOOLS.filter((o) => !listed.includes(o))) await expect(nav.locator(`a[href="${o.url}"]`)).toHaveCount(0);
    for (const o of listed) await expect(nav.locator(`a[href="${o.url}"]`)).toHaveCount(1);
    await expect(nav.locator('[aria-current="page"]')).toHaveAttribute("href", t.url);
    await expect(page.locator('nav[aria-label="Breadcrumb"] li')).toHaveCount(3);
    await expect(page.locator(".device-badge")).toBeVisible();
    const next = listed.find((o) => o.slug !== t.slug);
    await nav.locator(`a[href="${next.url}"]`).click();
    await expect(page).toHaveURL(new RegExp(`${next.url}$`));
  });
}

for (const r of REDIRECTS) {
  test(`${r.from} is a permanent redirect`, async ({ request }) => {
    const res = await request.get(r.from, { maxRedirects: 0 });
    expect(res.status()).toBe(301);
    expect(res.headers().location).toBe(r.to);
  });
}

test("hub and category pages list only live categories with breadcrumbs", async ({ page }) => {
  await page.goto("/tools");
  await expect(page.locator(".cats .cat")).toHaveCount(CATEGORIES.filter((c) => c.brand).length); // Everyday has no card of its own
  for (const c of CATEGORIES) {
    await page.goto(c.url);
    await expect(page.locator("h1")).toHaveText(c.h1 ?? c.name);
    await expect(page.locator(".tcard-x")).toHaveCount(c.tools.length);
    const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(ld.join()).toContain("BreadcrumbList");
  }
});
