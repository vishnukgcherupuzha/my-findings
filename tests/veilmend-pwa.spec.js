// Veilmend PWA: Install in the pill, service worker scoped to /tools/privacy/, tools open offline under the same strict policy.
import { test, expect } from "./fixtures.js";

test.describe("Veilmend PWA", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "service worker checks run in Chromium");

  test("manifest and install button on Veilmend tools", async ({ page }) => {
    await page.goto("/tools/privacy/text-scrubber");
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/tools/privacy/manifest.webmanifest");
    const btn = page.locator(".te-fab .js-lm-install");
    await expect(btn).toHaveCount(1);
    // Shown once the browser says the app can be installed.
    await page.evaluate(() => {
      dispatchEvent(new Event("beforeinstallprompt", { cancelable: true }));
      dispatchEvent(new CustomEvent("tool:copied"));
    });
    await expect(btn).not.toHaveAttribute("hidden");
  });

  test("the service worker has its own strict policy", async ({ request }) => {
    const h = (await request.get("/tools/privacy/sw.js")).headers();
    expect(h["content-security-policy"]).toBe("default-src 'none'; connect-src 'self'");
    expect(h["cache-control"]).toBe("no-cache");
  });

  test("tools work offline after one visit, still under the strict policy", async ({ page, context }) => {
    await page.goto("/tools/privacy/text-scrubber");
    const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
    expect(new URL(scope).pathname).toBe("/tools/privacy/");
    await page.waitForFunction(async () => { const k = (await caches.keys()).find((x) => x.startsWith("veilmend-")); return !!k && (await (await caches.open(k)).keys()).length > 30; });

    await context.setOffline(true);
    const res = await page.goto("/tools/privacy/password-generator");
    expect(res.headers()["content-security-policy"]).toContain("default-src 'none'");
    await expect(page.locator("h1")).toBeVisible();
    // The tool itself runs, not only its page.
    await page.goto("/tools/privacy/text-scrubber");
    await page.locator(".tool-main textarea").first().fill("Write to asha@example.com today");
    await expect(page.locator(".tool-main")).toContainText(/\[?email/i);
    await context.setOffline(false);
  });
});
