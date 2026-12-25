// Brand tools on their own subdomains, with the switches as committed: tests/serve.mjs serves the dist-brands build at
// site.localhost, linemend.site.localhost and so on, through the Worker's own routing (worker/brands.js).
import { test, expect } from "./fixtures.js";
import { fixture, hideDoneModal, upload, watchConsole, watchRequests } from "./helpers.js";
import { readdirSync, readFileSync } from "node:fs";

const PORT = Number(process.env.PORT) || 4410;
const at = (brand) => `http://${brand ? `${brand}.` : ""}site.localhost:${PORT}`;
const MAIN = at(""), LM = at("linemend"), PM = at("picmend"), VM = at("veilmend");
const veilmendPages = readdirSync("src/pages/tools/privacy").filter((f) => f.endsWith(".astro") && !f.startsWith("_")).map((f) => f.replace(".astro", ""));

/** Follows an address in the browser. Returns each hop's status and path, and the final URL. */
async function hops(page, url) {
  const res = await page.goto(url), out = [];
  for (let r = res.request().redirectedFrom(); r; r = r.redirectedFrom()) out.unshift((await r.response()).status());
  return { res, statuses: out, url: page.url() };
}

for (const [old, short, h1] of [
  [`${MAIN}/tools/pdf/merge-pdf?a=1`, `${LM}/merge-pdf?a=1`, /merge/i],
  [`${MAIN}/tools/image/compress-image`, `${PM}/compress-image`, /compress/i],
  [`${MAIN}/tools/privacy/text-scrubber`, `${VM}/text-scrubber`, /./],
  [`${MAIN}/heic-to-jpg`, `${PM}/heic-to-jpg`, /heic/i],
  [`${MAIN}/tools/pdf/organize-pdf/`, `${LM}/organise-pdf`, /organi/i],
  [`${MAIN}/pdf/edit`, `${LM}/pdf-editor`, /pdf/i],
  [`${LM}/tools/image/image-editor`, `${PM}/image-editor`, /./],
]) {
  test(`${old.replace(/:\d+/, "")} lands on its short address in one hop`, async ({ page }) => {
    const r = await hops(page, old);
    expect(r).toMatchObject({ statuses: [short.startsWith(VM) ? 302 : 301], url: short });
    expect(r.res.status()).toBe(200);
    await expect(page.locator("h1").first()).toHaveText(h1);
  });
}

test("an unknown address is a real 404 on every host", async ({ page }) => {
  for (const u of [`${LM}/nope`, `${LM}/text-scrubber`, `${VM}/tools/privacy/nope`, `${MAIN}/tools/pdf/nope`, `${MAIN}/merge-pdf`]) expect((await page.goto(u)).status(), u).toBe(404);
});

test("the page names its new address, and links go straight to theirs", async ({ page }) => {
  await page.goto(`${LM}/merge-pdf`);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${LM}/merge-pdf`);
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.webmanifest");
  await expect(page.locator(".site-foot a", { hasText: "Privacy" }).last()).toHaveAttribute("href", `${MAIN}/privacy`);
  await expect(page.locator('nav.tool-nav [aria-current="page"]')).toHaveAttribute("href", `${LM}/merge-pdf`);
  const ld = (await page.locator('script[type="application/ld+json"]').allTextContents()).join();
  expect(ld).toContain(`"url":"${LM}/merge-pdf"`);
  expect(ld).not.toContain("/tools/pdf");
  // An ordinary main-site page has the same direct links.
  await page.goto(`${MAIN}/tools`);
  const left = await page.locator("a[href]").evaluateAll((els) => els.map((e) => e.getAttribute("href")).filter((h) => /\/tools\/(pdf|image|privacy)(\/|$)/.test(h)));
  expect(left).toEqual([]);
  await page.locator(`a[href="${VM}/text-scrubber"]`).first().click();
  await expect(page).toHaveURL(`${VM}/text-scrubber`);
});

test("every brand link in the build opens a page at its address", async ({ request, browserName }) => {
  test.skip(browserName !== "chromium", "reads the built files, so once is enough");
  const live = /<a\s[^>]*href="https:\/\/(linemend|picmend|veilmend)\.vshnoooooo\.uk(\/[^"#?]*)/g;
  const found = new Set(readdirSync("dist-brands", { recursive: true }).filter((f) => f.endsWith(".html"))
    .flatMap((f) => [...readFileSync(`dist-brands/${f}`, "utf8").matchAll(live)].map((m) => `${m[1]} ${m[2]}`)));
  expect(found.size).toBeGreaterThan(55);
  for (const f of found) {
    const [brand, path] = f.split(" ");
    const res = await request.get(`http://localhost:${PORT}${path}`, { headers: { host: `${brand}.site.localhost:${PORT}` }, maxRedirects: 0 });
    expect(res.status(), f).toBe(200);
  }
});

for (const slug of veilmendPages) {
  test(`strict policy at the short address: ${slug}`, async ({ page }) => {
    const lines = watchConsole(page), reqs = watchRequests(page);
    const res = await page.goto(`${VM}/${slug}`, { waitUntil: "networkidle" });
    const policy = res.headers()["content-security-policy"];
    expect(policy.match(/default-src/g)).toHaveLength(1);
    expect(policy).toContain("default-src 'none'");
    expect(lines.filter((l) => /Content.Security.Policy|Refused to/i.test(l))).toEqual([]);
    expect(reqs.map((r) => r.url).filter((u) => !/^(data|blob):/.test(u) && new URL(u).origin !== VM)).toEqual([]);
  });
}

test("images to PDF hands its document to the editor on the same subdomain", async ({ page }) => {
  await hideDoneModal(page);
  await page.goto(`${LM}/image-to-pdf`);
  await upload(page, fixture("photo-upright.jpg"));
  await page.getByRole("button", { name: /edit/i }).last().click();
  await expect(page).toHaveURL(new RegExp(`^${LM}/pdf-editor`));
  await expect(page.locator(".pe-page").first()).toBeVisible({ timeout: 20_000 });
});

test.describe("share, feedback and the finished-task count", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "same code in every browser");

  for (const [host, slug, file] of [[LM, "merge-pdf", "merged.pdf"], [VM, "text-scrubber", "scrubbed.txt"]]) test(`use the short address: ${slug}`, async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
    await hideDoneModal(page);
    const sent = [], counted = [];
    await page.route("**/api/feedback", async (r) => { sent.push(r.request().postDataJSON()); await r.fulfill({ json: { ok: true } }); });
    await page.route("**/api/views/*", async (r) => { counted.push(r.request().url()); await r.fulfill({ json: { views: 1 } }); });
    await page.goto(`${host}/${slug}`);
    await page.evaluate((file) => dispatchEvent(new CustomEvent("tool:done", { detail: { file } })), file);
    await expect.poll(() => counted).toEqual([`${host}/api/views/done-${slug}`]);
    await expect(page.locator(".tool-engage")).toHaveAttribute("data-url", `${host}/${slug}`);
    await page.locator(".tool-after").scrollIntoViewIfNeeded(); // on a phone the pill steps aside while it is over a Veilmend control
    await page.locator(".te-fab").getByRole("button", { name: "Feedback" }).click();
    const fb = page.locator(".te-dialog[open] .js-fb");
    await fb.locator("textarea").fill("Works at the new address");
    await fb.getByRole("button", { name: /Send/ }).click();
    await expect(fb.locator(".status")).toHaveText(/Thanks/);
    expect(sent).toMatchObject([{ slug, page: `${host}/${slug}` }]);
  });
});
