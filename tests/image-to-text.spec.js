// Image to text: real on-device OCR on pictures drawn in the page. Checks the text, copy, TXT downloads, the
// unsure-words list, errors, cancel, paste, that a language file loads only once that language is chosen,
// and that no image, text or file name leaves the page.
import { readFileSync } from "node:fs";
import { test, expect } from "./fixtures.js";
import { hideDoneModal, watchRequests, expectNoUserDataLeaves, fixture } from "./helpers.js";

test.beforeEach(({ page }) => hideDoneModal(page));
test.setTimeout(150_000);
const URL_ = "/tools/image/image-to-text";
const READ = 90_000;

/** Draw lines of text and return PNG bytes. `soft` draws tiny, grey, low-contrast text and scales it up (blurry). */
async function makeText(page, lines, { px = 34, font = "Arial, Helvetica, sans-serif", soft = 0 } = {}) {
  const b64 = await page.evaluate(async ([lines, px, font, soft]) => {
    const W = 1200, H = 80 + lines.length * px * 1.8;
    const draw = (c, k) => {
      const x = c.getContext("2d");
      x.fillStyle = soft ? "#c9c9c9" : "#fff"; x.fillRect(0, 0, c.width, c.height);
      x.fillStyle = soft ? "#8a8a8a" : "#111"; x.textBaseline = "top"; x.font = `${px * k}px ${font}`;
      lines.forEach((l, i) => x.fillText(l, 40 * k, (40 + i * px * 1.8) * k));
    };
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    if (!soft) draw(c, 1);
    else {
      const s = document.createElement("canvas"); s.width = Math.round(W * soft); s.height = Math.round(H * soft);
      draw(s, soft);
      const x = c.getContext("2d"); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high"; x.drawImage(s, 0, 0, W, H);
    }
    return c.toDataURL("image/png").split(",")[1];
  }, [lines, px, font, soft]);
  return Buffer.from(b64, "base64");
}

const ocrFile = (r) => r.url.replace(/^.*\//, "");

test("reads several pictures, copies, downloads TXT, and nothing leaves the page", async ({ page, context, browserName }) => {
  if (browserName === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const reqs = watchRequests(page);
  await page.goto(URL_);
  await expect(page.getByRole("heading", { level: 1, name: "Image to text (OCR)" })).toBeVisible();
  const before = reqs.length;
  const names = ["receipt-Zq7.png", "note-Kp3.png"];
  const a = ["Invoice number 2041", "Total due today"], b = ["Meeting moved to Thursday", "Bring the blue folder"];
  await page.locator('input[type="file"]:not([capture])').setInputFiles([
    { name: names[0], mimeType: "image/png", buffer: await makeText(page, a) },
    { name: names[1], mimeType: "image/png", buffer: await makeText(page, b) },
  ]);
  const t1 = page.getByRole("textbox", { name: `Text from ${names[0]}` }), t2 = page.getByRole("textbox", { name: `Text from ${names[1]}` });
  await expect(t1).toHaveValue(/Invoice number 2041/, { timeout: READ });
  await expect(t1).toHaveValue(/Total due today/);
  await expect(t2).toHaveValue(/Meeting moved to Thursday/, { timeout: READ });
  await expect(t2).toHaveAttribute("lang", "en");

  // Edit, then copy.
  await t1.fill("Invoice number 2041\nTotal due today, paid");
  await page.getByRole("button", { name: `Copy text from ${names[0]}` }).click();
  await expect(page.getByRole("button", { name: `Copy text from ${names[0]}` })).toHaveText("Copied");
  await expect(page.locator('[aria-live="polite"]').filter({ hasText: "Copied" })).toHaveCount(1);
  if (browserName === "chromium") expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("Invoice number 2041\nTotal due today, paid");

  // One TXT, then all in one TXT with a header per file.
  const read = async (dl) => Buffer.concat(await (await dl.createReadStream()).toArray()).toString("utf8");
  const [one] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: `Download text from ${names[1]} as TXT` }).click()]);
  expect(one.suggestedFilename()).toBe("note-Kp3.txt");
  expect(await read(one)).toContain("Bring the blue folder");
  const [all] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download all as TXT" }).click()]);
  expect(all.suggestedFilename()).toBe("image-text.txt");
  const txt = await read(all);
  expect(txt).toContain(`===== ${names[0]} =====\n\nInvoice number 2041\nTotal due today, paid`);
  expect(txt).toContain(`===== ${names[1]} =====`);
  expect(txt.indexOf(names[0])).toBeLessThan(txt.indexOf(names[1]));

  // Only the English data was fetched, from this site; nothing the user gave left the page.
  const after = reqs.slice(before);
  const data = after.filter((r) => /traineddata/.test(r.url)).map(ocrFile);
  expect(data).toEqual(["eng.traineddata.gz"]);
  expectNoUserDataLeaves(page, after, { names, text: ["Invoice number", "2041", "Thursday", "blue folder", "paid"] });
});

test("a language file is fetched only after that language is chosen", async ({ page }) => {
  const reqs = watchRequests(page);
  await page.goto(URL_);
  await page.locator('input[type="file"]:not([capture])').setInputFiles({ name: "hindi.png", mimeType: "image/png",
    buffer: await makeText(page, ["कृपया अपना नाम लिखें", "आज मौसम अच्छा है"], { font: '"Kohinoor Devanagari", "Noto Sans Devanagari", "Devanagari Sangam MN", sans-serif' }) });
  await expect(page.getByRole("textbox", { name: "Text from hindi.png" })).toBeVisible({ timeout: READ });
  expect(reqs.filter((r) => /hin\.traineddata|mal\.traineddata/.test(r.url))).toEqual([]);

  await page.getByRole("radio", { name: "Hindi" }).click();
  const ta = page.getByRole("textbox", { name: "Text from hindi.png" });
  await expect(ta).toHaveAttribute("lang", "hi", { timeout: READ });
  await expect.poll(() => reqs.filter((r) => /traineddata/.test(r.url)).map(ocrFile)).toEqual(["eng.traineddata.gz", "hin.traineddata.gz"]);
  expect(reqs.some((r) => /mal\.traineddata/.test(r.url))).toBe(false);
  expect(reqs.filter((r) => /traineddata/.test(r.url)).every((r) => new URL(r.url).origin === new URL(page.url()).origin)).toBe(true);
});

test("blurry text: unsure words are listed and the list jumps to them", async ({ page }) => {
  await page.goto(URL_);
  await page.locator('input[type="file"]:not([capture])').setInputFiles({ name: "blurry.png", mimeType: "image/png",
    buffer: await makeText(page, ["Quarterly revenue grew by eleven percent", "Shipments arrive on Wednesday afternoon", "Contact Margaret about the invoice"], { px: 30, soft: 0.2 }) });
  const heading = page.getByRole("heading", { name: /^\d+ words? may be wrong$/ });
  await expect(heading).toBeVisible({ timeout: READ });
  const chips = page.locator(".itx-unsure button");
  expect(await chips.count()).toBeGreaterThan(0);
  await chips.first().click();
  const region = page.getByRole("region", { name: "Text from blurry.png with unsure words highlighted" });
  await expect(region).toBeVisible();
  await expect(region.locator("mark.itx-lo").first()).toBeVisible();
  await expect(page.locator("mark.itx-lo:focus")).toHaveCount(1);
  await expect(page.getByText(/less than 60% sure/)).toBeVisible();
  // Back to the editable text.
  await page.getByRole("radio", { name: "Edit text" }).click();
  await expect(page.getByRole("textbox", { name: "Text from blurry.png" })).toBeVisible();
});

test("bad files get a plain message and don't stop the others", async ({ page }) => {
  await page.goto(URL_);
  const input = page.locator('input[type="file"]:not([capture])');
  const fx = (n) => ({ name: n, mimeType: "image/jpeg", buffer: readFileSync(fixture(n)) });
  await input.setInputFiles([fx("not-an-image.jpg"), fx("corrupt.jpg"), { name: "notes.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") },
    { name: "ok.png", mimeType: "image/png", buffer: await makeText(page, ["Hello again"]) }]);
  await expect(page.getByText("This file is not an image we can open (PDF).")).toBeVisible();
  await expect(page.getByText("This photo looks damaged or incomplete.").first()).toBeVisible({ timeout: READ });
  await expect(page.getByRole("textbox", { name: "Text from ok.png" })).toHaveValue(/Hello again/, { timeout: READ });
});

test("cancel stops the queue, and the rest can be read later", async ({ page }) => {
  // Hold the language file back for a moment so the reader is still loading when Cancel is pressed.
  await page.route("**/eng.traineddata.gz", async (r) => { await new Promise((ok) => setTimeout(ok, 2500)); await r.continue(); });
  await page.goto(URL_);
  const imgs = await Promise.all(["One", "Two", "Three"].map(async (w) => ({ name: `${w}.png`, mimeType: "image/png", buffer: await makeText(page, [w]) })));
  await page.locator('input[type="file"]:not([capture])').setInputFiles(imgs);
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("Stopped before it was read.").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Read the rest" })).toBeVisible();
  await page.getByRole("button", { name: "Read the rest" }).click();
  await expect(page.getByRole("textbox", { name: "Text from Three.png" })).toHaveValue(/Three/, { timeout: READ });
});

test("paste a picture, and the camera input is there", async ({ page, isMobile }) => {
  await page.goto(URL_);
  const cam = page.locator('input[type="file"][capture="environment"]');
  await expect(cam).toHaveAttribute("accept", "image/*");
  if (isMobile) await expect(page.getByRole("button", { name: "Take a photo" })).toBeVisible();
  const b64 = (await makeText(page, ["Pasted words here"])).toString("base64");
  await page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer(); dt.items.add(new File([bytes], "image.png", { type: "image/png" }));
    const ev = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(ev, "clipboardData", { value: dt });
    document.dispatchEvent(ev);
  }, b64);
  await expect(page.getByRole("textbox", { name: "Text from pasted-image.png" })).toHaveValue(/Pasted words here/, { timeout: READ });
});

test("HEIC goes through the shared decoder, with its own message when it can't be opened", async ({ page }) => {
  await page.goto(URL_);
  await page.locator('input[type="file"]:not([capture])').setInputFiles(fixture("photo.heic")); // 24-byte stub, not a real photo
  await expect(page.getByRole("alert").filter({ hasText: "This HEIC photo could not be opened." })).toBeVisible({ timeout: READ });
});
