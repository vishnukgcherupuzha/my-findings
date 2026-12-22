// The three converter landing pages (heic-to-jpg, webp-to-jpg, png-to-jpg): own copy and SEO, real conversions,
// upright output, the PNG fill colour, clear error rows, ZIP, and proof that no file name leaves the page.
// Fixtures: tests/fixtures/heic-to-jpg/photo-120x80.heic (made with macOS sips from a synthetic gradient),
// tests/fixtures/webp-to-jpg/*.webp (made with sharp/libwebp; photo-rot6.webp is 96×48 with EXIF orientation 6,
// because the shared tests/fixtures/photo-rot6.webp has two VP8X chunks and no browser can decode it). Run with PORT=4501 npx playwright test tests/convert-pages.spec.js
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { test, expect } from "./fixtures.js";
import { expectNoUserDataLeaves, fixture, hideDoneModal, openStable, upload, watchRequests } from "./helpers.js";
import { getVariant } from "../src/picmendVariants.js";

const SLUGS = ["heic-to-jpg", "webp-to-jpg", "png-to-jpg"];
const url = (slug) => `/tools/image/${slug}`;
// setInputFiles can't mix paths and buffers, so fixtures go in as buffers when a test adds a made-up file.
const asBuffer = async (name, mimeType) => ({ name: name.split("/").at(-1), mimeType, buffer: await readFile(fixture(name)) });
const row = (page, name) => page.locator(".pm-li", { has: page.locator(".pm-li-name", { hasText: name }) });

test.beforeEach(async ({ page }) => { await hideDoneModal(page); });

/** Click a row's Download button and return the file's bytes. */
async function download(page, outName) {
  const btn = page.getByRole("button", { name: `Download ${outName}` });
  await expect(btn).toBeVisible({ timeout: 30_000 });
  const [dl] = await Promise.all([page.waitForEvent("download"), btn.click()]);
  expect(dl.suggestedFilename()).toBe(outName);
  return readFile(await dl.path());
}

/** Width, height, top-left (`px`) and top-right (`tr`) pixels of a downloaded JPG, as the browser sees it. */
async function inspect(page, buf) {
  expect([...buf.subarray(0, 3)], "a JPG file").toEqual([0xff, 0xd8, 0xff]);
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/jpeg;base64,${b64}`;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const x = c.getContext("2d");
    x.drawImage(img, 0, 0);
    const at = (px, py) => [...x.getImageData(px, py, 1, 1).data.slice(0, 3)];
    return { w: img.naturalWidth, h: img.naturalHeight, px: at(1, 1), tr: at(c.width - 2, 1) };
  }, buf.toString("base64"));
}

/** Entry names in a ZIP, from its central directory. */
function zipNames(buf) {
  const names = [];
  for (let i = 0; i + 46 <= buf.length; i++) {
    if (buf.readUInt32LE(i) !== 0x02014b50) continue;
    const n = buf.readUInt16LE(i + 28), extra = buf.readUInt16LE(i + 30), comment = buf.readUInt16LE(i + 32);
    names.push(buf.subarray(i + 46, i + 46 + n).toString("utf8"));
    i += 45 + n + extra + comment;
  }
  return names;
}

for (const slug of SLUGS) {
  test(`${slug}: its own H1, title, canonical and limits`, async ({ page }) => {
    const v = getVariant(slug);
    await page.goto(url(slug));
    await expect(page.locator("h1")).toHaveText(v.h1);
    await expect(page).toHaveTitle(new RegExp(`^${v.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`${url(slug)}/?$`));
    await expect(page.getByText("metadata are removed").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "What it can't do" })).toBeVisible();
    for (const l of v.limits) await expect(page.getByText(l, { exact: true })).toBeVisible();
    // Linked both ways with the general converter.
    await expect(page.locator(`a[href="/tools/image/convert-image"]`).first()).toBeAttached();
    await page.goto(url("convert-image"));
    await expect(page.locator(`a[href="${url(slug)}"]`).first()).toBeAttached();
  });
}

test("each converter page has its own copy", async () => {
  const vs = SLUGS.map(getVariant);
  for (const key of ["title", "description", "h1", "sub"]) expect(new Set(vs.map((v) => v[key])).size).toBe(3);
  // No paragraph, step or answer is the same text with only the format name swapped.
  const norm = (s) => s.replace(/\b(HEIC|HEIF|WebP|PNG|iPhone)\b/gi, "X");
  const texts = vs.map((v) => [...v.intro, ...v.steps, ...v.faq.map(([q, a]) => q + a), ...v.limits].map(norm));
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) expect(texts[i].filter((t) => texts[j].includes(t))).toEqual([]);
  expect(JSON.stringify(vs)).not.toMatch(/guarantee/i);
});

test("heic-to-jpg: an iPhone HEIC photo becomes a JPG, damaged and wrong files get a clear row", async ({ page }) => {
  const reqs = watchRequests(page);
  await page.goto(url("heic-to-jpg"));
  await expect(page.getByText("Drop HEIC or HEIF photos to turn them into JPG")).toBeVisible();
  await upload(page, [fixture("heic-to-jpg/photo-120x80.heic"), fixture("photo.heic"), fixture("photo.png")]);
  const out = await inspect(page, await download(page, "photo-120x80.jpg"));
  expect([out.w, out.h]).toEqual([120, 80]);
  await expect(row(page, "photo.heic").locator(".pm-li-err")).toHaveText(/HEIC photo could not be opened/);
  await expect(row(page, "photo.png").locator(".pm-li-err")).toHaveText("This tool takes HEIC or HEIF files. This one is PNG.");
  await expect(page.getByRole("slider", { name: "Quality" })).toHaveValue("90");
  expectNoUserDataLeaves(page, reqs, { names: ["photo-120x80.heic", "photo-120x80", "photo.heic", "photo.png"] });
});

test("webp-to-jpg: ZIP has every converted file, damaged and wrong files get a row", async ({ page }) => {
  const reqs = watchRequests(page);
  await page.goto(url("webp-to-jpg"));
  await upload(page, [await asBuffer("webp-to-jpg/photo-rot6.webp", "image/webp"), await asBuffer("webp-to-jpg/still-64x40.webp", "image/webp"),
    { name: "broken.webp", mimeType: "image/webp", buffer: Buffer.from("RIFF\x10\0\0\0WEBPVP8 \x04\0\0\0junk", "latin1") },
    await asBuffer("corrupt.jpg", "image/jpeg")]);
  expect((await inspect(page, await download(page, "still-64x40.jpg"))).w).toBe(64);
  await expect(row(page, "broken.webp").locator(".pm-li-err")).toHaveText("This photo looks damaged or incomplete.");
  await expect(row(page, "corrupt.jpg").locator(".pm-li-err")).toHaveText("This tool takes WebP files. This one is JPG.");
  await expect(page.getByRole("button", { name: "Download photo-rot6.jpg" })).toBeVisible();
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download all as ZIP" }).click()]);
  expect(dl.suggestedFilename()).toBe("converted-images.zip");
  expect(zipNames(await readFile(await dl.path())).sort()).toEqual(["photo-rot6.jpg", "still-64x40.jpg"]);
  expectNoUserDataLeaves(page, reqs, { names: ["photo-rot6", "still-64x40", "broken.webp", "corrupt.jpg"] });
});

// Chrome and Firefox ignore EXIF orientation in WebP; Safari applies it. Needs handoff/A.md patch 2 (core.decode
// calls uprightWebp). Remove `.fixme` once the lead has applied it.
test("webp-to-jpg: a WebP with EXIF orientation 6 comes out upright in every browser", async ({ page }) => {
  await page.goto(url("webp-to-jpg"));
  await upload(page, fixture("webp-to-jpg/photo-rot6.webp"));
  const rot = await inspect(page, await download(page, "photo-rot6.jpg"));
  expect([rot.w, rot.h], "stored 96×48 with EXIF orientation 6").toEqual([48, 96]);
  // Stored: red left half, blue right half, yellow square top-left. Turned 90° clockwise: red on top, yellow top-right.
  expect(rot.tr[0] > 200 && rot.tr[1] > 200 && rot.tr[2] < 80, `top-right ${rot.tr} is yellow`).toBe(true);
  expect(rot.px[0] > 180 && rot.px[2] < 100, `top-left ${rot.px} is red`).toBe(true);
});

test("webp-to-jpg: a transparent WebP shows the background choice", async ({ page }) => {
  await page.goto(url("webp-to-jpg"));
  await expect(page.getByRole("radiogroup", { name: "Background for transparent areas" })).toHaveCount(0);
  const logo = await sharp(fixture("transparent.png")).webp({ lossless: true }).toBuffer();
  await upload(page, { name: "sticker.webp", mimeType: "image/webp", buffer: logo });
  await expect(page.getByRole("radiogroup", { name: "Background for transparent areas" })).toBeVisible({ timeout: 30_000 });
  await expect(row(page, "sticker.jpg")).toContainText("transparency filled");
});

// Needs the ConvertImage per-file note (docs/tasks/2026-12-22-picmend-expansion/handoff/A.md, patch 1).
// Remove `.fixme` once the lead has applied it.
test("webp-to-jpg: an animated WebP converts its first frame and says so", async ({ page }) => {
  await page.goto(url("webp-to-jpg"));
  await upload(page, [fixture("webp-to-jpg/animated-64x40.webp"), fixture("webp-to-jpg/still-64x40.webp")]);
  await expect(row(page, "animated-64x40.jpg")).toContainText("Animated WebP: only the first frame is kept", { timeout: 30_000 });
  await expect(row(page, "still-64x40.jpg")).not.toContainText("Animated");
  const out = await inspect(page, await download(page, "animated-64x40.jpg"));
  expect([out.w, out.h]).toEqual([64, 40]);
  expect(out.px[0], "first frame is the red one").toBeGreaterThan(150);
});

test("png-to-jpg: transparent PNG with a black fill has a black corner, ZIP works", async ({ page }) => {
  const reqs = watchRequests(page);
  await page.goto(url("png-to-jpg"));
  const fill = page.getByRole("radiogroup", { name: "Background for transparent areas" });
  await expect(fill).toBeVisible();
  await expect(fill.getByRole("radio", { name: "White" })).toBeChecked();
  await fill.getByText("Black", { exact: true }).click();
  await expect(fill.getByRole("radio", { name: "Black" })).toBeChecked();
  await upload(page, [fixture("transparent.png"), fixture("photo.png"), fixture("not-an-image.jpg")]);
  const out = await inspect(page, await download(page, "transparent.jpg"));
  expect([out.w, out.h]).toEqual([128, 128]);
  for (const c of out.px) expect(c, `corner pixel ${out.px} is black`).toBeLessThan(16);
  await expect(row(page, "not-an-image.jpg").locator(".pm-li-err")).toHaveText("This tool takes PNG files. This one is JPG.");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download all as ZIP" }).click()]);
  expect(zipNames(await readFile(await dl.path())).sort()).toEqual(["photo.jpg", "transparent.jpg"]);
  expectNoUserDataLeaves(page, reqs, { names: ["transparent.png", "photo.png", "not-an-image.jpg"] });
});

test("convert-image: a rotated iPhone JPG comes out upright; corrupt and non-image files get a clear row", async ({ page }) => {
  const reqs = watchRequests(page);
  await page.goto(url("convert-image"));
  await upload(page, [fixture("photo-iphone-rot6.jpg"), fixture("corrupt.jpg"), fixture("not-an-image.jpg")]);
  const out = await inspect(page, await download(page, "photo-iphone-rot6.jpg"));
  expect([out.w, out.h], "stored 96×48 with EXIF orientation 6").toEqual([48, 96]);
  await expect(row(page, "corrupt.jpg").locator(".pm-li-err")).toHaveText("This photo looks damaged or incomplete.");
  await expect(row(page, "not-an-image.jpg").locator(".pm-li-err")).toHaveText("This photo looks damaged or incomplete.");
  expectNoUserDataLeaves(page, reqs, { names: ["photo-iphone-rot6", "corrupt.jpg", "not-an-image.jpg"] });
});

for (const slug of SLUGS) {
  for (const theme of ["light", "dark"]) {
    test(`${slug} look ${theme}`, async ({ page }) => {
      await openStable(page, url(slug), theme);
      await expect(page).toHaveScreenshot(`${slug}-${theme}.png`, { fullPage: true, timeout: 20_000 });
    });
  }
}
