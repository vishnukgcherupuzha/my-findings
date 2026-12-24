// "Tap any line to change it" on a phone: one tap types, near misses count, and handles don't get in the way.
import { test, expect } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { blockAnalytics, fixture, hideDoneModal } from "./helpers.js";

test.use({ viewport: { width: 393, height: 659 }, hasTouch: true, isMobile: async ({ browserName }, provide) => provide(browserName !== "firefox"), serviceWorkers: "block" });
test.skip(({ browserName }) => browserName === "firefox", "Playwright has no phone mode for Firefox");

const SHORT = "Total", MEDIUM = "Invoice number 1042", LONG = "Payment is due within thirty days of the date on this invoice, thank you.";
const lineOf = (page, text) => page.locator(".pe-it.k-text", { hasText: text });
const editing = (page) => page.locator(".pe-it.editing");
const done = (page) => page.getByRole("button", { name: "Done", exact: true }).tap();

test.beforeEach(async ({ page }) => {
  await blockAnalytics(page);
  await hideDoneModal(page);
  const doc = await PDFDocument.create();
  for (let n = 0; n < 2; n++) {
    const pg = doc.addPage([595, 842]);
    if (!n) [SHORT, MEDIUM, LONG].forEach((t, i) => pg.drawText(t, { x: 60, y: 700 - i * 80, size: 11 }));
  }
  await page.goto("/tools/pdf/pdf-editor");
  await page.locator('input[type="file"]').first().setInputFiles({ name: "a.pdf", mimeType: "application/pdf", buffer: Buffer.from(await doc.save()) });
  await expect(page.locator(".pe-page")).toHaveCount(2, { timeout: 30_000 });
  await page.getByRole("button", { name: "Got it" }).click();
  // Real taps go to screen positions, so the window must sit where a phone shows it.
  await page.evaluate(() => scrollTo(0, 0));
});

/** Where a line is once scrolling and zooming have settled. */
async function boxOf(page, text) {
  let box, last;
  await expect.poll(async () => { last = JSON.stringify(box); box = await lineOf(page, text).boundingBox(); return box?.y > 0 && JSON.stringify(box) === last; }, { intervals: [60] }).toBe(true);
  return box;
}
/** Tap at a share of the line's width, `below` px under it (0 = on the line). */
async function tapLine(page, text, share = 0.5, below = 0) {
  const r = await boxOf(page, text);
  await page.touchscreen.tap(r.x + r.width * share, below ? r.y + r.height + below : r.y + r.height / 2);
}
/** A finger press, move and release sent as touch pointer events. */
async function drag(target, dx, dy) {
  await target.evaluate((el, [dx, dy]) => {
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const fire = (type, k) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, isPrimary: true, pointerType: "touch", button: 0, clientX: x + dx * k, clientY: y + dy * k }));
    fire("pointerdown", 0); fire("pointermove", 0.5); fire("pointermove", 1); fire("pointerup", 1);
  }, [dx, dy]);
}

for (const [name, text] of [["short", SHORT], ["medium", MEDIUM], ["long", LONG]]) {
  test(`one tap on a ${name} line starts typing, wherever it lands`, async ({ page }) => {
    for (const share of [0.1, 0.5, 0.9]) {
      await tapLine(page, text, share);
      await expect(editing(page)).toHaveText(text);
      await expect(editing(page)).toBeFocused();
      await done(page);
      await expect(editing(page)).toHaveCount(0);
      await page.touchscreen.tap(330, 480); // empty page: deselect
      await expect(page.locator(".pe-it.sel")).toHaveCount(0);
    }
    await tapLine(page, text);
    await page.keyboard.type("ZZ");
    await done(page);
    await expect(page.locator(".pe-it.k-text", { hasText: "ZZ" })).toHaveCount(1);
  });
}

test("a tap just beside a line edits it, a tap far from text does not", async ({ page }) => {
  await tapLine(page, MEDIUM, 0.5, 10);
  await expect(editing(page)).toHaveText(MEDIUM);
  await done(page);
  await page.touchscreen.tap(330, 480);
  await expect(page.locator(".pe-it.sel")).toHaveCount(0);
  await expect(editing(page)).toHaveCount(0);
});

test("after Done the line can be tapped again, moved and resized", async ({ page }) => {
  const line = lineOf(page, SHORT);
  await tapLine(page, SHORT);
  await done(page);
  await expect(line).toHaveClass(/\bsel\b/);
  await tapLine(page, SHORT); // the resize handle covers this short line
  await expect(editing(page)).toHaveText(SHORT);
  await done(page);
  await expect(line.locator(".h.se")).toBeVisible();

  const at = await line.boundingBox();
  await drag(line, 60, 40);
  await expect.poll(async () => Math.round((await line.boundingBox()).x - at.x)).toBeGreaterThan(50);
  await expect(editing(page)).toHaveCount(0);

  const was = (await line.boundingBox()).height;
  await drag(line.locator(".h.se"), 20, 20);
  await expect.poll(async () => (await line.boundingBox()).height).toBeGreaterThan(was + 10);
  await expect(editing(page)).toHaveCount(0);
});

test("tapping another line while typing keeps the first change", async ({ page }) => {
  await tapLine(page, SHORT);
  await expect(editing(page)).toBeFocused();
  await page.keyboard.type("ZZ");
  await page.waitForTimeout(500); // longer than a double tap
  await lineOf(page, MEDIUM).tap();
  await expect(editing(page)).toHaveText(MEDIUM);
  await expect(lineOf(page, "ZZ")).toHaveCount(1);
});

test("a swipe that starts on a line scrolls and does not edit", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "only Chromium can send a real swipe");
  const r = await boxOf(page, LONG), canvas = page.locator(".pe-canvas");
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.synthesizeScrollGesture", { x: r.x + r.width / 2, y: r.y + r.height / 2, yDistance: -150, gestureSourceType: "touch" });
  await expect.poll(() => canvas.evaluate((el) => el.scrollTop)).toBeGreaterThan(80);
  await expect(page.locator(".pe-it.editing, .pe-it.sel")).toHaveCount(0);
});

test("an image is only selected by a tap", async ({ page }) => {
  await page.locator('input[type="file"][accept*="image"]').first().setInputFiles(fixture("image.png"));
  const img = page.locator(".pe-it.k-image");
  await expect(img).toBeVisible();
  await page.touchscreen.tap(20, 600);
  await img.tap();
  await expect(img).toHaveClass(/\bsel\b/);
  await expect(editing(page)).toHaveCount(0);
});

test("a double tap opens the line too, and keeps it open", async ({ page }) => {
  for (const text of [SHORT, LONG]) {
    const r = await boxOf(page, text), x = r.x + r.width * 0.9, y = r.y + r.height / 2;
    await page.touchscreen.tap(x, y);
    await page.touchscreen.tap(x, y);
    await page.waitForTimeout(600);
    await expect(editing(page)).toHaveText(text);
    await expect(editing(page)).toBeFocused();
    await done(page);
    await page.touchscreen.tap(330, 480);
  }
});

test('a PDF titled "undefined" gets its file name, or its heading', async ({ page }) => {
  const doc = await PDFDocument.create();
  doc.setTitle("undefined");
  const pg = doc.addPage([595, 842]);
  pg.drawText("Employment letter", { x: 60, y: 760, size: 20 });
  pg.drawText("To whom it may concern", { x: 60, y: 700, size: 11 });
  const buffer = Buffer.from(await doc.save()), input = page.locator('input[type="file"]').first(), title = page.getByLabel("Document title").first();
  await input.setInputFiles({ name: "My letter.pdf", mimeType: "application/pdf", buffer });
  await expect(title).toHaveValue("My letter");
  await input.setInputFiles({ name: "undefined.pdf", mimeType: "application/pdf", buffer });
  await expect(title).toHaveValue("Employment letter");
  // Rewriting that heading takes the old words out of the name too.
  await page.evaluate(() => scrollTo(0, 0));
  await tapLine(page, "Employment letter");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Notice");
  await done(page);
  await expect(title).toHaveValue("Document");
});
