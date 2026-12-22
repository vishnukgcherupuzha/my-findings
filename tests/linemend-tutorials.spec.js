// Linemend tutorials page: renders chapters, loads the video only on click, chapters seek.
import { test, expect } from "@playwright/test";
import { TUTORIALS } from "../src/tutorials.js";

test("tutorials page loads YouTube only after click and chapters seek", async ({ page }) => {
  const yt = [];
  page.on("request", (r) => { if (/youtube/.test(r.url())) yt.push(r.url()); });
  await page.route(/youtube-nocookie\.com/, (r) => r.fulfill({ body: "<html></html>", contentType: "text/html" }));
  await page.goto("/tools/pdf/tutorials");
  await expect(page.locator("h1")).toHaveText("Linemend tutorials");
  await expect(page.locator(".tut-card")).toHaveCount(TUTORIALS.length);
  await page.locator(".tut-card").first().click();
  await expect(page).toHaveURL(new RegExp(`/tools/pdf/tutorials/${TUTORIALS[0].slug}`));
  await expect(page.locator("h1")).toHaveText(TUTORIALS[0].title);
  await expect(page.locator(".chapters li")).toHaveCount(TUTORIALS[0].chapters.length);
  expect(yt).toEqual([]);
  await page.locator(".chapters button", { hasText: "Tables" }).click();
  await expect(page.locator(".player iframe")).toHaveAttribute("src", /youtube-nocookie\.com\/embed\/yrERNJ8ZUlg\?.*start=142/);
  const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(ld.join("")).toContain('"VideoObject"');
});

test("home page has a tutorials section and Linemend nav has Tutorials", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#tutorials .vcard")).toHaveCount(Math.min(4, TUTORIALS.length));
  await page.goto("/tools/pdf");
  await expect(page.locator('.lm-nav a.nav-link', { hasText: "Tutorials" })).toHaveAttribute("href", "/tools/pdf/tutorials");
});

test("pdf hub and editor link to tutorials", async ({ page }) => {
  for (const url of ["/tools/pdf", "/tools/pdf/pdf-editor"]) {
    await page.goto(url);
    await expect(page.locator('a[href="/tools/pdf/tutorials"]:visible').first()).toBeVisible();
  }
});
