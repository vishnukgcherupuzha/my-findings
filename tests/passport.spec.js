// Passport photo maker and the passport photo sizes reference page. There are no photos of real people in the
// fixtures (and we don't add any), so the face finder is tested on the no-face path: it must say so, and the user
// must still be able to place the guides and export.
import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import { test, expect } from "./fixtures.js";
import { fixture, hideDoneModal, watchRequests, expectNoUserDataLeaves } from "./helpers.js";

test.beforeEach(({ page }) => hideDoneModal(page));

const BANNED = /\b(guaranteed?|approved?|compliant)\b/i;
const MAKER = "/tools/image/passport-photo-maker";

/** Width, height and JFIF density of a JPEG, read from its bytes. */
function jpegInfo(buf) {
  let i = 2, dpi = null;
  if (buf[2] === 0xff && buf[3] === 0xe0 && buf.toString("latin1", 6, 10) === "JFIF") dpi = { units: buf[13], x: buf.readUInt16BE(14), y: buf.readUInt16BE(16) };
  while (i < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const m = buf[i + 1], len = buf.readUInt16BE(i + 2);
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7), dpi };
    i += 2 + len;
  }
  return null;
}
async function download(page, button) {
  const dl = page.waitForEvent("download");
  await button.click();
  const d = await dl;
  return { name: d.suggestedFilename(), buf: await readFile(await d.path()) };
}
/** A drawn, synthetic face (no real person): hair, skin, eyes with brows, mouth, neck and shoulders on a plain wall. */
async function syntheticFace(page, tiltDeg = 0) {
  const b64 = await page.evaluate(async (t) => {
    const c = new OffscreenCanvas(600, 800), x = c.getContext("2d");
    x.fillStyle = "#f4f4f2"; x.fillRect(0, 0, 600, 800);
    x.translate(300, 400); x.rotate((t * Math.PI) / 180); x.translate(-300, -400);
    x.fillStyle = "#3a3f55"; x.beginPath(); x.ellipse(300, 800, 230, 160, 0, 0, 7); x.fill();
    x.fillStyle = "#d9a582"; x.fillRect(260, 520, 80, 120);
    x.fillStyle = "#2b1d14"; x.beginPath(); x.ellipse(300, 330, 150, 175, 0, 0, 7); x.fill();
    const g = x.createRadialGradient(290, 380, 20, 300, 400, 160); g.addColorStop(0, "#f0c4a2"); g.addColorStop(1, "#c98e6a");
    x.fillStyle = g; x.beginPath(); x.ellipse(300, 400, 120, 155, 0, 0, 7); x.fill();
    for (const ex of [255, 345]) {
      x.fillStyle = "#fff"; x.beginPath(); x.ellipse(ex, 370, 22, 11, 0, 0, 7); x.fill();
      x.fillStyle = "#3b2a1e"; x.beginPath(); x.arc(ex, 370, 9, 0, 7); x.fill();
      x.strokeStyle = "#3b2414"; x.lineWidth = 6; x.beginPath(); x.moveTo(ex - 26, 342); x.quadraticCurveTo(ex, 332, ex + 26, 342); x.stroke();
    }
    x.strokeStyle = "#a86e50"; x.lineWidth = 5; x.beginPath(); x.moveTo(300, 380); x.lineTo(290, 440); x.lineTo(310, 445); x.stroke();
    x.fillStyle = "#a8474a"; x.beginPath(); x.ellipse(300, 485, 36, 10, 0, 0, 7); x.fill();
    const blob = await c.convertToBlob({ type: "image/png" });
    const u = new Uint8Array(await blob.arrayBuffer());
    let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
    return btoa(s);
  }, tiltDeg);
  return { name: "synthetic-face.png", mimeType: "image/png", buffer: Buffer.from(b64, "base64") };
}
async function openPhoto(page) {
  await page.locator('input[type="file"]').setInputFiles(fixture("photo.png"));
  await expect(page.locator(".pp-canvas")).toBeVisible();
}

test("maker: presets switch sizes, no-face photo still exports exact sizes and true-size sheets, nothing leaves", async ({ page }) => {
  const reqs = watchRequests(page);
  await page.goto(MAKER);
  await expect(page.getByRole("heading", { level: 1, name: "Passport photo maker" })).toBeVisible();
  const doc = page.getByRole("combobox", { name: "Document" });
  await expect(page.locator(".pp-facts")).toContainText("35 × 45 mm, 413 × 531 px at 300 dpi");
  await expect(page.locator(".pp-facts")).toContainText("29 to 34 mm, chin to crown");
  await doc.selectOption("us-print");
  await expect(page.locator(".pp-facts")).toContainText("2 × 2 in (51 × 51 mm), 600 × 600 px at 300 dpi");
  await doc.selectOption("india-online");
  await expect(page.locator(".pp-facts")).toContainText("630 × 810 px");
  await expect(page.locator(".pp-src")).toContainText("last checked 22 December 2026");
  await doc.selectOption("uk-print");

  await openPhoto(page);
  // No face in this photo: the finder says so and leaves the guides to the user.
  await page.getByRole("button", { name: "Find my face" }).click();
  await expect(page.getByText("No face found, place the guides yourself")).toBeVisible({ timeout: 30_000 });
  const crown = page.getByRole("slider", { name: "Top of head guide" });
  const before = Number(await crown.getAttribute("aria-valuenow"));
  await crown.focus();
  await page.keyboard.press("Shift+ArrowDown");
  await expect.poll(async () => Number(await crown.getAttribute("aria-valuenow"))).toBeGreaterThan(before);
  await expect(page.locator(".pp-checks")).toContainText("too few pixels"); // a 96 x 48 photo is far too small
  await expect(page.locator(".pp-checks")).toContainText("Tilt not checked because no face was found");

  let f = await download(page, page.getByRole("button", { name: /^Photo \(JPG, 413 × 531 px\)/ }));
  expect(f.name).toBe("passport-uk-print.jpg");
  expect(jpegInfo(f.buf)).toEqual({ w: 413, h: 531, dpi: { units: 1, x: 300, y: 300 } });

  f = await download(page, page.getByRole("button", { name: "4 × 6 in sheet as JPG" }));
  expect(jpegInfo(f.buf)).toMatchObject({ w: 1200, h: 1800 });
  f = await download(page, page.getByRole("button", { name: "A4 sheet as JPG" }));
  expect(jpegInfo(f.buf)).toMatchObject({ w: 2480, h: 3508 });

  for (const [name, w, h] of [["4 × 6 in sheet as PDF", 288, 432], ["A4 sheet as PDF", 595.28, 841.89]]) {
    f = await download(page, page.getByRole("button", { name }));
    const pdf = await PDFDocument.load(f.buf);
    expect(pdf.getPageCount()).toBe(1);
    const size = pdf.getPage(0).getSize();
    expect(size.width).toBeCloseTo(w, 1);
    expect(size.height).toBeCloseTo(h, 1);
  }

  await doc.selectOption("us-print");
  f = await download(page, page.getByRole("button", { name: /^Photo \(JPG, 600 × 600 px\)/ }));
  expect(jpegInfo(f.buf)).toMatchObject({ w: 600, h: 600 });
  await doc.selectOption("india-online");
  f = await download(page, page.getByRole("button", { name: /^Photo \(JPG, 630 × 810 px\)/ }));
  expect(f.name).toBe("passport-india-online-630x810.jpg");
  expect(jpegInfo(f.buf)).toMatchObject({ w: 630, h: 810 });
  await expect(page.getByRole("button", { name: /sheet as PDF/ })).toHaveCount(0); // digital uploads get no print sheet

  expect(await page.evaluate(() => document.body.innerText)).not.toMatch(BANNED);
  expectNoUserDataLeaves(page, reqs, { names: ["photo.png"] });
});

test("maker: a synthetic drawn face is found, cropped to the head band and checked for tilt", async ({ page }) => {
  const reqs = watchRequests(page);
  await page.goto(MAKER);
  await page.locator('input[type="file"]').setInputFiles(await syntheticFace(page, 8));
  await page.getByRole("button", { name: "Find my face" }).click();
  await expect(page.getByText("Face found.")).toBeVisible({ timeout: 30_000 });
  const checks = page.locator(".pp-checks");
  await expect(checks).toContainText(/Head height 31\.5 mm/); // the suggested crop puts the head mid-band
  await expect(checks).toContainText("Your head is tilted by about");
  await page.getByRole("button", { name: "Straighten" }).click();
  await expect(checks).toContainText("Your eyes are level.");
  await expect(checks).toContainText("Enough pixels for this size.");
  const f = await download(page, page.getByRole("button", { name: /^Photo \(JPG, 413 × 531 px\)/ }));
  expect(jpegInfo(f.buf)).toMatchObject({ w: 413, h: 531 });
  expectNoUserDataLeaves(page, reqs, { names: ["synthetic-face.png"] });
});

test("maker: non-official mode warns about edits and never labels its files as passport photos", async ({ page }) => {
  await page.goto(MAKER);
  await page.getByRole("radio", { name: "CV, ID badge or other non-official use" }).click();
  await expect(page.getByText("Passport offices can reject edited photos. Use the default mode for passports and visas.")).toBeVisible();
  await openPhoto(page);
  await page.getByRole("button", { name: "Change background" }).click();
  await expect(page.getByRole("button", { name: /Download .* and start|Start/ })).toBeVisible(); // consent first, nothing downloaded yet
  const f = await download(page, page.getByRole("button", { name: /^Photo \(JPG/ }));
  expect(f.name).toBe("photo-35x45mm.jpg");
  for (const b of await page.getByRole("button", { name: /sheet as/ }).all()) expect(await b.getAttribute("aria-label")).not.toMatch(/passport/i);
});

test("maker: unsupported and corrupt files get a plain error", async ({ page }) => {
  await page.goto(MAKER);
  await page.locator('input[type="file"]').setInputFiles(fixture("sample.pdf"));
  await expect(page.getByRole("alert")).toHaveText("This file is not an image we can open (PDF).");
  await page.locator('input[type="file"]').setInputFiles(fixture("corrupt.jpg"));
  await expect(page.getByRole("alert")).toHaveText("This photo looks damaged or incomplete.");
});

test("maker: usable at 360 px wide", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto(MAKER);
  await openPhoto(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await expect(page.getByRole("button", { name: /^Photo \(JPG/ })).toBeVisible();
});

test("sizes page: a reference table from the presets, a link to the maker, no tool", async ({ page }) => {
  await page.goto("/tools/image/passport-photo-size");
  await expect(page.getByRole("heading", { level: 1, name: "Passport photo sizes: UK, US and India" })).toBeVisible();
  const rows = page.locator(".pps-t tbody tr");
  await expect(rows).toHaveCount(5);
  await expect(rows.filter({ hasText: "UK passport, printed photo" })).toContainText("413 × 531 at 300 dpi");
  await expect(rows.filter({ hasText: "US passport, printed photo" })).toContainText("25 to 35 mm");
  await expect(rows.filter({ hasText: "online upload" })).toContainText("630 × 810");
  await expect(rows.filter({ hasText: "UK passport, digital" })).toContainText("Not published".toLowerCase());
  await expect(page.getByRole("link", { name: "Make one with the passport photo maker" })).toHaveAttribute("href", "/tools/image/passport-photo-maker");
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
  const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(ld.join("")).toContain('"@type":"Article"');
  expect(ld.join("")).not.toContain('"@type":"WebApplication"');
  expect(await page.evaluate(() => document.body.innerText)).not.toMatch(BANNED);
});
