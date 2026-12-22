// ID photo protector, with made-up specimens drawn at test time (fixtures/id-specimens.mjs), under the real security policy.
// Proves: covered pixels are solid, the stamp crosses the picture even at its faintest, the PDF holds one flat picture per
// page and nothing else, the EXIF and GPS are gone, the number can't be found in or read back from the saved files, and
// nothing leaves the page or is kept.
import { inflateSync } from "node:zlib";
import { PDFDocument, PDFName, PDFRawStream } from "pdf-lib";
import { test, expect } from "./fixtures.js";
import { expectNoUserDataLeaves, expectNothingKept, fixture, hideDoneModal, watchConsole, watchRequests } from "./helpers.js";
import { addExif, specimenPng } from "./fixtures/id-specimens.mjs";
import { metadataBlocks } from "../src/lib/privacy/clean-export.js";

const URL_ = "/tools/privacy/protect-id-photo";
const NAME = "Zebedee Marker passport.png"; // a name that must not turn up anywhere
test.describe.configure({ timeout: 150_000 });
test.beforeEach(({ page }) => hideDoneModal(page));

const input = (page) => page.locator('main input[type="file"]');
const png = async (kind, o) => { const s = await specimenPng(kind, o); return { ...s, file: { name: NAME, mimeType: "image/png", buffer: s.png } }; };
const read = async (page) => {
  await expect(page.locator(".idp-img")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".idp-reading")).toHaveCount(0, { timeout: 100_000 });
};
const group = (page, name) => page.locator(".idp-kinds > li").filter({ has: page.getByRole("heading", { name: new RegExp(`^${name}`) }) });
async function open(page, files) {
  await page.goto(URL_);
  await input(page).setInputFiles(files);
  await expect(page.getByRole("heading", { name: "Cover what they don't need" })).toBeVisible({ timeout: 30_000 });
}
async function stampAndCheck(page, purpose = "Rental") {
  await page.getByRole("button", { name: "Next: add the stamp" }).click();
  await page.locator(".idp-chips label", { hasText: purpose }).click();
  await page.getByRole("button", { name: "Next: check it" }).click();
}
async function saveCopy(page, button = "Save the copy") {
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: button }).click()]);
  return { name: dl.suggestedFilename(), bytes: Buffer.concat(await (await dl.createReadStream()).toArray()) };
}
/** Decode a picture in the browser and look at regions: spread of values inside, and how it differs from another picture. */
const look = (page, bytes, regions, before) => page.evaluate(async ({ b64, before, regions }) => {
  const un = (s) => new Blob([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))]);
  const draw = async (s) => { const bm = await createImageBitmap(un(s)); const c = document.createElement("canvas"); c.width = bm.width; c.height = bm.height; const x = c.getContext("2d"); x.drawImage(bm, 0, 0); return x; };
  const a = await draw(b64), b = before && (await draw(before)), out = { w: a.canvas.width, h: a.canvas.height };
  for (const [name, r] of Object.entries(regions)) {
    const box = [r.x, r.y, r.w, r.h].map(Math.round), d = a.getImageData(...box).data, o = b?.getImageData(...box).data;
    let max = 0, changed = 0;
    for (let i = 0; i < d.length; i += 4) { max = Math.max(max, d[i], d[i + 1], d[i + 2]); if (o && Math.abs(d[i] - o[i]) + Math.abs(d[i + 1] - o[i + 1]) + Math.abs(d[i + 2] - o[i + 2]) > 40) changed++; }
    out[name] = { max, changed: changed / (d.length / 4) };
  }
  return out;
}, { b64: bytes.toString("base64"), before: before?.toString("base64"), regions });
/** Every way the text could sit in the bytes as plain text. */
const holds = (buf, s) => ["latin1", "utf16le"].some((e) => buf.includes(Buffer.from(s, e))) || buf.includes(Buffer.from(s, "utf16le").swap16()) || buf.toString("latin1").toUpperCase().includes(Buffer.from(s).toString("hex").toUpperCase());

test("covers the number and coded lines, stamps, and saves a clean JPG", async ({ page }) => {
  const lines = watchConsole(page), reqs = watchRequests(page);
  const s = await png("passport");
  await page.goto(URL_);
  await expect(page.getByText("Your own ID only.")).toBeVisible();
  // A JPG with a GPS position, a camera name and the number in its description.
  const jpg = Buffer.from(await page.evaluate(async (b64) => {
    const bm = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))])), c = document.createElement("canvas");
    c.width = bm.width; c.height = bm.height; c.getContext("2d").drawImage(bm, 0, 0);
    return c.toDataURL("image/jpeg", 0.95).split(",")[1];
  }, s.png.toString("base64")), "base64");
  const dirty = addExif(jpg, { description: `Passport ${s.number}` });
  expect(metadataBlocks(dirty)).toContain("EXIF");
  expect(holds(dirty, s.number)).toBe(true);
  await input(page).setInputFiles({ name: NAME.replace("png", "jpg"), mimeType: "image/jpeg", buffer: dirty });
  await read(page);

  await expect(group(page, "Document number").getByRole("checkbox")).toBeChecked();
  await expect(group(page, "Coded lines").getByRole("checkbox")).toBeChecked();
  await expect(group(page, "Coded lines")).toContainText("repeat your number, name and date of birth");
  await expect(group(page, "Barcodes")).toContainText("None found");
  await expect(page.getByText("Look over the whole picture yourself.")).toBeVisible();

  await page.getByRole("button", { name: "Next: add the stamp" }).click();
  await expect(page.getByRole("button", { name: "Next: check it" })).toBeDisabled(); // no stamp, no copy
  await page.locator(".idp-chips label", { hasText: "Rental" }).click();
  const when = new Date().toLocaleDateString("en-GB", { month: "short" }).slice(0, 3);
  await expect(page.locator(".idp-says")).toContainText(`For rental application only, ${when} ${new Date().getFullYear()}`);
  await page.getByLabel(/Who are you sending it to/).fill("Zebedee Marker Lettings");
  await expect(page.locator(".idp-says")).toContainText("For rental application only, Zebedee Marker Lettings, ");
  await page.getByRole("button", { name: "Next: check it" }).click();

  await expect(page.getByText("A stamp discourages misuse. It can't prevent it.")).toBeVisible();
  await expect(page.getByText("Some checks need an unmarked copy")).toBeVisible();
  const button = page.getByRole("button", { name: "Save the copy" }), tick = page.getByLabel("I've checked every page");
  await expect(button).toBeDisabled();
  await tick.check();
  await expect(button).toBeEnabled();
  // Any change afterwards has to be checked again.
  await page.getByRole("button", { name: "Back to the stamp" }).click();
  await page.getByRole("button", { name: "Red" }).click();
  await page.getByRole("button", { name: "Next: check it" }).click();
  await expect(tick).not.toBeChecked();
  await tick.check();

  const out = await saveCopy(page);
  expect(out.name).toBe("id-copy.jpg");
  await expect(page.getByText("Saved id-copy.jpg.")).toBeVisible();
  expect(metadataBlocks(out.bytes)).toEqual([]);
  for (const t of [s.number, ...s.mrz, "Exif", "GPS", "TESTCAM", "Zebedee", "Marker"]) expect(holds(out.bytes, t), t).toBe(false);

  const r = await look(page, out.bytes, s.regions, s.png);
  expect([r.w, r.h]).toEqual([1400, 986]);
  expect(r.mrz.max).toBeLessThan(12); // solid black, allowing for JPG rounding
  const n = s.regions.number, text = { x: n.x, y: n.y + 4, w: 170, h: n.h - 8 }; // the letters themselves
  expect((await look(page, out.bytes, { text })).text.max).toBeLessThan(12);
  expect(r.portrait.changed).toBeGreaterThan(0.05); // the stamp runs over the photo
  expect(r.name.changed).toBeLessThan(0.6); // and leaves the name readable

  expectNoUserDataLeaves(page, reqs, { names: [NAME, "Zebedee Marker passport.jpg"], text: [s.number, "Zebedee", s.mrz[1]] });
  await expectNothingKept(page, lines, [s.number, "Zebedee", "id-copy"]);

  // Open the saved file again: the readers that found the number before find nothing now.
  await page.getByRole("button", { name: "Start over" }).click();
  await input(page).setInputFiles({ name: "again.jpg", mimeType: "image/jpeg", buffer: out.bytes });
  await read(page);
  for (const g of ["Coded lines", "Barcodes"]) await expect(group(page, g), g).toContainText("None found");
  // The stamp crossing a date can look like a number. What matters: nothing is found where the real number was.
  const at = await page.locator(".ssx-box").evaluateAll((els) => els.map((e) => ["left", "top", "width", "height"].map((k) => parseFloat(e.style[k]) / 100)));
  for (const [x, y, w, h] of at) expect(x * r.w < n.x + n.w && (x + w) * r.w > n.x && y * r.h < n.y + n.h && (y + h) * r.h > n.y, "found again under the cover").toBe(false);
});

test("both sides of a card become one flat PDF with nothing else in it", async ({ page }) => {
  const front = await png("card-front"), back = await png("card-back");
  await open(page, [front.file]);
  await page.getByRole("button", { name: "Add the other side" }).click({ trial: true });
  await input(page).setInputFiles([back.file]);
  await expect(page.getByRole("button", { name: "Page 2" })).toHaveAttribute("aria-pressed", "true");
  await read(page);
  for (const g of ["Coded lines", "Barcodes", "Address"]) await expect(group(page, g).getByRole("checkbox"), g).toBeChecked();
  await stampAndCheck(page, "Job");

  // Page 2 has to be looked at before the box can be ticked.
  const tick = page.getByLabel("I've checked every page");
  await expect(tick).toBeDisabled();
  await expect(page.getByText("Look at page 2 first.")).toBeVisible();
  await page.getByRole("button", { name: /^Page 2/ }).click();
  await tick.check();
  const out = await saveCopy(page);
  expect(out.name).toBe("id-copy.pdf");

  const raw = out.bytes.toString("latin1");
  for (const t of ["/Title", "/Author", "/Creator", "/Producer", "/CreationDate", "/ModDate", "/Metadata", "/Info", "/Font", "/Annots", "/AcroForm", "/EmbeddedFile", "/JavaScript", "/OCProperties", "/Lang", "my-findings", "pdf-lib"]) expect(raw.includes(t), t).toBe(false);
  const pdf = await PDFDocument.load(out.bytes, { updateMetadata: false });
  expect(pdf.getPageCount()).toBe(2);
  const pictures = [];
  let plain = "";
  for (const [, o] of pdf.context.enumerateIndirectObjects()) {
    if (!(o instanceof PDFRawStream)) continue;
    if (o.dict.get(PDFName.of("Subtype")) === PDFName.of("Image")) pictures.push(Buffer.from(o.contents));
    else plain += o.dict.has(PDFName.of("Filter")) ? inflateSync(o.contents).toString("latin1") : Buffer.from(o.contents).toString("latin1");
  }
  expect(pictures).toHaveLength(2); // the two flat pictures, no hidden originals
  expect(plain).not.toMatch(/\bBT\b|Tj|TJ/); // no text drawn
  expect(plain.match(/ Do\b/g)).toHaveLength(2);
  for (const p of pictures) expect(metadataBlocks(p)).toEqual([]);
  for (const t of [front.number, ...back.mrz, ...back.codes, "Zebedee", "Imaginary"]) for (const b of [out.bytes, Buffer.from(plain, "latin1"), ...pictures]) expect(holds(b, t), t).toBe(false);
  const { mrz, qr, address } = back.regions, one = { ...address, w: address.w * 0.7, h: 30 };
  const r = await look(page, pictures[1], { mrz: { ...mrz, h: mrz.h * 0.8 }, qr: { x: qr.x + 26, y: qr.y + 26, w: qr.w - 52, h: qr.h - 52 }, one });
  for (const k of ["mrz", "qr", "one"]) expect(r[k].max, k).toBeLessThan(12);

  // The picture formats save one page at a time.
  await page.locator(".idp-three label", { hasText: "PNG" }).click();
  const two = await saveCopy(page, "Save page 2");
  expect(two.name).toBe("id-copy-2.png");
  expect(metadataBlocks(two.bytes)).toEqual([]);
  expect((await look(page, two.bytes, { mrz })).mrz.max).toBe(0);
});

test("a PDF scan opens page by page and its text layer does not survive", async ({ page }) => {
  const s = await png("licence"), src = await PDFDocument.create();
  src.setTitle("Zebedee Marker licence"); src.setAuthor("Zebedee Marker");
  const img = await src.embedPng(s.png);
  for (let i = 0; i < 2; i++) { const p = src.addPage([420, 420 * (638 / 1012)]); p.drawImage(img, { x: 0, y: 0, width: p.getWidth(), height: p.getHeight() }); p.drawText(`hidden ${s.number}`, { x: 10, y: 10, size: 6, opacity: 0 }); }
  await open(page, { name: "Zebedee Marker licence.pdf", mimeType: "application/pdf", buffer: Buffer.from(await src.save()) });
  await expect(page.getByRole("button", { name: /^Page \d/ })).toHaveCount(2);
  await read(page);
  for (const g of ["Document number", "Barcodes", "Address"]) await expect(group(page, g).getByRole("checkbox"), g).toBeChecked();
  await page.getByRole("button", { name: "Remove this page" }).click();
  await stampAndCheck(page, "Hotel");
  await page.locator(".idp-three label", { hasText: "PDF" }).click();
  await page.getByLabel("I've checked every page").check();
  const out = await saveCopy(page), pdf = await PDFDocument.load(out.bytes, { updateMetadata: false });
  expect(pdf.getPageCount()).toBe(1);
  for (const t of [s.number, "hidden", "Zebedee", "/Font", "/Info"]) expect(holds(out.bytes, t), t).toBe(false);
});

test("a tilted, unevenly lit phone photo still gets suggestions", async ({ page }) => {
  await open(page, [(await png("licence", { photo: true, width: 2000 })).file]);
  await read(page);
  for (const g of ["Document number", "Barcodes", "Address"]) await expect(group(page, g).getByRole("checkbox"), g).toBeChecked();
});

test("the faintest, smallest stamp still marks every part of the picture", async ({ page }) => {
  const s = await png("card-front");
  await open(page, [s.file]);
  await read(page);
  await page.getByRole("button", { name: "Next: add the stamp" }).click();
  await page.locator(".idp-chips label", { hasText: "Other" }).click();
  await page.getByLabel("Type it in a few words").fill("for a gym <b>pass</b> only");
  await expect(page.locator(".idp-says b")).toHaveText(/^For a gym b pass \/b only, \w{3} \d{4}$/);
  for (const n of ["Strength", "Size"]) { await page.getByLabel(n).focus(); await page.keyboard.press("Home"); }
  await page.getByRole("button", { name: "Next: check it" }).click();
  await page.locator(".idp-three label", { hasText: "PNG" }).click();
  await page.getByLabel("I've checked every page").check();
  const out = await saveCopy(page), cells = {};
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) cells[`${i}${j}`] = { x: i * 350, y: j * 294, w: 350, h: 294 };
  const p = s.regions.portrait;
  const r = await look(page, out.bytes, { ...cells, photo: p, edge: { x: p.x + p.w - 40, y: p.y, w: 80, h: p.h } }, s.png);
  for (const k of [...Object.keys(cells), "photo", "edge"]) expect(r[k].changed, k).toBeGreaterThan(0.02);
});

test("boxes work by keyboard, by drawing and by tapping; nothing else can be changed", async ({ page }) => {
  await open(page, [(await png("passport")).file]);
  await read(page);
  // One tap adds the signature box beside the printed word.
  await page.getByRole("button", { name: "Add a box for: Signature" }).click();
  const box = page.locator(".ssx-box.k-manual");
  await expect(box).toBeFocused();
  const left = () => box.evaluate((e) => parseFloat(e.style.left));
  const x = await left();
  await page.keyboard.press("ArrowLeft");
  await expect.poll(left).toBeLessThan(x);
  await page.getByRole("button", { name: "Move box right" }).click();
  await page.keyboard.press("Tab");
  await box.focus();
  await page.keyboard.press("Space");
  await expect(group(page, "Signature")).toContainText("Showing");
  await page.keyboard.press("Delete");
  await expect(box).toHaveCount(0);

  await page.getByRole("button", { name: "Draw a box" }).click();
  await page.locator(".idp-img").scrollIntoViewIfNeeded();
  const f = await page.locator(".idp-img").boundingBox();
  await page.mouse.move(f.x + f.width * 0.4, f.y + f.height * 0.4);
  await page.mouse.down();
  await page.mouse.move(f.x + f.width * 0.6, f.y + f.height * 0.5, { steps: 4 });
  await page.mouse.up();
  await expect(group(page, "Anything else").getByRole("checkbox")).toBeChecked();

  // Turning keeps every box.
  const n = await page.locator(".ssx-box").count();
  await page.getByRole("button", { name: "Turn the picture" }).click();
  await read(page);
  expect(await page.locator(".ssx-box").count()).toBeGreaterThanOrEqual(n);
  // No text can be typed on the document: the only text fields are in the stamp step.
  await expect(page.locator('.idp input[type="text"], .idp textarea, .idp [contenteditable]')).toHaveCount(0);
});

test("bad, huge and HEIC files get a clear answer", async ({ page, browserName }) => {
  const lines = watchConsole(page);
  await page.goto(URL_);
  const alert = page.locator("main").getByRole("alert");
  const huge = Buffer.alloc(64); Buffer.from("\x89PNG\r\n\x1a\n\0\0\0\rIHDR", "latin1").copy(huge); huge.writeUInt32BE(40000, 16); huge.writeUInt32BE(40000, 20);
  for (const [buffer, name, says] of [
    [Buffer.alloc(0), "a.jpg", "This file is empty."],
    [Buffer.from("not a picture"), "a.png", "This isn't a JPG, PNG, HEIC or PDF file."],
    [Buffer.from("\xff\xd8\xff\xe0broken", "latin1"), "a.jpg", "looks damaged or incomplete"],
    [Buffer.from("%PDF-1.7\nbroken"), "a.pdf", "This PDF looks damaged or incomplete"],
    [huge, "a.png", "too large to open here"],
  ]) {
    await input(page).setInputFiles({ name, mimeType: "", buffer });
    await expect(alert, name).toContainText(says, { timeout: 20_000 });
  }
  await input(page).setInputFiles(fixture("long-220.pdf"));
  await expect(alert).toContainText("This PDF has 220 pages. The limit is 10.");

  // HEIC opens where the browser can read it (Safari). Elsewhere the converter would need eval, which the policy blocks.
  await input(page).setInputFiles(fixture("heic-to-jpg/photo-120x80.heic"));
  if (browserName === "webkit") await expect(page.getByRole("heading", { name: "Cover what they don't need" })).toBeVisible();
  else { await expect(alert).toContainText("can't open HEIC photos on this page"); await expect(alert.getByRole("link", { name: "Turn HEIC into JPG" })).toHaveAttribute("href", "/tools/image/heic-to-jpg"); }
  await expectNothingKept(page, lines, ["a.jpg"]);
});

test("a bad second file keeps the first page, and leaving the page clears everything", async ({ page }) => {
  await open(page, [(await png("card-front")).file]);
  await input(page).setInputFiles({ name: "b.png", mimeType: "image/png", buffer: Buffer.from("nope") });
  await expect(page.locator(".idp").getByRole("alert")).toContainText("isn't a JPG, PNG, HEIC or PDF");
  await expect(page.locator(".idp-img")).toBeVisible();
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
  await expect(page.getByRole("heading", { name: "Open a copy of your ID" })).toBeVisible();
});

test("changing a page while a copy is being saved stops the save", async ({ page }) => {
  // Turning a page swaps its picture. Old covers on the new picture would leave the number showing, so nothing may be saved.
  await page.route(/\/_astro\/export[^/]*\.js/, async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); await r.continue(); });
  const s = await png("passport");
  await open(page, [s.file, { ...s.file, name: "second.png" }]);
  await read(page);
  await stampAndCheck(page);
  await page.getByRole("button", { name: /^Page 2/ }).click();
  await page.getByLabel("I've checked every page").check();
  let saved = 0;
  page.on("download", () => saved++);
  await page.getByRole("button", { name: "Save the copy" }).click();
  await page.locator(".idp-steps button").first().click();
  await page.getByRole("button", { name: "Turn the picture" }).click();
  await expect(page.getByText("The copy changed while it was being saved, so nothing was saved.")).toBeVisible({ timeout: 30_000 });
  expect(saved).toBe(0);
});

test("focus follows the steps, so a screen reader hears each change", async ({ page }) => {
  await open(page, [(await png("passport")).file]);
  const h = (name) => page.getByRole("heading", { name });
  await expect(h("Cover what they don't need")).toBeFocused();
  await page.getByRole("button", { name: "Next: add the stamp" }).click();
  await expect(h("Say what this copy is for")).toBeFocused();
  await page.locator(".idp-steps button").first().click();
  await expect(h("Cover what they don't need")).toBeFocused();
  const add = page.getByRole("button", { name: "Add a box for: Signature" });
  await add.click();
  await page.locator(".idp-kinds li", { has: add }).getByRole("button", { name: /^Delete the box/ }).click();
  await expect(add).toBeFocused();
});
