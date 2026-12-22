// Scam link checker: messages, QR pictures, the three results, hostile text, and proof that a checked link is never
// opened, requested, made clickable or kept. Trick links use reserved names only.
import { deflateSync, crc32 } from "node:zlib";
import qrcode from "qrcode-generator";
import { test, expect } from "./fixtures.js";
import { expectNoUserDataLeaves, expectNothingKept, hideDoneModal, watchConsole, watchRequests } from "./helpers.js";

const URL_ = "/tools/privacy/scam-link-checker";
const MARK = "zqmarker7731";
const box = (page) => page.getByLabel("Link or message to check");
const go = (page) => page.getByRole("button", { name: "Check for warning signs" });
const verdict = (page) => page.locator(".slc-verdict h2");

/** A QR code as a PNG file. */
function qrPng(text, scale = 8) {
  const q = qrcode(0, "M"); q.addData(text); q.make();
  const n = q.getModuleCount(), size = (n + 8) * scale;
  const rows = Buffer.concat(Array.from({ length: size }, (_, y) => Buffer.from([0, ...Array.from({ length: size }, (_, x) => {
    const r = Math.floor(y / scale) - 4, c = Math.floor(x / scale) - 4;
    return r >= 0 && c >= 0 && r < n && c < n && q.isDark(r, c) ? 0 : 255;
  })])));
  const chunk = (type, data) => { const b = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(b.length + 8); out.writeUInt32BE(data.length); b.copy(out, 4); out.writeUInt32BE(crc32(b), b.length + 4); return out; };
  const head = Buffer.alloc(13); head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head[8] = 8;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
}
const picture = (name, buffer) => ({ name, mimeType: "image/png", buffer });

/** Nothing on the page may point at a checked link. */
const expectNotClickable = async (page) => {
  const bad = await page.evaluate((m) => [...document.querySelectorAll("*")].flatMap((el) => [...el.attributes].filter((a) => a.value.includes(m) || /\.example|\.test\b/.test(a.value)).map((a) => `${el.tagName} ${a.name}`)), MARK);
  expect(bad, "attributes holding a checked link").toEqual([]);
};

test.beforeEach(async ({ page }) => { await hideDoneModal(page); });

test("a whole message: real site name, reasons, never opened, never kept", async ({ page }) => {
  const reqs = watchRequests(page), lines = watchConsole(page);
  const popups = []; page.context().on("page", (p) => popups.push(p));
  await page.goto(URL_);
  await box(page).fill(`Royal Mail: pay £1.99 at https://royalmail.com.${MARK}.example/pay?id=1 or see https://www.evri.com/track`);
  await go(page).click();
  await expect(verdict(page)).toHaveText("Strong warning signs");
  await expect(verdict(page)).toBeFocused();
  const cards = page.locator(".slc-link");
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0).locator(".slc-site")).toHaveText(`${MARK}.example`);
  await expect(cards.nth(0).locator(".slc-full code")).toHaveText(`https://royalmail.com.${MARK}.example/pay?id=1`);
  await expect(cards.nth(0)).toContainText("Contains royalmail.com, but goes somewhere else");
  await expect(cards.nth(1)).toContainText("No warning signs found");
  await expect(cards.nth(1)).toContainText("This does not mean the link is safe.");
  await expect(cards.locator("a, iframe, img")).toHaveCount(0);
  // Clicking the text does nothing.
  await cards.nth(0).locator(".slc-site").click();
  await cards.nth(0).locator(".slc-full code").click();
  await expectNotClickable(page);
  expect(popups).toHaveLength(0);
  expect(new URL(page.url()).pathname).toBe(URL_);
  expectNoUserDataLeaves(page, reqs, { text: [MARK] });
  await expectNothingKept(page, lines, [MARK]);
});

test("the three results, and the caution that always comes with none", async ({ page }) => {
  await page.goto(URL_);
  for (const [text, want] of [["https://www.gov.uk/vehicle-tax", "No warning signs found"], ["https://bit.ly/abc", "Some warning signs"], ["https://p\u0430ypal.example", "Strong warning signs"]]) {
    await box(page).fill(text);
    await go(page).click();
    await expect(verdict(page)).toHaveText(want);
    await expect(page.locator(".slc-verdict").getByText("This does not mean the link is safe.")).toHaveCount(want.startsWith("No ") ? 1 : 0);
    const words = await page.locator(".slc-results").innerText();
    expect(words.replace("This does not mean the link is safe.", "")).not.toMatch(/\b(safe|verified|legit|legitimate)\b/i);
    if (want.startsWith("Some")) await expect(page.locator(".slc-link")).toContainText("the destination is hidden");
    if (want.startsWith("Strong")) await expect(page.locator(".slc-link")).toContainText("xn--");
    await page.getByRole("button", { name: "Check another" }).click();
    await expect(box(page)).toHaveValue("");
    await expect(box(page)).toBeFocused();
  }
});

test("a destination hidden inside another link", async ({ page }) => {
  await page.goto(URL_);
  await box(page).fill("https://www.google.com/url?q=https%3A%2F%2Fhsbc-verify.example%2Flogin");
  await go(page).click();
  await expect(verdict(page)).toHaveText("Strong warning signs");
  await expect(page.locator(".slc-hop .slc-site")).toHaveText("hsbc-verify.example");
  await expect(page.locator(".slc-hop")).toContainText("Uses the name HSBC");
});

test("QR code pictures: a link, plain text, no code, a broken file", async ({ page }) => {
  const reqs = watchRequests(page), lines = watchConsole(page);
  await page.goto(URL_);
  expect(reqs.filter((r) => /zxing/.test(r.url)), "code reader loads only when needed").toEqual([]);
  const input = page.locator(".slc input[type=file]");
  await input.setInputFiles(picture(`${MARK}-photo.png`, qrPng(`https://hmrc-refund.${MARK}.example/x`)));
  await expect(verdict(page)).toHaveText("Strong warning signs", { timeout: 20_000 });
  await expect(page.locator(".slc-site")).toHaveText(`${MARK}.example`);
  await expect(page.locator(".slc-meta")).toContainText("from the code in your picture");
  await expectNotClickable(page);
  await page.getByRole("button", { name: "Check another" }).click();

  await input.setInputFiles(picture("wifi.png", qrPng("WIFI:T:WPA;S:Cafe;P:latte;;")));
  await expect(page.getByRole("alert")).toContainText("no web link");
  await expect(box(page)).toHaveValue("WIFI:T:WPA;S:Cafe;P:latte;;");

  await input.setInputFiles(picture("blank.png", await page.screenshot({ clip: { x: 0, y: 0, width: 60, height: 40 } })));
  await expect(page.getByRole("alert")).toContainText("No QR code found");
  await input.setInputFiles(picture("bad.png", Buffer.from("not a picture")));
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByRole("alert")).not.toContainText("No QR code found");
  await input.setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
  await expect(page.getByRole("alert")).toBeVisible();
  expectNoUserDataLeaves(page, reqs, { names: [`${MARK}-photo.png`], text: [MARK] });
  await expectNothingKept(page, lines, [MARK]);
});

test("a QR code picture pasted from the clipboard", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "only Chromium lets a test build a paste with a file in it");
  await page.goto(URL_);
  await box(page).evaluate((el, b64) => {
    const dt = new DataTransfer();
    dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], "image.png", { type: "image/png" }));
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  }, qrPng("https://evri-fee.example/").toString("base64"));
  await expect(verdict(page)).toHaveText("Strong warning signs", { timeout: 20_000 });
});

test("hostile text: HTML, hidden characters, huge pastes, nothing to find", async ({ page }) => {
  const lines = watchConsole(page);
  await page.goto(URL_);
  await expect(go(page)).toBeDisabled();
  await box(page).fill("Nothing to see here.");
  await go(page).click();
  await expect(page.getByRole("alert")).toContainText("no web link");
  await expect(verdict(page)).toHaveCount(0);

  await box(page).fill("https://x.example/?q='><img/src=x/onerror=window.pwned=1> and https://roy\u200balmail.example/\u202efdp.exe");
  await go(page).click();
  await expect(verdict(page)).toHaveText("Strong warning signs");
  await expect(page.locator(".slc-results")).toContainText("https://roy[hidden]almail.example/[hidden]fdp.exe");
  expect(await page.evaluate(() => window.pwned)).toBeUndefined();
  await page.getByRole("button", { name: "Check another" }).click();

  await box(page).fill(`${Array.from({ length: 80 }, (_, i) => `https://site${i}.example/${"a".repeat(1000)}`).join(" ")} ${"x".repeat(200_000)}`);
  await go(page).click();
  await expect(verdict(page)).toHaveText("No warning signs found");
  await expect(page.locator(".vm-review")).toContainText("Not everything was checked");
  await expect(page.locator(".vm-review")).toContainText("first 50,000 characters");
  await expect(page.locator(".slc-link").first()).toContainText("Showing the first 600 of");
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(wide, "page scrolls sideways").toBeLessThanOrEqual(0);
  expect(lines.filter((l) => /error/i.test(l))).toEqual([]);
});

test("keyboard only, and official advice links", async ({ page }) => {
  await page.goto(URL_);
  await box(page).focus();
  await page.keyboard.type("hxxps://netflix-billing[.]example");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(verdict(page)).toHaveText("Strong warning signs");
  const again = page.getByRole("button", { name: "Check another" });
  await again.focus();
  await page.keyboard.press("Enter");
  await expect(box(page)).toBeFocused();

  const paid = page.locator(".slc-advice details", { hasText: "If you paid" });
  await paid.locator("summary").focus();
  await page.keyboard.press("Enter");
  await expect(paid).toContainText("0300 123 2040");
  const hrefs = await page.locator(".slc-advice a").evaluateAll((as) => as.map((a) => `${a.href} ${a.rel}`));
  expect(hrefs.length).toBeGreaterThan(8);
  for (const h of hrefs) expect(h).toMatch(/^https:\/\/\S+ noopener noreferrer$/);
});

test("leaving the page clears everything", async ({ page }) => {
  await page.goto(URL_);
  await box(page).fill(`https://${MARK}.example`);
  await go(page).click();
  await expect(verdict(page)).toBeVisible();
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
  await expect(verdict(page)).toHaveCount(0);
  await expect(box(page)).toHaveValue("");
  expect(await page.content()).not.toContain(MARK);
});

test("an iPhone HEIC picture gets an answer, never a page that hangs", async ({ page }) => {
  await page.goto("/tools/privacy/scam-link-checker");
  await page.locator('main input[type="file"]').setInputFiles("tests/fixtures/heic-to-jpg/photo-120x80.heic");
  // Safari's engine can open HEIC, so it looks for a code; the others say it can't be opened.
  await expect(page.getByText(/This HEIC photo could not be opened|No QR code found/)).toBeVisible({ timeout: 15_000 });
});

test("names an address hidden two links deep", async ({ page }) => {
  await page.goto(URL_);
  const inner = `https://www.google.com/url?q=${encodeURIComponent("https://royalmail.parcel-fee.example/pay")}`;
  await box(page).fill(`https://www.google.com/url?q=${encodeURIComponent(inner)}`);
  await go(page).click();
  await expect(verdict(page)).toHaveText("Strong warning signs");
  await expect(page.locator(".slc-hop")).toHaveCount(2);
  await expect(page.locator(".slc-hop").last()).toContainText("parcel-fee.example");
  await expectNotClickable(page);
});
