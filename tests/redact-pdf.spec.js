// Redact PDF happy path in a real browser: open, search, find personal details, draw a box, review, export.
// All personal data is made up.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { PDFDocument, StandardFonts } from "pdf-lib";

const NAME = "Jane Example", NI = "JG 10 37 59 A", EMAIL = "jane.example@example.com";

async function sample() {
  const d = await PDFDocument.create();
  const font = await d.embedFont(StandardFonts.Helvetica);
  d.setTitle(`${NAME} letter`);
  const p = d.addPage([595, 842]);
  [`Dear ${NAME},`, `Your NI number is ${NI}.`, `We will write to ${EMAIL}.`, "This line is fine to keep."].forEach((t, i) => p.drawText(t, { x: 60, y: 760 - i * 30, size: 14, font }));
  d.addPage([595, 842]).drawText("Second page, nothing personal.", { x: 60, y: 760, size: 14, font });
  return Buffer.from(await d.save({ useObjectStreams: false }));
}

test("redact a PDF: search, find, draw, review, download", async ({ page, isMobile }) => {
  const requests = [];
  page.on("request", (r) => { if (!r.url().startsWith("http://localhost") && !r.url().startsWith("data:") && !r.url().startsWith("blob:")) requests.push(`${decodeURIComponent(r.url())} ${r.postData() || ""}`); });
  await page.goto("/tools/pdf/redact-pdf");
  await expect(page.getByText("Drop a PDF to redact")).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/i-start-${isMobile ? "mobile" : "desktop"}.png` });

  await page.locator('input[type="file"]').setInputFiles({ name: "letter.pdf", mimeType: "application/pdf", buffer: await sample() });
  await expect(page.getByRole("note")).toContainText("Check every page before you share");
  await expect(page.locator(".pv-page img").first()).toBeVisible();

  // Search -> redact all matches.
  await page.getByLabel("Search the text").fill(NAME);
  await page.getByRole("button", { name: "Find", exact: true }).click();
  await page.getByRole("button", { name: /Redact all 1 match/ }).click();

  // Find personal details (shared engine).
  await page.getByRole("button", { name: "Find personal details" }).click();
  await expect(page.getByText(/Added \d+ items?/)).toBeVisible();
  const list = page.getByRole("region", { name: "Review list" });
  await expect(list).toContainText(EMAIL);
  await expect(list).toContainText(NI);

  // Draw a box with the pointer (desktop: draw mode is on by default; mobile: switch to it).
  if (isMobile) await page.getByRole("button", { name: "Draw box" }).click();
  const ov = page.locator(".rdx-ov").first();
  const b = await ov.boundingBox();
  await page.mouse.move(b.x + b.width * 0.1, b.y + b.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * 0.4, b.y + b.height * 0.55, { steps: 4 });
  await page.mouse.up();
  await expect(list).toContainText("Drawn box");

  // Keyboard: remove the drawn box from the list, then put it back with undo.
  const rm = list.getByRole("button", { name: /Remove Drawn box/ });
  await rm.focus();
  await page.keyboard.press("Enter");
  await expect(list).not.toContainText("Drawn box");
  await page.keyboard.press("Control+z");
  await expect(list).toContainText("Drawn box");
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/i-review-${isMobile ? "mobile" : "desktop"}.png`, fullPage: !isMobile });

  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Redact and download/ }).click()]);
  expect(dl.suggestedFilename()).toBe("letter_redacted.pdf");
  const out = readFileSync(await dl.path());
  const raw = out.toString("latin1");
  for (const s of [NAME, NI, EMAIL, "Jane"]) expect(raw).not.toContain(s);
  const doc = await PDFDocument.load(out, { updateMetadata: false });
  expect(doc.getPageCount()).toBe(2);
  expect(doc.getTitle()).toBeUndefined();
  await expect(page.locator(".rdx-result")).toContainText("can't be selected or searched");
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/i-done-${isMobile ? "mobile" : "desktop"}.png` });
  // Only the site's page-view analytics leaves the browser; no file name, text or finding is in any request.
  for (const r of requests) for (const s of [NAME, NI, EMAIL, "letter.pdf", "letter_redacted"]) expect(r).not.toContain(s);
});
