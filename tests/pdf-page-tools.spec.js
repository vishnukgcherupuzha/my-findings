// Merge, Split and Organise PDF: real browser flows on the production build. Every output is opened again with
// PDF.js and pdf-lib to check page order, count and rotation, and copies are kept in test-output/pdf-tools/ so they
// can be opened in a desktop PDF viewer. Every test also checks that no file data leaves the browser.
import { test, expect } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { fixture, upload, hideDoneModal, blockAnalytics, ANALYTICS } from "./helpers.js";

test.beforeEach(({ page }) => hideDoneModal(page));

const OUT = path.join(import.meta.dirname, "..", "test-output", "pdf-tools");
mkdirSync(OUT, { recursive: true });

/** Page labels ("Page 3", "Fixture page 1", or "image") in order, plus rotation and count. */
async function describePdf(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, verbosity: 0 });
  const doc = await task.promise;
  const labels = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const text = (await page.getTextContent()).items.map((t) => t.str).join(" ");
    labels.push(text.match(/(Fixture page|Page) \d+/)?.[0] || (text.trim() ? text.trim().slice(0, 20) : "no text"));
  }
  const lib = await PDFDocument.load(bytes);
  const rotations = lib.getPages().map((p) => p.getRotation().angle);
  await task.destroy();
  return { count: labels.length, labels, rotations, lib };
}

async function save(dl, name = dl.suggestedFilename()) {
  const bytes = readFileSync(await dl.path());
  writeFileSync(path.join(OUT, `${test.info().project.name}-${name}`), bytes);
  return bytes;
}

/** Read entries of a stored (uncompressed) ZIP made by src/lib/zip.js. */
function unzip(buf) {
  const files = [];
  let o = 0;
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  while (dv.getUint32(o, true) === 0x04034b50) {
    const size = dv.getUint32(o + 18, true), nameLen = dv.getUint16(o + 26, true), extra = dv.getUint16(o + 28, true);
    const name = new TextDecoder().decode(buf.subarray(o + 30, o + 30 + nameLen));
    const start = o + 30 + nameLen + extra;
    files.push({ name, bytes: buf.subarray(start, start + size) });
    o = start + size;
  }
  return files;
}

// Privacy: after the page has loaded, no request may carry data or go to another host.
// The site's Google tag is third-party analytics, unrelated to the tools, so it's blocked in tests (never reached),
// and the check below stays strict for everything else.
test.beforeEach(async ({ page, baseURL }) => {
  await blockAnalytics(page);
  const bad = [];
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.protocol === "blob:" || u.protocol === "data:") return;
    if (ANALYTICS.test(r.url())) return; // aborted by blockAnalytics before it leaves the browser
    if (r.method() !== "GET" || r.postDataBuffer() || u.origin !== new URL(/** @type {string} */ (baseURL)).origin) bad.push(`${r.method()} ${r.url()}`);
  });
  test.info().annotations.push({ type: "network", description: "checked" });
  // @ts-ignore stash for afterEach
  page.__bad = bad;
});
test.afterEach(async ({ page }) => {
  // @ts-ignore
  const bad = page.__bad.filter((u) => !/\/api\/(engage|views|like)/.test(u)); // site's own anonymous page counters, no file data
  expect(bad, "no file data may leave the browser").toEqual([]);
});

test.describe("Merge PDF", () => {
  test("merges in chosen order with ranges, skips a locked file", async ({ page }) => {
    await page.goto("/tools/pdf/merge-pdf");
    await upload(page, [fixture("mixed.pdf"), fixture("one-page.pdf"), fixture("locked.pdf"), fixture("scanned.pdf"), fixture("form.pdf")]);
    await expect(page.getByText(/"locked\.pdf" is password-protected/)).toBeVisible({ timeout: 20_000 });
    await expect(page.locator(".pk-file")).toHaveCount(4);
    await expect(page.getByRole("button", { name: /Merge 4 files/ })).toBeEnabled({ timeout: 20_000 });
    // First-page thumbnails render.
    await expect(page.locator(".pk-file .pk-thumb img").first()).toBeVisible({ timeout: 20_000 });

    // one-page.pdf to the top with the keyboard-friendly button.
    await page.getByRole("button", { name: "Move one-page.pdf up" }).click();
    await expect(page.locator(".pk-fname").first()).toContainText("one-page.pdf");
    // Only pages 5 and 2-1 of mixed.pdf, in that order.
    const range = page.getByLabel(/Pages to use from mixed\.pdf/);
    await range.fill("9");
    await expect(page.getByText("Page 9 doesn't exist, this PDF has 5 pages.")).toBeVisible();
    await range.fill("5, 2-1");
    await page.getByLabel("File name").fill("my bundle");
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Merge 4 files/ }).click()]);
    expect(dl.suggestedFilename()).toBe("my bundle.pdf");
    const out = await describePdf(await save(dl));
    // one-page (1) + mixed 5,2,1 (3) + scanned (3) + form (2)
    expect(out.count).toBe(9);
    expect(out.labels.slice(0, 4)).toEqual(["Page 1", "Page 5", "Page 2", "Page 1"]);
    expect(out.labels.slice(4, 7)).toEqual(["no text", "no text", "no text"]);
    expect(out.rotations[1]).toBe(90); // mixed page 5 keeps its own rotation
    expect(out.lib.getForm().getFields().map((f) => f.getName()).sort()).toEqual(["agree", "name"]);
  });

  test("drag to reorder with touch on the grip", async ({ page }) => {
    await page.goto("/tools/pdf/merge-pdf");
    await upload(page, [fixture("one-page.pdf"), fixture("sample.pdf")]);
    await expect(page.getByRole("button", { name: /Merge 2 files/ })).toBeEnabled({ timeout: 20_000 });
    const grip = page.locator(".pk-file").nth(1).locator(".pk-grip");
    const from = await grip.boundingBox(), to = await page.locator(".pk-file").first().boundingBox();
    const x = from.x + from.width / 2, y = from.y + from.height / 2;
    await grip.dispatchEvent("pointerdown", { pointerId: 7, pointerType: "touch", button: 0, clientX: x, clientY: y, bubbles: true });
    for (const t of [0.3, 0.6, 1]) {
      await page.evaluate(([cx, cy]) => window.dispatchEvent(new PointerEvent("pointermove", { pointerId: 7, pointerType: "touch", clientX: cx, clientY: cy, bubbles: true })), [x, y + (to.y + 5 - y) * t]);
    }
    await page.evaluate(([cx, cy]) => window.dispatchEvent(new PointerEvent("pointerup", { pointerId: 7, pointerType: "touch", clientX: cx, clientY: cy, bubbles: true })), [x, to.y + 5]);
    await expect(page.locator(".pk-fname").first()).toContainText("sample.pdf");
  });
});

test.describe("Split PDF", () => {
  test("splits a 220-page PDF by ranges into a named ZIP", async ({ page }) => {
    await page.goto("/tools/pdf/split-pdf");
    await upload(page, fixture("long-220.pdf"));
    await page.getByRole("radio", { name: /Split by ranges/ }).click({ timeout: 30_000 });
    const input = page.getByLabel("Ranges, one PDF each");
    await input.fill("1-3, 300");
    await expect(page.getByText("Page 300 doesn't exist, this PDF has 220 pages.")).toBeVisible();
    await input.fill("hello");
    await expect(page.getByText(/"hello" isn't a page or range/)).toBeVisible();
    await input.fill("1-3, 4-8, 9-12, 220");
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download 4 PDFs (ZIP)" }).click()]);
    expect(dl.suggestedFilename()).toBe("long-220_split.zip");
    const files = unzip(await save(dl));
    expect(files.map((f) => f.name)).toEqual(["long-220_pages-1-3.pdf", "long-220_pages-4-8.pdf", "long-220_pages-9-12.pdf", "long-220_page-220.pdf"]);
    const second = await describePdf(files[1].bytes);
    expect(second.labels).toEqual(["Page 4", "Page 5", "Page 6", "Page 7", "Page 8"]);
    expect((await describePdf(files[3].bytes)).labels).toEqual(["Page 220"]);
  });

  test("extract picked pages, every N and single pages", async ({ page }) => {
    await page.goto("/tools/pdf/split-pdf");
    await upload(page, fixture("mixed.pdf"));
    await page.getByRole("button", { name: "Page 4", exact: true }).click({ timeout: 30_000 });
    await page.getByRole("button", { name: "Page 2", exact: true }).click();
    let [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download PDF" }).click()]);
    expect(dl.suggestedFilename()).toBe("mixed_pages-2_4.pdf");
    expect((await describePdf(await save(dl))).labels).toEqual(["Page 2", "Page 4"]);

    await page.getByRole("radio", { name: /Every N pages/ }).click();
    await page.getByLabel("Pages per PDF").fill("2");
    [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download 3 PDFs (ZIP)" }).click()]);
    expect(unzip(await save(dl)).map((f) => f.name)).toEqual(["mixed_pages-1-2.pdf", "mixed_pages-3-4.pdf", "mixed_page-5.pdf"]);

    await page.getByRole("radio", { name: /Single pages/ }).click();
    [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download 5 PDFs (ZIP)" }).click()]);
    const singles = unzip(await save(dl, "mixed-singles.zip"));
    expect(singles).toHaveLength(5);
    expect((await describePdf(singles[4].bytes)).rotations).toEqual([90]);
  });

  test("one-page PDF and a password-protected PDF", async ({ page }) => {
    await page.goto("/tools/pdf/split-pdf");
    await upload(page, fixture("locked.pdf"));
    await expect(page.getByText(/"locked\.pdf" is password-protected/)).toBeVisible({ timeout: 20_000 });
    await upload(page, fixture("one-page.pdf"));
    await page.getByRole("button", { name: "Page 1", exact: true }).click({ timeout: 30_000 });
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download PDF" }).click()]);
    expect((await describePdf(await save(dl, "one-page-extract.pdf"))).count).toBe(1);
  });
});

test.describe("Organise PDF", () => {
  test("220 pages: lazy thumbnails, edits, undo/redo, lossless rotation", async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto("/tools/pdf/organise-pdf");
    await upload(page, fixture("long-220.pdf"));
    await expect(page.locator(".pk-grid.org .pk-page")).toHaveCount(220, { timeout: 30_000 });
    await expect(page.locator(".pk-grid.org .pk-thumb img").first()).toBeVisible({ timeout: 20_000 });
    // Only pages near the screen render.
    const rendered = await page.locator(".pk-grid.org .pk-thumb img").count();
    expect(rendered).toBeLessThan(80);
    // Smooth: scrolling through all 220 pages has no long main-thread stall.
    const worst = await page.evaluate(async () => {
      let worst = 0, last = performance.now();
      const end = document.body.scrollHeight;
      for (let y = 0; y < end; y += 400) {
        scrollTo(0, y);
        await new Promise((r) => requestAnimationFrame(r));
        const now = performance.now(); worst = Math.max(worst, now - last); last = now;
      }
      scrollTo(0, 0);
      return worst;
    });
    expect(worst).toBeLessThan(300);

    await page.getByRole("button", { name: "Rotate page 1 right", exact: true }).click();
    await page.getByRole("button", { name: "Delete page 2", exact: true }).click();          // removes original page 2
    await page.getByRole("button", { name: "Duplicate page 2", exact: true }).click();       // duplicates original page 3
    await page.getByRole("button", { name: "Delete page 4", exact: true }).click();          // removes original page 4
    await page.keyboard.press("ControlOrMeta+z");                               // page 4 is back
    await page.keyboard.press("ControlOrMeta+Shift+z");                         // and gone again
    await page.keyboard.press("ControlOrMeta+z");                               // back again
    // Move page 5 (original 5) to the front with the keyboard.
    const card = page.getByRole("button", { name: /^Page 5\. Open preview/ });
    await card.focus();
    for (let i = 0; i < 4; i++) await page.keyboard.press("Alt+ArrowLeft");
    // Blank page at the end.
    await page.getByLabel("Where to insert").selectOption({ label: "after page 220" });
    await page.getByRole("button", { name: "Blank page" }).click();
    await expect(page.locator(".pk-stat")).toContainText("221 pages");

    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Download PDF \(221 pages\)/ }).click()]);
    expect(dl.suggestedFilename()).toBe("long-220-organised.pdf");
    const out = await describePdf(await save(dl));
    expect(out.count).toBe(221);
    expect(out.labels.slice(0, 6)).toEqual(["Page 5", "Page 1", "Page 3", "Page 3", "Page 4", "Page 6"]);
    expect(out.rotations.slice(0, 3)).toEqual([0, 90, 0]);
    expect(out.labels[220]).toBe("no text");
    // Lossless: the rotated page still has its text and no images were added.
    expect(new TextDecoder("latin1").decode(readFileSync(path.join(OUT, `${test.info().project.name}-long-220-organised.pdf`)))).not.toMatch(/\/Subtype\s*\/Image/);
  });

  test("mixed sizes, multi-select, insert pages from another PDF, preview", async ({ page }) => {
    await page.goto("/tools/pdf/organise-pdf");
    await upload(page, fixture("mixed.pdf"));
    await expect(page.locator(".pk-grid.org .pk-page")).toHaveCount(5, { timeout: 30_000 });
    // Select pages 2 and 5 (page 5 is already rotated 90°) and rotate both right.
    await page.getByLabel("Select page 2").check();
    await page.getByLabel("Select page 5").check();
    await expect(page.getByText("2 selected")).toBeVisible();
    await page.getByRole("toolbar").getByRole("button", { name: "Right", exact: true }).click();
    // Insert the scanned PDF after page 1.
    await page.getByLabel("Where to insert").selectOption({ label: "after page 1" });
    await page.locator('input[type="file"]').nth(1).setInputFiles(fixture("scanned.pdf"));
    await expect(page.locator(".pk-stat")).toContainText("8 pages");
    // Preview opens and closes.
    await page.getByRole("button", { name: /^Page 1\. Open preview/ }).click();
    await expect(page.getByRole("dialog", { name: "Page 1 of 8" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);

    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Download PDF/ }).click()]);
    const out = await describePdf(await save(dl, "mixed-organised.pdf"));
    expect(out.labels).toEqual(["Page 1", "no text", "no text", "no text", "Page 2", "Page 3", "Page 4", "Page 5"]);
    expect(out.rotations).toEqual([0, 0, 0, 0, 90, 0, 0, 180]);
    const sizes = out.lib.getPages().map((p) => p.getSize()).map(({ width, height }) => `${Math.round(width)}x${Math.round(height)}`);
    expect(sizes).toEqual(["595x842", "595x842", "595x842", "595x842", "842x595", "612x792", "420x595", "595x842"]);
  });

  test("password-protected PDF gets a clear message", async ({ page }) => {
    await page.goto("/tools/pdf/organise-pdf");
    await upload(page, fixture("locked.pdf"));
    await expect(page.getByText(/"locked\.pdf" is password-protected/)).toBeVisible({ timeout: 20_000 });
  });
});

test("old spelling redirects are configured", async () => {
  const { REDIRECTS } = await import("../src/tools.js");
  expect(REDIRECTS).toContainEqual({ from: "/tools/pdf/organize-pdf", to: "/tools/pdf/organise-pdf" });
});

test("Linemend short URLs and the old editor URL are permanent redirects", async () => {
  const { REDIRECTS } = await import("../src/tools.js");
  expect(REDIRECTS).toContainEqual({ from: "/pdf", to: "/tools/pdf" });
  expect(REDIRECTS).toContainEqual({ from: "/pdf/edit", to: "/tools/pdf/pdf-editor" });
  expect(REDIRECTS).toContainEqual({ from: "/tools/pdf-editor", to: "/tools/pdf/pdf-editor" });
});
