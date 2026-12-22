// /articles search: filters cards in the browser, combines with the topic chips, deep links via ?q=, and every
// article link stays in the HTML response (crawlable, works without JS).
import { test, expect } from "@playwright/test";

const visible = (page) => page.locator(".cards > li:not([hidden])");

test("typing filters the cards and updates the count and URL", async ({ page }) => {
  await page.goto("/articles");
  const total = await page.locator(".cards > li").count();
  const box = page.getByRole("searchbox", { name: "Search articles" });
  await box.fill("pdf comp");
  await expect(page.locator("[data-count]")).toContainText("for “pdf comp”");
  await expect(page).toHaveURL(/[?&]q=pdf\+comp/);
  const n = await visible(page).count();
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThan(total);
  for (const t of await visible(page).evaluateAll((els) => els.map((e) => e.dataset.text))) {
    expect(t).toContain("pdf");
    expect(t).toContain("comp");
  }
  await box.press("Escape");
  await expect(box).toHaveValue("");
  await expect(page.locator("[data-count]")).toHaveText(`${total} results`);
});

test("?q= deep link, accents ignored, combined with a topic chip", async ({ page }) => {
  await page.goto("/articles?q=PDF");
  const box = page.getByRole("searchbox", { name: "Search articles" });
  await expect(box).toHaveValue("PDF");
  const tag = page.locator("[data-tag]:not([data-tag=''])").first();
  await tag.click();
  const slug = await tag.getAttribute("data-tag");
  await expect(page).toHaveURL(new RegExp(`tag=${slug}`));
  await expect(page).toHaveURL(/q=PDF/);
  for (const [tags, text] of await visible(page).evaluateAll((els) => els.map((e) => [e.dataset.tags, e.dataset.text]))) {
    expect(tags.split(" ")).toContain(slug);
    expect(text).toContain("pdf");
  }
});

test("accents in the query are ignored", async ({ page }) => {
  await page.goto("/articles");
  const box = page.getByRole("searchbox", { name: "Search articles" });
  const count = page.locator("[data-count]");
  await box.fill("compress");
  await expect(count).toContainText("for “compress”");
  const plain = (await count.textContent()).match(/^\d+/)[0];
  expect(Number(plain)).toBeGreaterThan(0);
  await box.fill("cómpréss"); // precomposed accents
  await expect(count).toHaveText(`${plain} results for “cómpréss”`);
  await box.fill("co\u0301mpress"); // combining accent
  await expect(count).toContainText(new RegExp(`^${plain} results? for`));
  for (const t of await visible(page).evaluateAll((els) => els.map((e) => e.dataset.text))) expect(t).toContain("compress");
});

test("count is announced after typing pauses; Enter blurs; reset focuses search", async ({ page }) => {
  await page.goto("/articles");
  const box = page.getByRole("searchbox", { name: "Search articles" });
  const live = page.locator("[data-live]");
  await box.pressSequentially("pdf", { delay: 30 });
  await expect(page.locator("[data-count]")).toContainText("for “pdf”");
  await expect(live).toHaveText(/for “pdf”/);
  await box.press("Enter");
  await expect(box).not.toBeFocused();
  await expect(page).toHaveURL(/\/articles\?q=pdf$/);
  await box.fill("zzqxnotathing");
  await page.locator("[data-reset]").click();
  await expect(box).toBeFocused();
  await expect(live).toHaveText(/^\d+ results$/);
});

test("empty state names the query and reset clears everything", async ({ page }) => {
  await page.goto("/articles?product=other");
  const box = page.getByRole("searchbox", { name: "Search articles" });
  await box.fill("zzqxnotathing");
  await expect(page.locator("[data-empty]")).toBeVisible();
  await expect(page.locator("[data-empty]")).toContainText("Nothing matches “zzqxnotathing”.");
  await expect(visible(page)).toHaveCount(0);
  await page.locator("[data-reset]").click();
  await expect(box).toHaveValue("");
  await expect(page.locator("[data-empty]")).toBeHidden();
  await expect(page).not.toHaveURL(/[?&](q|product)=/);
  expect(await visible(page).count()).toBeGreaterThan(0);
});

test("'/' focuses the search box", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard shortcut");
  await page.goto("/articles");
  await page.locator("h1").click();
  await page.keyboard.press("/");
  await expect(page.getByRole("searchbox", { name: "Search articles" })).toBeFocused();
  await expect(page.getByRole("searchbox", { name: "Search articles" })).toHaveValue("");
});

test("every article link is in the HTML response", async ({ request, page }) => {
  const html = await (await request.get("/articles?q=zzqxnotathing")).text();
  await page.goto("/articles");
  const hrefs = await page.locator(".cards > li > a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  expect(hrefs.length).toBeGreaterThan(0);
  for (const h of hrefs) expect(html).toContain(`href="${h}"`);
  expect(html).toContain('id="lib-q"');
});
