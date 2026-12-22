// Add a watermark: page basics, the watermark lands where asked with the chosen opacity, format kept, batch ZIP,
// clear errors, and nothing the user adds leaves the page.
import { readFile } from "node:fs/promises";
import { test, expect } from "./fixtures.js";
import { expectNoUserDataLeaves, fixture, hideDoneModal, watchRequests } from "./helpers.js";

const URL_ = "/tools/image/watermark-image";

/** Solid-colour image made in the browser. */
async function solid(page, w, h, colour, type = "image/png") {
  const b64 = await page.evaluate(async ([w, h, c, t]) => {
    const cv = new OffscreenCanvas(w, h), x = cv.getContext("2d");
    x.fillStyle = c; x.fillRect(0, 0, w, h);
    const u = new Uint8Array(await (await cv.convertToBlob({ type: t, quality: 1 })).arrayBuffer());
    let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
    return btoa(s);
  }, [w, h, colour, type]);
  return Buffer.from(b64, "base64");
}

/** Decode an image buffer in the page: size, type and RGBA at a few points. */
async function pixels(page, buf, mime, pts) {
  return page.evaluate(async ([b64, mime, pts]) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const bmp = await createImageBitmap(new Blob([bytes], { type: mime }));
    const c = new OffscreenCanvas(bmp.width, bmp.height), x = c.getContext("2d");
    x.drawImage(bmp, 0, 0);
    return { w: bmp.width, h: bmp.height, px: pts.map(([px, py]) => [...x.getImageData(px, py, 1, 1).data]) };
  }, [buf.toString("base64"), mime, pts]);
}

const photoInput = (page) => page.locator('input[type="file"][multiple]');

test.beforeEach(async ({ page }) => { await hideDoneModal(page); });

test("has its own H1 and canonical", async ({ page }) => {
  await page.goto(URL_);
  await expect(page.locator("h1")).toHaveText("Add a watermark to photos");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/tools\/image\/watermark-image$/);
});

test("logo watermark lands in the centre at 50% opacity, PNG stays PNG", async ({ page }) => {
  const reqs = watchRequests(page);
  await page.goto(URL_);
  const photo = await solid(page, 400, 300, "#808080");
  const logo = await solid(page, 100, 100, "#ff0000");
  await page.getByRole("radio", { name: "Logo" }).click();
  await page.locator('input[type="file"][accept*="svg"]').setInputFiles({ name: "brand-logo.png", mimeType: "image/png", buffer: logo });
  await expect(page.getByText("brand-logo.png")).toBeVisible();
  await page.getByRole("radio", { name: "Centre", exact: true }).check();
  await photoInput(page).setInputFiles({ name: "holiday-secret.png", mimeType: "image/png", buffer: photo });
  const dl = page.getByRole("button", { name: /Download holiday-secret-watermarked\.png/ });
  await expect(dl).toBeVisible({ timeout: 20000 });
  await expect(page.locator(".wm-prev canvas")).toBeVisible();
  const [d] = await Promise.all([page.waitForEvent("download"), dl.click()]);
  expect(d.suggestedFilename()).toBe("holiday-secret-watermarked.png");
  const r = await pixels(page, await readFile(await d.path()), "image/png", [[200, 150], [5, 5], [395, 295]]);
  expect([r.w, r.h]).toEqual([400, 300]);
  const [c, tl, br] = r.px;
  // 50% red over grey 128: about (192, 64, 64).
  expect(Math.abs(c[0] - 192)).toBeLessThan(6);
  expect(Math.abs(c[1] - 64)).toBeLessThan(6);
  expect(tl.slice(0, 3)).toEqual([128, 128, 128]);
  expect(br.slice(0, 3)).toEqual([128, 128, 128]);
  expectNoUserDataLeaves(page, reqs, { names: ["holiday-secret.png", "brand-logo.png"] });
});

test("text watermark changes pixels at its corner, JPG stays JPG, batch downloads a ZIP", async ({ page }) => {
  const reqs = watchRequests(page);
  await page.goto(URL_);
  await page.getByLabel("Watermark text").fill("SECRETMARK");
  await page.getByRole("button", { name: "Black", exact: true }).click();
  await page.getByRole("radio", { name: "Top left" }).check();
  const a = await solid(page, 600, 400, "#ffffff", "image/jpeg"), b = await solid(page, 300, 500, "#ffffff", "image/jpeg");
  await photoInput(page).setInputFiles([{ name: "one.jpg", mimeType: "image/jpeg", buffer: a }, { name: "two.jpg", mimeType: "image/jpeg", buffer: b }]);
  const one = page.getByRole("button", { name: "Download one-watermarked.jpg" });
  await expect(one).toBeVisible({ timeout: 20000 });
  const [d] = await Promise.all([page.waitForEvent("download"), one.click()]);
  const buf = await readFile(await d.path());
  expect(buf.subarray(0, 2).toString("hex")).toBe("ffd8"); // JPEG
  // The text sits in the top-left; scan a strip there for darkened pixels, and check the far corner is untouched.
  const pts = []; for (let x = 20; x < 200; x += 3) for (let y = 14; y < 60; y += 3) pts.push([x, y]);
  const r = await pixels(page, buf, "image/jpeg", [...pts, [590, 390]]);
  const far = r.px.pop();
  expect(Math.min(...r.px.map((p) => p[0]))).toBeLessThan(200);
  expect(far[0]).toBeGreaterThan(245);
  await expect(page.getByRole("button", { name: "Download two-watermarked.jpg" })).toBeVisible();
  const [z] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download all as ZIP" }).click()]);
  expect(z.suggestedFilename()).toBe("watermarked-images.zip");
  const zip = await readFile(await z.path());
  const eocd = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  expect(zip.readUInt16LE(eocd + 10)).toBe(2);
  expectNoUserDataLeaves(page, reqs, { names: ["one.jpg", "two.jpg"], text: ["SECRETMARK"] });
});

// HEIC to JPG naming is covered by the unit test (outputType); the fixture is a header-only HEIC, so it must fail clearly.
test("a broken HEIC gets a clear message", async ({ page }) => {
  await page.goto(URL_);
  await photoInput(page).setInputFiles(fixture("photo.heic"));
  await expect(page.getByText(/This HEIC photo could not be opened/)).toBeVisible({ timeout: 30000 });
});

test("corrupt and unsupported files get a clear message", async ({ page }) => {
  await page.goto(URL_);
  await photoInput(page).setInputFiles([{ name: "corrupt.jpg", mimeType: "image/jpeg", buffer: await readFile(fixture("corrupt.jpg")) }, { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") }]);
  await expect(page.getByText("This photo looks damaged or incomplete.")).toBeVisible({ timeout: 20000 });
  await expect(page.getByText(/This file is not an image we can open \(TXT\)/)).toBeVisible();
});
