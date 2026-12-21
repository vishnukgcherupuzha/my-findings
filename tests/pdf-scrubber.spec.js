// PDF scrubber for AI: open, review, export clean text and a clean PDF. Fake data only.
// Also: password prompt, scanned PDF, damaged and empty files, and nothing leaves the browser.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { fixture, hideDoneModal, upload } from "./helpers.js";

test.beforeEach(({ page }) => hideDoneModal(page));

const EMAIL = "jo.bloggs@example.com", PHONE = "07700 900123", CARD = "4111 1111 1111 1111";

async function samplePdf() {
  const d = await PDFDocument.create();
  d.setTitle("Fake customer letter"); d.setAuthor("Test Author");
  const font = await d.embedFont(StandardFonts.Helvetica);
  const p1 = d.addPage([595, 842]);
  p1.drawText(`Dear Jo Bloggs, your email is ${EMAIL}.`, { x: 60, y: 760, size: 13, font });
  p1.drawText(`Call us on ${PHONE} about card ${CARD}.`, { x: 60, y: 736, size: 13, font });
  p1.drawText("Project Zebrafish update attached.", { x: 60, y: 712, size: 13, font });
  d.addPage([595, 842]).drawText("Nothing private on this page.", { x: 60, y: 760, size: 13, font });
  return Buffer.from(await d.save());
}

/** Text of every page, read in Node with PDF.js. */
async function pdfText(buf) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), verbosity: 0 }).promise;
  const out = [];
  for (let n = 1; n <= doc.numPages; n++) out.push((await (await doc.getPage(n)).getTextContent()).items.map((i) => i.str).join(" "));
  return out;
}

test("review, keep one, add a word, export clean text and clean PDF, nothing sent", async ({ page }) => {
  const reqs = [];
  page.on("request", (r) => reqs.push({ url: r.url(), body: r.postData() || "" }));
  await page.goto("/tools/privacy/pdf-scrubber");
  const origin = new URL(page.url()).origin;
  await upload(page, { name: "letter.pdf", mimeType: "application/pdf", buffer: await samplePdf() });

  await expect(page.getByText("Check before you share.")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: new RegExp(`Email on page 1: ${EMAIL.replace(/\./g, "\\.")}`) })).toHaveAttribute("aria-checked", "true");
  await expect(page.locator(".pss-box")).toHaveCount(4, { timeout: 15_000 });

  // Keep the phone number, add a project name.
  await page.getByRole("checkbox", { name: /Phone number on page 1/ }).click();
  await expect(page.getByRole("checkbox", { name: /Phone number on page 1/ })).toHaveAttribute("aria-checked", "false");
  await page.getByLabel("Add a word or name to hide").fill("Zebrafish");
  await page.getByLabel("Add a word or name to hide").press("Enter");
  await expect(page.getByRole("checkbox", { name: /Name on page 1: Zebrafish/ })).toBeVisible();

  await page.getByText("Preview clean text").click();
  const clean = page.getByLabel("Clean text");
  await expect(clean).toHaveValue(/Dear \[NAME_1\], your email is \[EMAIL_1\]\./);
  await expect(clean).toHaveValue(/Project \[NAME_2\] update/);
  await expect(clean).toHaveValue(new RegExp(`Call us on ${PHONE} about card \\[CARD_1\\]`));
  await page.getByRole("radio", { name: /Blocks/ }).click();
  await expect(clean).toHaveValue(/Dear █+, your email is █+\./);

  const [txt] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download .txt" }).click()]);
  expect(txt.suggestedFilename()).toBe("letter-clean.txt");
  const t = readFileSync(await txt.path(), "utf8");
  expect(t).not.toContain(EMAIL);
  expect(t).toContain("--- Page 2 ---");

  const [pdf] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download clean PDF" }).click()]);
  expect(pdf.suggestedFilename()).toBe("letter-clean.pdf");
  await expect(page.getByText(/Pages? [\d, ]+ (was|were) turned into an image/)).toBeVisible();
  const out = readFileSync(await pdf.path());
  const [p1, p2] = await pdfText(out);
  expect(p1.trim()).toBe(""); // page 1 is an image now: no text left to extract
  expect(typeof p2).toBe("string"); // page 2 kept (as text with the shared redactPdf, as an image until then)
  const raw = out.toString("latin1");
  for (const n of [EMAIL, "4111", "Bloggs", "Zebrafish", "Fake customer letter", "Test Author"]) expect(raw).not.toContain(n);
  const doc = await PDFDocument.load(out, { updateMetadata: false });
  expect(doc.getTitle()).toBeUndefined();
  expect(doc.getAuthor()).toBeUndefined();

  // Nothing typed or found left the page, and nothing went anywhere but this site.
  expect(reqs.filter((r) => !r.url.startsWith(origin) && !r.url.startsWith("data:") && !r.url.startsWith("blob:") && !/googletagmanager|google-analytics/.test(r.url))).toEqual([]);
  expect(reqs.filter((r) => [EMAIL, "07700", "4111", "Bloggs"].some((n) => r.url.includes(n) || r.body.includes(n) || r.url.includes(encodeURIComponent(n))))).toEqual([]);
  const stored = await page.evaluate(() => JSON.stringify({ ls: { ...localStorage }, ss: { ...sessionStorage }, c: document.cookie }));
  for (const n of [EMAIL, "07700", "4111", "Bloggs"]) expect(stored).not.toContain(n);
});

test("asks for the password of a locked PDF", async ({ page }) => {
  await page.goto("/tools/privacy/pdf-scrubber");
  await upload(page, fixture("locked.pdf"));
  const modal = page.getByRole("dialog");
  await modal.locator("input").fill("nope");
  await modal.getByRole("button", { name: /unlock/i }).click();
  await expect(modal.getByText("Wrong password")).toBeVisible();
  await modal.locator("input").fill("secret");
  await modal.getByRole("button", { name: /unlock/i }).click();
  await expect(page.getByText("Check before you share.")).toBeVisible({ timeout: 15_000 });
});

test("says plainly when a PDF is scanned", async ({ page }) => {
  await page.goto("/tools/privacy/pdf-scrubber");
  await upload(page, fixture("scanned.pdf"));
  await expect(page.getByText("No text found in this PDF.")).toBeVisible({ timeout: 15_000 });
});

test("clear errors for damaged and empty files", async ({ page }) => {
  await page.goto("/tools/privacy/pdf-scrubber");
  await upload(page, { name: "broken.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.7\nthis is not really a pdf") });
  await expect(page.getByRole("alert")).toContainText(/damaged|Couldn't open/);
  await upload(page, { name: "empty.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(0) });
  await expect(page.getByRole("alert")).toHaveText("That file is empty.");
});

test("a name wrapped across lines is found, and a kept page's link to a hidden page doesn't survive", async ({ page }) => {
  const { PDFName, PDFArray } = await import("pdf-lib");
  const d = await PDFDocument.create();
  const font = await d.embedFont(StandardFonts.Helvetica);
  const p1 = d.addPage([595, 842]);
  p1.drawText("Report prepared for Zebra", { x: 60, y: 760, size: 13, font });
  p1.drawText("Fishworks by the fake team.", { x: 60, y: 740, size: 13, font });
  const p2 = d.addPage([595, 842]);
  p2.drawText("See page one.", { x: 60, y: 760, size: 13, font });
  const ctx = d.context;
  const dest = PDFArray.withContext(ctx); dest.push(p1.ref); dest.push(PDFName.of("Fit"));
  const link = ctx.register(ctx.obj({ Type: "Annot", Subtype: "Link", Rect: [60, 755, 160, 775], Border: [0, 0, 0], Dest: dest }));
  p2.node.set(PDFName.of("Annots"), ctx.obj([link]));

  await page.goto("/tools/privacy/pdf-scrubber");
  await upload(page, { name: "report.pdf", mimeType: "application/pdf", buffer: Buffer.from(await d.save()) });
  await expect(page.getByText("Check before you share.")).toBeVisible();
  await page.getByLabel("Add a word or name to hide").fill("Zebra Fishworks");
  await page.getByLabel("Add a word or name to hide").press("Enter");
  await expect(page.getByRole("checkbox", { name: /Name on page 1: Zebra Fishworks\. Hidden/ })).toBeVisible();
  await expect(page.locator("#" + (await page.locator(".pss-page").first().getAttribute("id")).replace(/:/g, "\\:") + " .pss-box")).toHaveCount(2); // one box per line

  await page.getByText("Preview clean text").click();
  await expect(page.getByLabel("Clean text")).toHaveValue(/Report prepared for \[NAME_1\] by the fake team\./);

  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download clean PDF" }).click()]);
  const out = readFileSync(await dl.path());
  const raw = out.toString("latin1");
  for (const n of ["Zebra", "Fishworks", "/Annots", "/Link", "/Dest"]) expect(raw).not.toContain(n);
  const pages = await pdfText(out);
  expect(pages).toHaveLength(2);
  expect(pages[0].trim()).toBe("");
});
