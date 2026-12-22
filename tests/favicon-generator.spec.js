// Favicon generator: page basics, every file in the ZIP has the right size and type, the ICO directory parses,
// the Apple icon is opaque, the manifest and snippet are right, errors are clear, and nothing leaves the page.
import { readFile } from "node:fs/promises";
import { test, expect } from "./fixtures.js";
import { expectNoUserDataLeaves, fixture, hideDoneModal, watchRequests } from "./helpers.js";
import { parseIco } from "../src/lib/image/favicon-generator/ico.js";

const URL_ = "/tools/image/favicon-generator";

/** Entries of a stored (uncompressed) ZIP, as made by src/lib/zip.js. */
function unzip(buf) {
  const out = {};
  for (let o = 0; buf.readUInt32LE(o) === 0x04034b50;) {
    const size = buf.readUInt32LE(o + 18), nl = buf.readUInt16LE(o + 26), xl = buf.readUInt16LE(o + 28);
    const name = buf.subarray(o + 30, o + 30 + nl).toString("utf8");
    out[name] = buf.subarray(o + 30 + nl + xl, o + 30 + nl + xl + size);
    o += 30 + nl + xl + size;
  }
  return out;
}
const pngSize = (b) => (b.readUInt32BE(0) === 0x89504e47 ? [b.readUInt32BE(16), b.readUInt32BE(20)] : null);

async function logoPng(page) {
  const b64 = await page.evaluate(async () => {
    const c = new OffscreenCanvas(600, 400), x = c.getContext("2d");
    x.fillStyle = "#e03"; x.beginPath(); x.arc(300, 200, 180, 0, Math.PI * 2); x.fill(); // transparent corners
    const u = new Uint8Array(await (await c.convertToBlob({ type: "image/png" })).arrayBuffer());
    let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
    return btoa(s);
  });
  return Buffer.from(b64, "base64");
}
async function alphaAt(page, buf, x, y) {
  return page.evaluate(async ([b64, x, y]) => {
    const bmp = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: "image/png" }));
    const c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext("2d"); g.drawImage(bmp, 0, 0);
    return g.getImageData(x, y, 1, 1).data[3];
  }, [buf.toString("base64"), x, y]);
}
const download = async (page) => {
  const [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download ZIP" }).click()]);
  expect(d.suggestedFilename()).toBe("favicons.zip");
  return unzip(await readFile(await d.path()));
};

test.beforeEach(async ({ page }) => { await hideDoneModal(page); });

test("has its own H1 and canonical", async ({ page }) => {
  await page.goto(URL_);
  await expect(page.locator("h1")).toHaveText("Favicon generator");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/tools\/image\/favicon-generator$/);
});

test("an image makes every file at the right size, with a valid ICO and an opaque Apple icon", async ({ page }) => {
  const reqs = watchRequests(page);
  await page.goto(URL_);
  await page.locator('input[type="file"]').setInputFiles({ name: "acme-secret-logo.png", mimeType: "image/png", buffer: await logoPng(page) });
  await expect(page.getByText("acme-secret-logo.png, 600 × 400 px")).toBeVisible();
  for (const n of [16, 32, 48, 180]) await expect(page.getByRole("img", { name: new RegExp(`^${n} by ${n} pixel icon`) })).toBeVisible();
  await page.getByLabel("Site name").fill("Acme Tea");
  await page.getByLabel("Short name").fill("Acme");
  const z = await download(page);
  expect(Object.keys(z).sort()).toEqual(["android-chrome-192x192.png", "android-chrome-512x512.png", "apple-touch-icon.png", "favicon-16x16.png", "favicon-32x32.png", "favicon-html.txt", "favicon.ico", "site.webmanifest"]);
  expect(pngSize(z["favicon-16x16.png"])).toEqual([16, 16]);
  expect(pngSize(z["favicon-32x32.png"])).toEqual([32, 32]);
  expect(pngSize(z["apple-touch-icon.png"])).toEqual([180, 180]);
  expect(pngSize(z["android-chrome-192x192.png"])).toEqual([192, 192]);
  expect(pngSize(z["android-chrome-512x512.png"])).toEqual([512, 512]);
  const ico = parseIco(z["favicon.ico"]);
  expect(ico.type).toBe(1);
  expect(ico.entries.map((e) => [e.w, e.h, e.bpp, e.png])).toEqual([[16, 16, 32, true], [32, 32, 32, true], [48, 48, 32, true]]);
  for (const e of ico.entries) expect(pngSize(Buffer.from(z["favicon.ico"].subarray(e.offset, e.offset + e.bytes)))).toEqual([e.w, e.h]);
  expect(await alphaAt(page, z["apple-touch-icon.png"], 0, 0)).toBe(255); // opaque
  expect(await alphaAt(page, z["android-chrome-512x512.png"], 0, 0)).toBe(0); // transparency kept elsewhere
  const m = JSON.parse(z["site.webmanifest"].toString("utf8"));
  expect(m).toMatchObject({ name: "Acme Tea", short_name: "Acme", display: "standalone" });
  expect(m.icons.map((i) => i.src)).toEqual(["/android-chrome-192x192.png", "/android-chrome-512x512.png"]);
  const html = z["favicon-html.txt"].toString("utf8");
  expect(html).toContain('<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">');
  await expect(page.getByLabel("Paste this into your page's <head>")).toHaveValue(html);
  expectNoUserDataLeaves(page, reqs, { names: ["acme-secret-logo.png"], text: ["Acme Tea"] });
});

test("a letter on a colour makes an opaque set", async ({ page }) => {
  await page.goto(URL_);
  await page.getByRole("radio", { name: "A letter or emoji" }).click();
  await page.getByLabel("Letter or emoji, up to 2 characters").fill("Q");
  await page.getByRole("radio", { name: "Circle" }).click();
  await expect(page.getByRole("img", { name: /^48 by 48 pixel icon/ })).toBeVisible();
  const z = await download(page);
  expect(pngSize(z["android-chrome-512x512.png"])).toEqual([512, 512]);
  expect(await alphaAt(page, z["android-chrome-512x512.png"], 256, 256)).toBe(255);
  expect(await alphaAt(page, z["android-chrome-512x512.png"], 2, 2)).toBe(0); // circle leaves the corners clear
  expect(await alphaAt(page, z["apple-touch-icon.png"], 0, 0)).toBe(255);
});

test("corrupt and unsupported files get a clear message", async ({ page }) => {
  await page.goto(URL_);
  await page.locator('input[type="file"]').setInputFiles(fixture("corrupt.jpg"));
  await expect(page.getByRole("alert")).toHaveText("This photo looks damaged or incomplete.");
  await page.locator('input[type="file"]').setInputFiles({ name: "readme.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
  await expect(page.getByRole("alert")).toContainText("This file is not an image we can open");
  await expect(page.getByRole("button", { name: "Download ZIP" })).toBeDisabled();
});
