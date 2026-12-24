// Privacy and everyday tools: real browser flows, plus a check that nothing typed or dropped leaves the page.
import { test, expect } from "./fixtures.js";
import { fixture, hideDoneModal, watchRequests, expectNoUserDataLeaves } from "./helpers.js";

test.beforeEach(({ page }) => hideDoneModal(page));

test("text scrubber: scrub, untick, restore, nothing stored or sent", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
  const reqs = watchRequests(page);
  await page.goto("/tools/privacy/text-scrubber");
  await page.getByLabel("Your text").fill("Email jo@example.com or call 07700 900123. Card 4111 1111 1111 1111. Ask Priya.");
  await page.getByLabel("Also hide these names").fill("Priya");
  await page.getByLabel("Also hide these names").press("Enter");
  const out = page.locator("#tsc-out");
  await expect(out).toHaveText("Email [EMAIL_1] or call [PHONE_1]. Card [CARD_1]. Ask [NAME_1].");
  await expect(page.locator(".ts-mirror mark")).toHaveCount(4);
  await expect(out.locator(".ts-tok")).toHaveCount(4);

  await page.getByRole("checkbox", { name: /07700 900123/ }).click();
  await expect(page.getByRole("checkbox", { name: /07700 900123/ })).toHaveAttribute("aria-checked", "false");
  await expect(out).toHaveText("Email [EMAIL_1] or call 07700 900123. Card [CARD_1]. Ask [NAME_1].");

  await page.getByRole("button", { name: "Got a reply? Put the details back" }).click();
  await page.getByLabel("Paste the AI's reply").fill("Hi [NAME_1], I've emailed [EMAIL_1] about card [CARD_1].");
  await expect(page.locator("#tsc-restored")).toHaveText("Hi Priya, I've emailed jo@example.com about card 4111 1111 1111 1111.");

  const stored = await page.evaluate(() => JSON.stringify({ ls: { ...localStorage }, ss: { ...sessionStorage }, c: document.cookie }));
  for (const n of ["jo@example.com", "07700", "4111", "Priya"]) expect(stored).not.toContain(n);
  expectNoUserDataLeaves(page, reqs, { text: ["jo@example.com", "07700 900123", "4111", "Priya"] });

  await page.reload();
  await page.getByRole("tab", { name: /Put them back/ }).click();
  await page.getByLabel("Paste the AI's reply").fill("Hi [NAME_1]");
  await expect(page.locator("#tsc-restored")).toHaveText("Hi [NAME_1]");
});

test("text scrubber: hides labelled personal details and street addresses", async ({ page }) => {
  await page.goto("/tools/privacy/text-scrubber");
  await page.getByLabel("Your text").fill("DOB: 12/03/1985\nNHS number: 943 476 5919\nPassport number: 123456789\nDriving licence: MORGA657054SM9IJ\n12 High Street\nExpiry 12/27");
  await expect(page.locator("#tsc-out")).toHaveText("DOB: [DOB_1] NHS number: [NHS_1] Passport number: [PASSPORT_1] Driving licence: [LICENCE_1] [ADDRESS_1] Expiry [EXPIRY_1]");

  // The address stops at the full stop, and a town typed in the box is hidden too.
  await page.getByLabel("Your text").fill("I live at 14B High Street. My town is Reading.");
  await page.getByLabel("Also hide these names").fill("Reading");
  await page.getByLabel("Also hide these names").press("Enter");
  await expect(page.locator("#tsc-out")).toHaveText("I live at [ADDRESS_1]. My town is [NAME_1].");
});

/** Decode a downloaded PNG inside the page with jsQR (loaded from node_modules, not the network). */
async function decodePng(page, path) {
  const { readFile } = await import("node:fs/promises");
  const b64 = (await readFile(path)).toString("base64");
  await page.addScriptTag({ path: "node_modules/jsqr/dist/jsQR.js" });
  return page.evaluate(async (src) => {
    const img = new Image(); img.src = src; await img.decode();
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
    const ctx = c.getContext("2d"); ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height);
    return { w: img.width, text: window.jsQR(d.data, d.width, d.height)?.data };
  }, `data:image/png;base64,${b64}`);
}

test("qr generator: live preview, wifi + logo, PNG scans, SVG downloads, nothing sent", async ({ page }) => {
  const reqs = watchRequests(page);
  await page.goto("/tools/everyday/qr-code-generator");
  await page.getByLabel("Web address").fill("vshnoooooo.uk/tools");
  await expect(page.locator(".qrg-preview img")).toBeVisible();

  let dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PNG" }).click();
  let file = await (await dl).path();
  expect(await decodePng(page, file)).toEqual({ w: 1024, text: "https://vshnoooooo.uk/tools" });

  await page.getByText("Wi-Fi", { exact: true }).click();
  await page.getByLabel("Network name (SSID)").fill("Home;Net");
  await page.getByLabel("Password").fill("s3cret-pass");
  await page.getByRole("radio", { name: "Rounded" }).click();
  await page.locator('.qrg-file input[type="file"]').setInputFiles(fixture("transparent.png"));
  await expect(page.getByText("Error correction: High (logo)")).toBeVisible();
  dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PNG" }).click();
  file = await (await dl).path();
  expect((await decodePng(page, file)).text).toBe("WIFI:T:WPA;S:Home\\;Net;P:s3cret-pass;;");

  const thumb = page.getByRole("slider", { name: "Logo size" });
  await thumb.focus();
  for (let i = 0; i < 12; i++) await thumb.press("ArrowRight");
  await expect(page.locator(".tk-alert.danger")).toContainText("logo is big");
  await page.getByLabel("Background").fill("#222222");
  await expect(page.locator(".tk-alert.danger").first()).toContainText("too close");

  dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download SVG" }).click();
  expect((await dl).suggestedFilename()).toBe("qr-wifi.svg");

  expectNoUserDataLeaves(page, reqs, { names: ["transparent.png"], text: ["s3cret-pass", "Home;Net"] });
});

test("metadata remover: GPS warning, upright, pixel-identical, ZIP, HEIC message, nothing sent", async ({ page }) => {
  const reqs = watchRequests(page);
  await page.goto("/tools/privacy/remove-photo-metadata");
  await page.waitForLoadState("networkidle");
  reqs.length = 0; // from here on, only requests caused by using the tool
  await page.locator('main input[type="file"]').setInputFiles(["tests/fixtures/photo-iphone-rot6.jpg", "tests/fixtures/photo.png", "tests/fixtures/photo-rot6.webp", "tests/fixtures/photo.heic"]);
  const items = page.locator(".mdr-item");
  await expect(items).toHaveCount(4);
  const jpg = items.filter({ hasText: "photo-iphone-rot6.jpg" });
  await expect(jpg.locator(".mdr-gps")).toContainText("This photo shows where it was taken: 51.50, −0.12");
  await expect(jpg).toContainText("Apple iPhone 15 Pro");
  await expect(jpg).toContainText("1 Jun 2024");
  await expect(jpg).toContainText("stays the right way up");
  await expect(items.filter({ hasText: "photo.heic" })).toContainText("HEIC/HEIF photos aren't supported yet");

  const dl = page.waitForEvent("download");
  await jpg.getByRole("button", { name: /Download clean copy/ }).click();
  const { readFile } = await import("node:fs/promises");
  const out = await readFile(await (await dl).path());
  const orig = await readFile("tests/fixtures/photo-iphone-rot6.jpg");
  expect(out.length).toBeLessThan(orig.length);

  // Display check in the real browser: upright (portrait) and identical pixels to the original.
  const cmp = await page.evaluate(async ([a, b]) => {
    const load = async (b64) => { const i = new Image(); i.src = `data:image/jpeg;base64,${b64}`; await i.decode(); return i; };
    const [x, y] = await Promise.all([load(a), load(b)]);
    const px = (img) => { const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight; const g = c.getContext("2d"); g.drawImage(img, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
    const p = px(x), q = px(y);
    return { w: y.naturalWidth, h: y.naturalHeight, same: p.length === q.length && p.every((v, i) => v === q[i]), corner: [...q.slice((y.naturalWidth - 4) * 4, (y.naturalWidth - 4) * 4 + 3)] };
  }, [orig.toString("base64"), out.toString("base64")]);
  expect(cmp.w).toBe(48); expect(cmp.h).toBe(96); // stored 96x48 landscape, shown 48x96 portrait
  expect(cmp.same).toBe(true);
  expect(cmp.corner[0]).toBeGreaterThan(200); expect(cmp.corner[2]).toBeLessThan(80); // yellow marker rotated to top-right

  const zip = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download all as ZIP" }).click();
  expect((await zip).suggestedFilename()).toBe("photos-clean.zip");

  // Only same-origin lazy JS chunks (exifr, zip) and the site's own fonts may load. No uploads, no data in URLs.
  expect(reqs.filter((r) => !/^(blob|data):/.test(r.url)).filter((r) => r.method !== "GET" || !/^http:\/\/localhost:\d+\/_astro\/[\w.-]+\.(js|woff2)$/.test(r.url))).toEqual([]);
  expectNoUserDataLeaves(page, reqs, { names: ["photo-iphone-rot6.jpg", "photo.png", "photo-rot6.webp", "photo.heic"], text: ["iPhone 15 Pro", "221B Baker Street"] });
});
