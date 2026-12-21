// Linemend PWA: manifest only on PDF pages, service worker scoped to /tools/pdf/, tools load offline after one visit.
import { test, expect } from "@playwright/test";
import path from "node:path";

test.describe("Linemend PWA", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "service worker checks run in Chromium");

  test("manifest and install UI only on PDF pages", async ({ page }) => {
    await page.goto("/articles");
    await expect(page.locator('link[rel="manifest"]')).toHaveCount(0);
    await expect(page.locator(".js-lm-install")).toHaveCount(0);
    await page.goto("/tools/pdf/merge-pdf");
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/tools/pdf/manifest.webmanifest");
    const m = await (await page.request.get("/tools/pdf/manifest.webmanifest")).json();
    expect(m).toMatchObject({ name: "Linemend", short_name: "Linemend", start_url: "/tools/pdf/pdf-editor", scope: "/tools/pdf/", display: "standalone" });
    expect(m.file_handlers[0].accept["application/pdf"]).toContain(".pdf");
    // Install lives inside the Share / Feedback pill, not in its own strip.
    await expect(page.locator(".te-fab .js-lm-install")).toHaveCount(1);
    await expect(page.locator(".lm-install")).toHaveCount(0);
  });

  test("service worker is scoped to /tools/pdf/ and the editor works offline", async ({ page, context }) => {
    await page.goto("/tools/pdf/pdf-editor");
    const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
    expect(new URL(scope).pathname).toBe("/tools/pdf/");
    // Wait until install has precached everything.
    await page.waitForFunction(async () => (await caches.keys()).some((k) => k.startsWith("linemend-")) && !!(await navigator.serviceWorker.getRegistration())?.active);
    await page.waitForFunction(async () => { const k = (await caches.keys()).find((x) => x.startsWith("linemend-")); return (await (await caches.open(k)).keys()).length > 50; });

    // Not registered outside the PDF section.
    const other = await context.newPage();
    await other.goto("/articles");
    expect(await other.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()))).toBe(false);
    await other.close();

    await context.setOffline(true);
    // A different PDF tool page and the editor, both offline.
    await page.goto("/tools/pdf/merge-pdf");
    await expect(page.locator("h1")).toBeVisible();
    await page.goto("/tools/pdf/pdf-editor");
    await expect(page.locator("h1")).toHaveText("Edit PDF text online");
    await page.locator('input[type="file"][accept*="pdf"]').first().setInputFiles(path.resolve("tests/fixtures/one-page.pdf"));
    await expect(page.locator(".pe-page").first()).toBeVisible({ timeout: 20_000 });
    await context.setOffline(false);
  });
});
