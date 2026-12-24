// Installed apps on the brand subdomains: one service worker for the whole subdomain, and the old one removes itself.
import { test, expect } from "./fixtures.js";

const PORT = Number(process.env.PORT) || 4410;
const at = (brand) => `http://${brand ? `${brand}.` : ""}site.localhost:${PORT}`;

test.describe("brand PWAs", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "service worker checks run in Chromium");

  for (const [brand, home, other] of [["linemend", "/pdf-editor", "/merge-pdf"], ["picmend", "/image-editor", "/compress-image"], ["veilmend", "/text-scrubber", "/password-generator"]]) {
    test(`${brand}: opens offline at its short addresses after one visit`, async ({ page, context }) => {
      await page.goto(at(brand) + other);
      const m = await page.evaluate(async () => (await fetch(document.querySelector('link[rel="manifest"]').href)).json());
      expect(m).toMatchObject({ id: home, start_url: home, scope: "/" });
      expect(await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)).toBe(`${at(brand)}/`);
      await page.waitForFunction(async (b) => { const k = (await caches.keys()).find((x) => x.startsWith(`${b}-`)); return !!k && (await (await caches.open(k)).keys()).length > 30; }, brand);

      await context.setOffline(true);
      for (const p of ["/", home, other]) {
        const res = await page.goto(at(brand) + p);
        expect(res.fromServiceWorker(), p).toBe(true);
        await expect(page.locator("h1").first()).toBeVisible();
        if (brand === "veilmend" && p !== "/") expect(res.headers()["content-security-policy"]).toContain("default-src 'none'");
      }
      await context.setOffline(false);
    });
  }

  test("the brand's home page offers Install too", async ({ page }) => {
    await page.goto(`${at("veilmend")}/`);
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.webmanifest");
    expect(await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)).toBe(`${at("veilmend")}/`);
  });

  test("the old service worker is replaced, clears its own cache and removes itself", async ({ page }) => {
    await page.goto(`${at("")}/about`);
    await page.evaluate(async () => {
      await caches.open("picmend-0ld"); await caches.open("linemend-0ld"); await caches.open("transformers-cache");
      await navigator.serviceWorker.register("/tools/image/sw.js", { scope: "/tools/image/" });
    });
    await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0);
    expect((await page.evaluate(() => caches.keys())).sort()).toEqual(["linemend-0ld", "transformers-cache"]);
  });
});
