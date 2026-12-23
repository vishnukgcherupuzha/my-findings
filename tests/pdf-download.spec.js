// PDF editor "Download PDF": a real file, and the original PDF is kept in the browser only while there is a draft.
import { readFile, readdir } from "node:fs/promises";
import { OPS, getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { test, expect } from "./fixtures.js";
import { fixture, hideDoneModal, upload } from "./helpers.js";

test.use({ serviceWorkers: "block" }); // it would serve the files a test blocks
test.beforeEach(async ({ page }) => {
  await hideDoneModal(page);
  await page.addInitScript(() => {
    localStorage.setItem("pe-local-notice-v1", "1");
    window.printed = 0; window.print = () => { window.parent.printed++; };
    addEventListener("tool:done", (e) => { window.doneFile = e.detail?.file ?? null; });
  });
});

const status = (page) => page.locator(".pe-save");
const button = (page) => page.getByRole("button", { name: "Download PDF" });

async function open(page, file = "sample.pdf", password) {
  await page.goto("/tools/pdf/pdf-editor");
  await upload(page, fixture(file));
  if (password) { await page.getByRole("textbox", { name: "Password" }).fill(password); await page.keyboard.press("Enter"); }
  await expect(page.locator(".pe-page").first()).toBeVisible({ timeout: 30_000 });
}
async function retitle(page, title) {
  await page.getByLabel("Document title").first().fill(title);
  await expect(status(page)).toHaveText("Saved in this browser");
}
/** What the browser holds: the draft's source id and every stored original. */
const stored = (page) => page.evaluate(() => new Promise((resolve, reject) => {
  const req = indexedDB.open("pdf-editor");
  req.onerror = () => reject(req.error);
  req.onsuccess = () => {
    const db = req.result, s = db.transaction("kv").objectStore("kv"), out = { originals: [] };
    s.get("persist:pdf-editor").onsuccess = (e) => { out.srcId = e.target.result?.draft?.doc?.srcId ?? null; };
    s.openCursor(IDBKeyRange.bound("pe:src:", "pe:src:\uffff")).onsuccess = (e) => {
      const c = e.target.result;
      if (c) { out.originals.push({ id: c.key.slice(7), size: c.value.length }); c.continue(); }
    };
    s.transaction.oncomplete = () => { db.close(); resolve(out); };
  };
}));
/** Change the stored data: `fn(store)` runs in the page. */
const change = (page, fn) => page.evaluate((src) => new Promise((resolve) => {
  const req = indexedDB.open("pdf-editor");
  req.onsuccess = () => { const tx = req.result.transaction("kv", "readwrite"); new Function("s", `(${src})(s)`)(tx.objectStore("kv")); tx.oncomplete = () => { req.result.close(); resolve(); }; };
}), fn.toString());

test("downloads a real PDF named after the title, then lets go of the stored original", async ({ page }) => {
  await open(page);
  expect((await stored(page)).originals).toEqual([]); // nothing is stored until there is an edit
  await retitle(page, "My report");
  const size = (await readFile(fixture("sample.pdf"))).length;
  const first = await stored(page);
  expect(first.originals).toEqual([{ id: first.srcId, size }]);

  const [file] = await Promise.all([page.waitForEvent("download"), button(page).click()]);
  expect(file.suggestedFilename()).toBe("My report.pdf");
  expect((await readFile(await file.path())).subarray(0, 5).toString()).toBe("%PDF-");
  expect(await page.evaluate(() => window.doneFile)).toBe("My report.pdf");
  expect(await page.evaluate(() => window.printed)).toBe(0);
  await expect(status(page)).toHaveText("Downloaded");
  await expect.poll(() => stored(page)).toEqual({ srcId: null, originals: [] });

  // Still in memory: the next edit stores it again, and it downloads again.
  await retitle(page, "My report 2");
  await expect.poll(() => stored(page)).toEqual(first);
  const [again] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("ControlOrMeta+p")]); // the title box still has the focus
  expect(again.suggestedFilename()).toBe("My report 2.pdf");
});

test("a second click while the file is being made doesn't download twice", async ({ page }) => {
  await open(page);
  let n = 0;
  page.on("download", () => n++);
  await button(page).evaluate((b) => { b.click(); b.click(); });
  await expect.poll(() => n).toBe(1);
  await page.waitForTimeout(800);
  expect(n).toBe(1);
});

test("the original survives a reload, and closing the PDF removes it with any left behind", async ({ page }) => {
  await open(page);
  await retitle(page, "Kept");
  const before = await stored(page);
  await page.reload();
  await expect(page.locator(".pe-page").first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Welcome back.")).toBeVisible();
  expect(await stored(page)).toEqual(before);
  await change(page, (s) => s.put(new Uint8Array(9), "pe:src:left-behind"));
  await retitle(page, "Kept 2");
  await expect.poll(() => stored(page)).toEqual(before);
  const [file] = await Promise.all([page.waitForEvent("download"), button(page).click()]);
  expect(file.suggestedFilename()).toBe("Kept 2.pdf");

  await retitle(page, "Kept 3");
  await page.getByLabel("Document title").first().blur();
  await page.keyboard.press("/");
  await page.keyboard.type("close and clear");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Close and clear" }).click();
  await expect(page.getByRole("button", { name: "Choose a PDF" })).toBeVisible();
  await expect.poll(() => stored(page)).toEqual({ srcId: null, originals: [] });
});

test("an original left behind by a crash is removed on the next visit", async ({ page }) => {
  await open(page);
  await change(page, (s) => s.put(new Uint8Array(9), "pe:src:left-behind"));
  await page.reload();
  await expect(page.getByRole("button", { name: "Choose a PDF" })).toBeVisible();
  await expect.poll(async () => (await stored(page)).originals).toEqual([]);
});

test("no room for the original: edits are still kept, and after a reload it prints instead", async ({ page }) => {
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      if (String(key).startsWith("pe:src:")) { this.transaction.abort(); throw new DOMException("Full", "QuotaExceededError"); }
      return put.call(this, value, key);
    };
  });
  await open(page);
  await retitle(page, "Too big");
  expect((await stored(page)).originals).toEqual([]);
  await Promise.all([page.waitForEvent("download"), button(page).click()]); // still in memory
  await retitle(page, "Too big 2");
  await page.reload();
  await expect(page.getByLabel("Document title").first()).toHaveValue("Too big 2", { timeout: 30_000 });
  await button(page).click();
  await page.getByRole("alertdialog", { name: "This PDF has to be printed to a file" }).getByRole("button", { name: "Print instead" }).click();
  await expect.poll(() => page.evaluate(() => window.printed)).toBe(1);
  await expect(status(page)).toHaveText("Saved in this browser"); // printing doesn't clear the draft
});

test("if the PDF can't be made, the draft stays and print is offered", async ({ page }) => {
  await page.route("**/_astro/exportPdf*.js", (r) => r.abort());
  await open(page);
  await retitle(page, "Precious");
  await upload(page, fixture("mixed.pdf"));
  await page.getByRole("button", { name: "Download & close" }).click();
  await page.getByRole("alertdialog", { name: "The PDF couldn't be made" }).getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByLabel("Document title").first()).toHaveValue("Precious");
  const kept = await stored(page);
  expect(kept.originals).toMatchObject([{ id: kept.srcId }]);
});

test("Download & close saves the file, then opens the next PDF", async ({ page }) => {
  await open(page);
  await retitle(page, "First");
  await upload(page, fixture("one-page.pdf"));
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download & close" }).click()]);
  expect(file.suggestedFilename()).toBe("First.pdf");
  await expect(page.locator(".pe-page")).toHaveCount(1, { timeout: 30_000 });
  await expect.poll(() => stored(page)).toEqual({ srcId: null, originals: [] });
});

test("password-protected: warns once, and asks for the password again after a reload", async ({ page }) => {
  await open(page, "locked.pdf", "secret");
  await retitle(page, "Payslip");
  await page.reload();
  await expect(page.locator(".pe-page").first()).toBeVisible({ timeout: 30_000 });
  await button(page).click();
  const pw = page.getByRole("dialog", { name: "This PDF is password protected" });
  await pw.getByRole("textbox", { name: "Password" }).fill("wrong");
  await page.keyboard.press("Enter");
  await expect(pw.getByText("Wrong password. Try again.")).toBeVisible();
  await pw.getByRole("textbox", { name: "Password" }).fill("secret");
  await page.keyboard.press("Enter");
  const warn = page.getByRole("alertdialog", { name: "Before you download" });
  await expect(warn).toContainText("The copy you download will be unlocked");
  await Promise.all([page.waitForEvent("download"), warn.getByRole("button", { name: "Download anyway" }).click()]);
  await Promise.all([page.waitForEvent("download"), button(page).click()]);
  await expect(warn).toHaveCount(0);
});

test("signed: warns before saving, and Cancel saves nothing", async ({ page }) => {
  await open(page, "signed.pdf");
  await retitle(page, "Changed");
  let saved = 0;
  page.on("download", () => saved++);
  const warn = page.getByRole("alertdialog", { name: "Before you download" });
  await button(page).click();
  await expect(warn).toContainText("digital signature. It will stop being valid");
  await warn.getByRole("button", { name: "Cancel" }).click();
  await expect(warn).toHaveCount(0);
  expect(saved).toBe(0);
  await button(page).click();
  await Promise.all([page.waitForEvent("download"), warn.getByRole("button", { name: "Download anyway" }).click()]);
});

test("signed: still warns when the edits were already saved as something else", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard shortcut");
  await open(page, "signed.pdf");
  await retitle(page, "Changed");
  await page.getByLabel("Document title").first().blur();
  await Promise.all([page.waitForEvent("download"), page.keyboard.press("ControlOrMeta+s")]); // Download HTML
  await expect(status(page)).toHaveText("Downloaded");
  await button(page).click();
  await expect(page.getByRole("alertdialog", { name: "Before you download" })).toContainText("digital signature");
});

test("a filled-in form field under the eraser is gone from the file", async ({ page, isMobile }) => {
  test.skip(isMobile, "drawn with the mouse");
  await open(page, "form.pdf");
  const sheet = page.locator(".pe-page").first(), save = async () => {
    const [file] = await Promise.all([page.waitForEvent("download"), button(page).click()]);
    const doc = await getDocument({ data: new Uint8Array(await readFile(await file.path())), verbosity: 0 }).promise;
    return (await (await doc.getPage(1)).getAnnotations()).map((a) => a.fieldValue);
  };
  await retitle(page, "Kept");
  expect(await save()).toContain("Ada Lovelace");
  await expect(page.locator(".pe-banner")).toContainText("filled-in form fields: the editor shows them empty");
  await page.getByRole("button", { name: "Dismiss" }).click();
  await expect(page.locator(".pe-banner")).toHaveCount(0); // the page moves up when it goes
  const box = await sheet.boundingBox(), k = box.width / 793.7; // zoom: the page is A4
  await page.keyboard.press("e");
  await page.mouse.move(box.x + 40 * k, box.y + 270 * k);
  await page.mouse.down();
  await page.mouse.move(box.x + 300 * k, box.y + 310 * k);
  await page.mouse.move(box.x + 470 * k, box.y + 345 * k);
  await page.mouse.up();
  await expect(page.locator(".pe-page").first().locator(".pe-it")).not.toHaveCount(0);
  expect(await save()).not.toContain("Ada Lovelace");
  await expect(page.locator(".pe-banner")).toHaveCount(0);
});

test("what the eraser covers on a page saved as a picture is wiped from the picture", async ({ page }) => {
  await page.goto("/tools/pdf/pdf-editor");
  const file = (await readdir("dist/_astro")).find((f) => /^exportPdf\..*\.js$/.test(f)); // as built: its names are shortened
  const out = await page.evaluate(async (path) => {
    const exportPdf = Object.values(await import(path)).find((f) => typeof f === "function" && String(f).includes("convertImage"));
    const c = document.createElement("canvas"), g = c.getContext("2d");
    c.width = 400; c.height = 400;
    g.fillStyle = "#f00"; g.fillRect(0, 0, 400, 400);
    const patch = (more) => ({ id: "e", type: "rect", kind: "whiteout", fill: "#00ff00", opacity: 1, angle: 0, x: 20, y: 20, w: 60, h: 60, ...more });
    const base = { w: 200, h: 200, bg: c.toDataURL(), links: [] };
    const pages = [{ ...base, id: "a", items: [patch({})] }, { ...base, id: "b", slices: [{ sy: 100, y: 0, h: 100 }], items: [patch({ opacity: 0.5 })] }];
    const { bytes, notes } = await exportPdf({ model: { title: "t", pages }, source: null });
    return { bytes: [...bytes], covered: notes.coveredPages };
  }, `/_astro/${file}`);
  expect(out.covered).toEqual([]);
  const doc = await getDocument({ data: new Uint8Array(out.bytes), verbosity: 0, isOffscreenCanvasSupported: false }).promise, seen = [];
  for (const n of [1, 2]) {
    const sheet = await doc.getPage(n), { fnArray, argsArray } = await sheet.getOperatorList(), at = fnArray.indexOf(OPS.paintImageXObject);
    const img = await new Promise((done) => sheet.objs.get(argsArray[at][0], done)), size = img.data.length / img.width / img.height;
    seen.push((x, y) => [...img.data.slice((y * img.width + x) * size, (y * img.width + x) * size + 3)]);
  }
  expect([seen[0](100, 100), seen[0](300, 100)]).toEqual([[0, 255, 0], [255, 0, 0]]);
  // The second page shows the lower half only: the patch is there, and the upper half, which isn't shown, is gone too.
  expect([seen[1](100, 300), seen[1](300, 300), seen[1](300, 100)]).toEqual([[0, 255, 0], [255, 0, 0], [255, 255, 255]]);
});

test("the file has the new words as text, not the old ones, and says when text became a picture", async ({ page, isMobile }) => {
  await open(page);
  const line = page.locator(".pe-page").first().locator(".pe-it.k-text").first();
  await expect(line).toHaveText("Fixture page 1");
  const type = async (words) => {
    if (isMobile) { await line.tap(); await line.tap(); } else await line.dblclick();
    await expect(page.locator(".pe-it.editing")).toBeVisible();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(words);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape"); // not selected any more either
  };
  const text = async () => {
    const [file] = await Promise.all([page.waitForEvent("download"), button(page).click()]);
    const doc = await getDocument({ data: new Uint8Array(await readFile(await file.path())), verbosity: 0 }).promise;
    return (await (await doc.getPage(1)).getTextContent()).items.map((i) => i.str).join(" ");
  };
  await type("Signed copy");
  const first = await text();
  expect(first).toContain("Signed copy");
  expect(first).not.toContain("Fixture");
  await expect(page.locator(".pe-banner")).toHaveCount(0); // the title is "fixture", but page 2 still says that too
  await type("മലയാളം");
  expect(await text()).not.toContain("Signed copy");
  await expect(page.locator(".pe-banner")).toContainText("One piece of text was saved as a picture");
});
