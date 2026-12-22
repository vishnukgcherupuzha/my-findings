// Photo collage: page basics, exact export sizes per shape and long side, reordering by keyboard and buttons,
// clear errors, and no user data leaving the page.
import { readFile } from "node:fs/promises";
import { test, expect } from "./fixtures.js";
import { expectNoUserDataLeaves, fixture, hideDoneModal, watchRequests } from "./helpers.js";

const URL_ = "/tools/image/photo-collage";

async function solid(page, w, h, colour) {
  const b64 = await page.evaluate(async ([w, h, c]) => {
    const cv = new OffscreenCanvas(w, h), x = cv.getContext("2d");
    x.fillStyle = c; x.fillRect(0, 0, w, h);
    const u = new Uint8Array(await (await cv.convertToBlob({ type: "image/png" })).arrayBuffer());
    let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
    return btoa(s);
  }, [w, h, colour]);
  return Buffer.from(b64, "base64");
}
async function pixels(page, buf, pts) {
  return page.evaluate(async ([b64, pts]) => {
    const bmp = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))]));
    const c = new OffscreenCanvas(bmp.width, bmp.height), x = c.getContext("2d");
    x.drawImage(bmp, 0, 0);
    return { w: bmp.width, h: bmp.height, px: pts.map(([a, b]) => [...x.getImageData(Math.round(a * bmp.width), Math.round(b * bmp.height), 1, 1).data]) };
  }, [buf.toString("base64"), pts]);
}
async function saveCollage(page) {
  const [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save collage" }).click()]);
  return { name: d.suggestedFilename(), buf: await readFile(await d.path()) };
}
const isRed = (p) => p[0] > 200 && p[1] < 60 && p[2] < 60;
const isBlue = (p) => p[2] > 200 && p[0] < 60 && p[1] < 60;

test.beforeEach(async ({ page }) => { await hideDoneModal(page); });

test("has its own H1 and canonical", async ({ page }) => {
  await page.goto(URL_);
  await expect(page.locator("h1")).toHaveText("Photo collage maker");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/tools\/image\/photo-collage$/);
});

test("exports at the exact size for the shape and long side, and reorders by keyboard and buttons", async ({ page }) => {
  const reqs = watchRequests(page);
  await page.goto(URL_);
  const red = await solid(page, 300, 200, "#ff0000"), blue = await solid(page, 200, 300, "#0000ff");
  await page.locator('input[type="file"]').first().setInputFiles([{ name: "red-private.png", mimeType: "image/png", buffer: red }, { name: "blue-private.png", mimeType: "image/png", buffer: blue }]);
  await expect(page.getByRole("button", { name: /^Cell 1: red-private\.png/ })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Side by side, 2 photos" })).toBeChecked();

  // Square, 2048 px, JPG.
  await page.getByRole("radio", { name: "2048 px" }).click();
  let out = await saveCollage(page);
  expect(out.name).toBe("collage.jpg");
  expect(out.buf.subarray(0, 2).toString("hex")).toBe("ffd8");
  let r = await pixels(page, out.buf, [[0.25, 0.5], [0.75, 0.5]]);
  expect([r.w, r.h]).toEqual([2048, 2048]);
  expect(isRed(r.px[0])).toBe(true);
  expect(isBlue(r.px[1])).toBe(true);

  // Keyboard: select cell 1 and swap it with Shift+ArrowRight. 16:9 PNG at 4096.
  await page.getByRole("button", { name: /^Cell 1: red-private\.png/ }).focus();
  await page.keyboard.press("Shift+ArrowRight");
  await expect(page.getByRole("button", { name: /^Cell 1: blue-private\.png/ })).toBeVisible();
  await page.getByRole("radio", { name: "Wide 16:9" }).click();
  await page.getByRole("radio", { name: "PNG" }).click();
  await page.getByRole("radio", { name: "4096 px" }).click();
  out = await saveCollage(page);
  expect(out.name).toBe("collage.png");
  r = await pixels(page, out.buf, [[0.25, 0.5], [0.75, 0.5]]);
  expect([r.w, r.h]).toEqual([4096, 2304]);
  expect(isBlue(r.px[0])).toBe(true);
  expect(isRed(r.px[1])).toBe(true);
  await expect(page.getByRole("status").filter({ hasText: "4096 × 2304" })).toBeVisible();

  // Buttons: "Move earlier" on the selected (now cell 2) photo puts red back first. A4 portrait at 2048.
  await page.getByRole("button", { name: /^Cell 2: red-private\.png/ }).click();
  await page.getByRole("button", { name: "Move earlier" }).click();
  await expect(page.getByRole("button", { name: /^Cell 1: red-private\.png/ })).toBeVisible();
  await page.getByRole("radio", { name: "A4 portrait" }).click();
  await page.getByRole("radio", { name: "2048 px" }).click();
  out = await saveCollage(page);
  r = await pixels(page, out.buf, [[0.25, 0.5]]);
  expect([r.w, r.h]).toEqual([1448, 2048]);
  expect(isRed(r.px[0])).toBe(true);
  expectNoUserDataLeaves(page, reqs, { names: ["red-private.png", "blue-private.png"] });
});

test("an empty cell can be filled, and a bad file gets a clear message", async ({ page }) => {
  await page.goto(URL_);
  const red = await solid(page, 100, 100, "#ff0000");
  await page.locator('input[type="file"]').first().setInputFiles([{ name: "a.png", mimeType: "image/png", buffer: red }, { name: "corrupt.jpg", mimeType: "image/jpeg", buffer: await readFile(fixture("corrupt.jpg")) }]);
  await expect(page.getByText(/corrupt\.jpg: This photo looks damaged or incomplete\./)).toBeVisible();
  await expect(page.getByRole("button", { name: "Cell 2 is empty. Add a photo" })).toBeVisible();
  await page.locator('input[type="file"]').first().setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
  await expect(page.getByText(/notes\.txt: This file is not an image we can open/)).toBeVisible();
});
