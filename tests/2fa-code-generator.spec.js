// 2FA code generator: RFC 6238 codes at a fixed time, links, QR pictures, refusals, hidden key, clearing and no leaks.
// Keys are the RFC's own test keys, put together at run time.
import { test, expect } from "./fixtures.js";
import qrcode from "qrcode-generator";
import { expectNothingKept, expectNoUserDataLeaves, watchConsole, watchRequests } from "./helpers.js";

const URL = "/tools/privacy/2fa-code-generator";
const b32 = (s) => { const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits = [...Buffer.from(s)].map((b) => b.toString(2).padStart(8, "0")).join(""); while (bits.length % 5) bits += "0"; return bits.match(/.{5}/g).map((x) => A[parseInt(x, 2)]).join(""); };
const seed = (n) => b32("1234567890".repeat(7).slice(0, n));
const SHA1 = seed(20), SHA256 = seed(32), SHA512 = seed(64);
const link = (secret, more = "", type = "totp") => `otpauth://${type}/Example%20Shop:marker-user-5512?secret=${secret}&issuer=Example%20Shop${more}`;
const field = (page) => page.getByLabel("Setup key or otpauth:// link");
const code = (page) => page.getByTestId("code");
const at = (page, s) => page.clock.setFixedTime(new Date(s * 1000));

/** A QR code as a BMP picture: no image library needed. */
function qrPicture(texts) {
  const s = 6, q = 4, ms = texts.map((t) => { const m = qrcode(0, "M"); m.addData(t); m.make(); return m; });
  const size = Math.max(...ms.map((m) => m.getModuleCount())) + q * 2, w = size * s * ms.length, h = size * s, row = Math.ceil(w * 3 / 4) * 4;
  const b = Buffer.alloc(54 + row * h, 255);
  b.write("BM"); b.writeUInt32LE(b.length, 2); b.writeUInt32LE(0, 6); b.writeUInt32LE(54, 10); b.writeUInt32LE(40, 14); b.writeInt32LE(w, 18); b.writeInt32LE(h, 22); b.writeUInt16LE(1, 26); b.writeUInt16LE(24, 28); b.fill(0, 30, 54);
  ms.forEach((m, k) => {
    for (let y = 0; y < m.getModuleCount() * s; y++) for (let x = 0; x < m.getModuleCount() * s; x++)
      if (m.isDark(Math.floor(y / s), Math.floor(x / s))) b.fill(0, 54 + (h - 1 - y - q * s) * row + (x + q * s + k * size * s) * 3, 54 + (h - 1 - y - q * s) * row + (x + q * s + k * size * s) * 3 + 3);
  });
  return b;
}

test("2FA codes: key, settings, countdown, hidden key and no leaks", async ({ page }) => {
  const lines = watchConsole(page), reqs = watchRequests(page);
  await at(page, 59);
  await page.goto(URL);
  await expect(page.locator(".tgx .vm-review")).toContainText("weakens two-step login");
  await field(page).fill(SHA1.toLowerCase().match(/.{4}/g).join(" "));
  await expect(code(page)).toHaveText("287082");
  await expect(page.getByTestId("next")).toHaveText("359152");
  await expect(page.locator(".tgx-left")).toHaveText("Changes in 1 second");
  await expect(field(page)).toHaveAttribute("type", "password");
  expect(await page.content()).not.toContain(SHA1);

  await page.getByRole("button", { name: "8 digits" }).click();
  await expect(code(page)).toHaveText("94287082");
  await at(page, 1111111109);
  await expect(code(page)).toHaveText("07081804");
  await field(page).fill(SHA256); await page.getByLabel("Hash").selectOption("SHA-256");
  await expect(code(page)).toHaveText("68084774");
  await field(page).fill(SHA512); await page.getByLabel("Hash").selectOption("SHA-512");
  await expect(code(page)).toHaveText("25091201");
  await page.getByLabel("Seconds per code").fill("0");
  await expect(page.getByRole("alert")).toContainText("Use a whole number from 5 to 3600");
  await expect(code(page)).toHaveCount(0);
  await page.getByLabel("Seconds per code").fill("60");
  await expect(code(page)).toBeVisible();

  // Keyboard: show and hide the key.
  await page.getByRole("button", { name: "Show setup key" }).focus();
  await page.keyboard.press("Enter");
  await expect(field(page)).toHaveAttribute("type", "text");
  await page.keyboard.press("Enter");
  await expect(field(page)).toHaveAttribute("type", "password");

  expectNoUserDataLeaves(page, reqs, { text: [SHA1, SHA256, SHA512, "25091201"] });
  await expectNothingKept(page, lines, [SHA1, SHA256, SHA512, "25091201"]);

  await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pagehide")));
  await expect(field(page)).toHaveValue("");
  await expect(code(page)).toHaveCount(0);
  await expect(page.getByLabel("Seconds per code")).toHaveValue("30");
});

test("2FA codes: setup links and clear refusals", async ({ page }) => {
  await at(page, 1234567890);
  await page.goto(URL);
  await field(page).fill(link(SHA256, "&algorithm=SHA256&digits=8&period=30"));
  await expect(code(page)).toHaveText("91819424");
  await expect(page.locator(".tgx-who")).toHaveText("Example Shop · marker-user-5512");
  await expect(page.getByLabel("Hash")).toHaveValue("SHA-256");
  await field(page).fill(SHA1); // the link's settings go with the link
  await expect(code(page)).toHaveText("005924");

  for (const [value, message] of [
    [link(SHA1, "&counter=0", "hotp"), "counter-based (HOTP)"], ["otpauth-migration://offline?data=AAAA", "Google Authenticator export code"],
    ["MZXW0189", "letters A to Z and the numbers 2 to 7"], ["https://example.com/x", "isn't a setup key or a setup link"], [link(SHA1, "&digits=7"), "6 or 8 digits"],
    [link("", "").replace("secret=&", ""), "no key in it"], ['<img src=x onerror="window.__x=1">', "letters A to Z"],
  ]) {
    await field(page).fill(value);
    await expect(page.locator(".tgx [role=alert]")).toContainText(message);
    await expect(code(page)).toHaveCount(0);
  }
  expect(await page.evaluate(() => window.__x)).toBeUndefined();
  await page.getByRole("button", { name: "Clear" }).click();
  await expect(page.locator(".tgx [role=alert]")).toHaveCount(0);
});

test("2FA codes: QR code pictures", async ({ page }) => {
  const lines = watchConsole(page), reqs = watchRequests(page);
  await at(page, 2000000000);
  await page.goto(URL);
  const input = page.locator(".tgx input[type=file]"), alert = page.locator(".tgx [role=alert]");
  const pic = (texts, name = "marker-qr-5512.bmp") => ({ name, mimeType: "image/bmp", buffer: qrPicture(texts) });
  expect(reqs.some((r) => /zxing/.test(r.url))).toBe(false); // the reader loads only when a picture is opened
  await input.setInputFiles(pic([link(SHA1, "&digits=8")]));
  await expect(code(page)).toHaveText("69279037", { timeout: 20_000 });
  await expect(field(page)).toHaveAttribute("type", "password");
  await input.setInputFiles(pic(["https://example.com/"]));
  await expect(alert).toContainText("isn't a two-step login setup code");
  await input.setInputFiles(pic([link(SHA1), link(SHA256)]));
  await expect(alert).toContainText("more than one setup code");
  await input.setInputFiles(pic(["otpauth-migration://offline?data=AAAA"]));
  await expect(alert).toContainText("export code");
  await input.setInputFiles({ name: "x.txt", mimeType: "text/plain", buffer: Buffer.from("no") });
  await expect(alert).toContainText("not an image");
  await input.setInputFiles({ name: "x.png", mimeType: "image/png", buffer: Buffer.from("broken") });
  await expect(alert).toContainText("damaged");
  expectNoUserDataLeaves(page, reqs, { names: ["marker-qr-5512.bmp"], text: [SHA1, SHA256, "marker-user-5512"] });
  await expectNothingKept(page, lines, [SHA1, SHA256, "marker-user-5512"]);
});
