// Blur faces (Picmend): page SEO, no-face flow with the on-device face finder, keyboard box editing, the check step,
// and pixel-level proof that solid cover and blur are baked in. No photos of real people: synthetic noise and the
// existing tiny fixtures only.
import exifr from "exifr";
import { test, expect } from "./fixtures.js";
import { fixture, hideDoneModal, watchRequests, expectNoUserDataLeaves } from "./helpers.js";

const URL_ = "/tools/image/blur-face";

/** Make a W×H PNG of random noise (transparent band of `clear` columns on the left) and keep its pixels in window.__orig. */
async function noisePng(page, W = 600, H = 300, clear = 90) {
  const b64 = await page.evaluate(([W, H, clear]) => {
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const x = c.getContext("2d"), d = x.createImageData(W, H);
    let s = 11; const rnd = () => ((s = (s * 1103515245 + 12345) >>> 0) >>> 16) & 255;
    for (let i = 0; i < W * H; i++) d.data.set([rnd(), rnd(), rnd(), i % W < clear ? 0 : 255], i * 4);
    x.putImageData(d, 0, 0);
    window.__orig = x.getImageData(0, 0, W, H).data;
    return c.toDataURL("image/png").split(",")[1];
  }, [W, H, clear]);
  return { name: "noise.png", mimeType: "image/png", buffer: Buffer.from(b64, "base64") };
}

/** The box's rect in image pixels, from its % position on the overlay. */
const boxRect = (box, W, H) => box.evaluate((el, [W, H]) => {
  const [l, t, w, h] = ["left", "top", "width", "height"].map((k) => parseFloat(el.style[k]));
  return { x: Math.round((l * W) / 100), y: Math.round((t * H) / 100), w: Math.round((w * W) / 100), h: Math.round((h * H) / 100) };
}, [W, H]);

/** Go to the check step, prove download is blocked until the tick, then download and return the bytes. */
async function checkAndDownload(page) {
  await page.getByRole("button", { name: "Check the result" }).click();
  await expect(page.getByRole("heading", { name: "Check the result" })).toBeVisible();
  const dlBtn = page.getByRole("button", { name: /^Download (PNG|JPG|WEBP)$/ });
  await expect(dlBtn).toBeDisabled();
  await page.getByRole("checkbox", { name: "I have checked that every face and plate is covered" }).check();
  await expect(dlBtn).toBeEnabled();
  const [dl] = await Promise.all([page.waitForEvent("download"), dlBtn.click()]);
  return { name: dl.suggestedFilename(), bytes: Buffer.concat(await (await dl.createReadStream()).toArray()) };
}

/** Compare the downloaded PNG with window.__orig inside and outside `rect`. */
const comparePixels = (page, bytes, rect) => page.evaluate(async ({ b64, rect }) => {
  const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  const x = c.getContext("2d"); x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data, o = window.__orig;
  let n = 0, same = 0, open = 0, black = 0, outN = 0, outSame = 0;
  for (let y = 0; y < c.height; y++) for (let xx = 0; xx < c.width; xx++) {
    const i = (y * c.width + xx) * 4, inside = xx >= rect.x && xx < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
    const eq = d[i] === o[i] && d[i + 1] === o[i + 1] && d[i + 2] === o[i + 2] && d[i + 3] === o[i + 3];
    if (inside) { n++; if (eq) same++; if (d[i + 3] !== 255) open++; if (!d[i] && !d[i + 1] && !d[i + 2] && d[i + 3] === 255) black++; }
    else if (o[i + 3] === 255) { outN++; if (eq) outSame++; }
  }
  return { w: c.width, h: c.height, n, same: same / n, open, black, outside: outSame / outN };
}, { b64: bytes.toString("base64"), rect });

test.beforeEach(async ({ page }) => { await hideDoneModal(page); });

test("blur face: own H1, canonical and plain words about plates and checking", async ({ page }) => {
  await page.goto(URL_);
  await expect(page.locator("h1")).toHaveText("Blur faces and number plates in a photo");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/tools\/image\/blur-face$/);
  await expect(page).toHaveTitle(/Blur Faces and Number Plates/);
  await expect(page.getByText("Number plates are not found automatically. Draw a box over each one.")).toBeVisible();
  // Its own tool page, not an editor preset.
  await expect(page.locator(".ie")).toHaveCount(0);
});

test("blur face: no faces found, then add, move, resize and delete a box by keyboard; nothing leaves the device", async ({ page }) => {
  const reqs = watchRequests(page);
  await page.goto(URL_);
  reqs.length = 0;
  await page.locator('input[type="file"]').setInputFiles(fixture("photo.png"));
  await expect(page.getByText(/Number plates are not found automatically/).first()).toBeVisible();
  await expect(page.getByText("Blur and pixelation can sometimes be partly reversed. Use solid cover for anything sensitive.")).toBeVisible();
  // The face finder says what it downloads and waits for consent.
  await page.getByRole("button", { name: /and start$|^Start$/ }).click();
  await expect(page.locator(".bf-faces")).toHaveText("No faces found. Add a box over any face you can see.", { timeout: 90_000 });

  await page.getByRole("button", { name: "Add box", exact: true }).click();
  const box = page.locator(".bf-box");
  await expect(box).toHaveCount(1);
  await expect(box).toBeFocused();
  await expect(page.getByRole("checkbox", { name: "Box 1" })).toBeChecked();
  const r0 = await boxRect(box, 96, 48);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowDown");
  const r1 = await boxRect(box, 96, 48);
  expect(r1).toEqual({ ...r0, x: r0.x + 1, y: r0.y + 1 });
  await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("Shift+ArrowLeft");
  const r2 = await boxRect(box, 96, 48);
  expect(r2).toEqual({ ...r1, w: r1.w - 2 });
  await page.keyboard.press("Space");
  await expect(page.getByRole("checkbox", { name: "Box 1" })).not.toBeChecked();
  await page.keyboard.press("Delete");
  await expect(box).toHaveCount(0);

  // A plate box is plate-shaped.
  await page.getByRole("button", { name: "Add number plate" }).click();
  const plate = await boxRect(page.locator(".bf-box.k-plate"), 96, 48);
  expect(plate.w / plate.h).toBeGreaterThan(3);
  await expect(page.getByRole("checkbox", { name: "Plate 1" })).toBeChecked();

  // Cross-links to Veilmend.
  await expect(page.locator(".bf-also").getByRole("link", { name: "screenshot scrubber" })).toHaveAttribute("href", "/tools/privacy/screenshot-scrubber");
  await expect(page.locator(".bf-also").getByRole("link", { name: "Remove photo metadata" })).toHaveAttribute("href", "/tools/privacy/remove-photo-metadata");

  expect(reqs.some((r) => r.url.includes("/ai/hf/") && r.url.includes("blaze_face"))).toBe(true); // model from this site
  expectNoUserDataLeaves(page, reqs, { names: ["photo.png"] });
});

test("blur face: solid cover replaces every pixel in the box, and download waits for the tick", async ({ page }) => {
  await page.goto(URL_);
  await page.locator('input[type="file"]').setInputFiles(await noisePng(page));
  await page.getByRole("button", { name: "Add box", exact: true }).click();
  const rect = await boxRect(page.locator(".bf-box"), 600, 300);
  await expect(page.getByRole("radio", { name: /Solid cover/ })).toBeChecked(); // recommended default
  const { name, bytes } = await checkAndDownload(page);
  expect(name).toBe("noise-blurred.png");
  const res = await comparePixels(page, bytes, rect);
  expect([res.w, res.h]).toEqual([600, 300]);
  expect(res.n).toBe(rect.w * rect.h);
  expect(res.black).toBe(res.n); // every pixel is the cover colour
  expect(res.outside).toBeGreaterThan(0.999); // the rest is untouched
});

test("blur face: blur leaves under 1% of original pixels, even at the edge and over transparency", async ({ page }) => {
  await page.goto(URL_);
  await page.locator('input[type="file"]').setInputFiles(await noisePng(page));
  await page.getByRole("button", { name: "Add box", exact: true }).click();
  const box = page.locator(".bf-box");
  await expect(box).toBeFocused();
  for (let i = 0; i < 45; i++) await page.keyboard.press("ArrowLeft"); // to the left edge, over the transparent band
  await page.getByRole("radio", { name: "Blur" }).check();
  await expect(page.locator(".bf-note")).toHaveClass(/warn/);
  const rect = await boxRect(box, 600, 300);
  expect(rect.x).toBe(0);
  const res = await comparePixels(page, (await checkAndDownload(page)).bytes, rect);
  expect(res.n).toBeGreaterThan(1000);
  expect(res.open).toBe(0);
  expect(res.same).toBeLessThan(0.01);
  expect(res.outside).toBeGreaterThan(0.999);
});

test("blur face: the saved JPG has no EXIF or location", async ({ page }) => {
  const src = fixture("photo-upright.jpg");
  expect(await exifr.parse(src)).toBeTruthy(); // the fixture does carry metadata
  await page.goto(URL_);
  await page.locator('input[type="file"]').setInputFiles(src);
  await page.getByRole("button", { name: "Add box", exact: true }).click();
  const { name, bytes } = await checkAndDownload(page);
  expect(name).toBe("photo-upright-blurred.jpg");
  expect([bytes[0], bytes[1]]).toEqual([0xff, 0xd8]);
  expect(bytes.includes(Buffer.from("Exif\0\0", "latin1"))).toBe(false);
  expect(await exifr.parse(bytes).catch(() => undefined)).toBeFalsy();
  expect(await exifr.gps(bytes).catch(() => undefined)).toBeFalsy();
});

test("blur face: several photos one at a time, and a broken file gets a plain error", async ({ page }) => {
  await page.goto(URL_);
  await page.locator('input[type="file"]').setInputFiles([fixture("photo.png"), fixture("corrupt.jpg"), fixture("transparent.png")]);
  await expect(page.getByText("Photo 1 of 3")).toBeVisible();
  await page.getByRole("button", { name: "Skip this photo" }).click();
  // The broken one is skipped with its reason, and the third opens.
  await expect(page.getByText("Photo 3 of 3")).toBeVisible();
  await expect(page.locator(".bf-queue li.s-error")).toContainText("damaged or incomplete");
  await expect(page.locator(".bf-queue li.s-skipped")).toContainText("photo.png");
});
