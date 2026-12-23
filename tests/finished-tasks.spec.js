// The finished-task counter (ToolEngage.astro): one empty request per page load, on the live site only, never under automation.
// These tests turn the automation flag off and serve the local build at the live address. Nothing reaches the real site.
import { test as base, expect } from "./fixtures.js";
import { ANALYTICS, expectNoUserDataLeaves, fixture, upload, watchRequests } from "./helpers.js";
import { SITE } from "../src/site.js";

const LIVE = SITE.url;
const test = base.extend({ serviceWorkers: "block" });
const notAutomated = (page) => page.addInitScript(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
const serveLive = (context, baseURL) => context.route(`${LIVE}/**`, async (route) => {
  const u = new URL(route.request().url());
  if (u.pathname.startsWith("/api/")) return route.fulfill({ json: { views: 1 } });
  route.fulfill({ response: await route.fetch({ url: baseURL + u.pathname + u.search }) });
});
const counts = (reqs) => reqs.filter((r) => r.url.includes("/api/views/"));
const finish = (page) => page.evaluate(() => dispatchEvent(new CustomEvent("tool:done", { detail: { file: "secret-name.pdf" } })));

test("a download counts once, with an empty request, under the page's own name", async ({ page, context, baseURL }) => {
  await serveLive(context, baseURL); await notAutomated(page);
  const reqs = watchRequests(page);
  for (const [path, slug] of [["/tools/pdf/merge-pdf", "merge-pdf"], ["/tools/image/heic-to-jpg", "heic-to-jpg"]]) {
    reqs.length = 0;
    await page.goto(LIVE + path);
    expect(counts(reqs)).toEqual([]);
    await finish(page); await finish(page);
    await expect.poll(() => counts(reqs).length).toBe(1);
    await page.waitForTimeout(300);
    expect(counts(reqs)).toMatchObject([{ url: `${LIVE}/api/views/done-${slug}`, method: "POST", size: 0 }]);
    expectNoUserDataLeaves(page, reqs, { names: ["secret-name.pdf"] });
  }
});

test("copying in a Veilmend tool counts once, sends none of the text and opens no box", async ({ page, context, baseURL, browserName }) => {
  if (browserName === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: LIVE });
  await serveLive(context, baseURL); await notAutomated(page);
  const reqs = watchRequests(page);
  await page.goto(`${LIVE}/tools/privacy/text-scrubber`);
  await page.locator("#tsc-in").fill("Write to jane.roe@example.com about the refund.");
  const copy = page.getByRole("button", { name: /Copy safe text|Copied/ });
  await copy.click();
  await expect(copy).toHaveText(/Copied/);
  await expect(copy).toHaveText(/Copy safe text/);
  await copy.click();
  await page.waitForTimeout(1200); // the "Done!" box opens 900 ms after a download
  expect(counts(reqs)).toMatchObject([{ url: `${LIVE}/api/views/done-text-scrubber`, method: "POST", size: 0 }]);
  expectNoUserDataLeaves(page, reqs, { text: ["jane.roe@example.com", "about the refund"] });
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

// The clipboard is a stand-in, so a refused copy and a working one behave the same in every browser.
for (const [path, file, copyName, done] of [
  ["/tools/image/image-to-text", null, /^Copy text from/, (page) => expect(page.getByRole("button", { name: /^Copy text from/ })).toHaveText("Copied")],
  ["/tools/pdf/pdf-to-html", "sample.pdf", /^(Copy HTML|Copied)$/, (page) => expect(page.getByRole("button", { name: "Copied", exact: true })).toBeVisible()],
  ["/tools/image/image-editor", "photo-upright.jpg", /^Copy$/, (page) => expect(page.locator(".ie-export")).toHaveCount(0)],
]) {
  const slug = path.split("/").pop();
  test(`${slug}: a failed copy isn't counted, a working one counts once and opens no box`, async ({ page, context, baseURL }) => {
    test.setTimeout(120_000);
    await serveLive(context, baseURL); await notAutomated(page);
    await page.addInitScript(() => {
      window.clip = { ok: false, tries: 0 };
      const copy = async () => { window.clip.tries++; if (!window.clip.ok) throw new DOMException("Copy refused", "NotAllowedError"); };
      Object.defineProperty(Clipboard.prototype, "writeText", { value: copy });
      Object.defineProperty(Clipboard.prototype, "write", { value: copy });
      document.execCommand = () => false; // image to text falls back to this
    });
    const reqs = watchRequests(page);
    await page.goto(LIVE + path);
    if (file) await upload(page, fixture(file));
    else {
      const png = await page.evaluate(() => {
        const c = document.createElement("canvas"); c.width = 900; c.height = 160;
        const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, 900, 160);
        x.fillStyle = "#111"; x.font = "48px Arial, sans-serif"; x.fillText("Invoice number 2041", 40, 95);
        return c.toDataURL("image/png").split(",")[1];
      });
      await upload(page, { name: "receipt.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") }, 'input[type="file"]:not([capture])');
    }
    if (slug === "image-editor") await page.locator(".ie-save").click({ timeout: 30_000 });
    const copy = page.getByRole("button", { name: copyName });
    await copy.click({ timeout: 90_000 });
    await expect.poll(() => page.evaluate(() => window.clip.tries)).toBe(1);
    await page.waitForTimeout(300);
    expect(counts(reqs)).toEqual([]);
    await page.evaluate(() => { window.clip.ok = true; });
    await copy.click();
    await done(page);
    await page.waitForTimeout(1200); // the "Done!" box opens 900 ms after a download
    expect(counts(reqs)).toMatchObject([{ url: `${LIVE}/api/views/done-${slug}`, method: "POST", size: 0 }]);
    await expect(page.locator("dialog[open]")).toHaveCount(0);
  });
}

test("nothing is counted on another address or under automation", async ({ page, context, baseURL }) => {
  await serveLive(context, baseURL);
  const reqs = watchRequests(page);
  await page.goto(`${LIVE}/tools/pdf/merge-pdf`); // live address, automated
  await finish(page); await page.waitForTimeout(300);
  await notAutomated(page);
  await page.goto("/tools/pdf/merge-pdf"); // local address, not automated
  await finish(page); await page.waitForTimeout(300);
  expect(counts(reqs)).toEqual([]);
});

test("Tag Manager loads on the live address only, and never on a Veilmend tool", async ({ page, context, baseURL }) => {
  await serveLive(context, baseURL); await notAutomated(page);
  const reqs = watchRequests(page), tags = () => reqs.filter((r) => ANALYTICS.test(r.url)).length;
  for (const url of ["/about", `${LIVE}/tools/privacy/text-scrubber`]) { await page.goto(url, { waitUntil: "load" }); await page.waitForTimeout(1500); }
  expect(tags()).toBe(0);
  await page.goto(`${LIVE}/about`);
  await expect.poll(tags).toBe(1);
});
