// Screenshot scrubber: real on-device OCR on a made-up screenshot, review, edit, export. Proves the export is
// covered and metadata-free, that every OCR file comes from our own origin, and that nothing read leaves the page.
import { test, expect } from "@playwright/test";
import { hideDoneModal, blockAnalytics, ANALYTICS } from "./helpers.js";
import { metadataBlocks } from "../src/lib/privacy/clean-export.js";

test.beforeEach(({ page }) => hideDoneModal(page));
test.setTimeout(120_000);

const LINES = ["Email: jo.bloggs@example.com", "Phone: 07700 900123", "Card: 4111 1111 1111 1111", "See you on Tuesday"];

/** Draw a fake screenshot in the page and return it as PNG bytes. */
async function makeShot(page) {
  const b64 = await page.evaluate((lines) => {
    const c = document.createElement("canvas"); c.width = 1100; c.height = 420;
    const x = c.getContext("2d");
    x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = "#111"; x.font = "36px Arial, Helvetica, sans-serif"; x.textBaseline = "top";
    lines.forEach((l, i) => x.fillText(l, 40, 40 + i * 90));
    return c.toDataURL("image/png").split(",")[1];
  }, LINES);
  return Buffer.from(b64, "base64");
}

test("screenshot scrubber: finds, covers, edits and exports a clean copy on-device", async ({ page, baseURL }) => {
  await blockAnalytics(page);
  const reqs = [];
  page.on("request", (r) => reqs.push({ url: r.url(), body: r.postData() || "" }));
  await page.goto("/tools/privacy/screenshot-scrubber");
  await expect(page.getByRole("heading", { name: "Drop or paste a screenshot" })).toBeVisible();
  const before = reqs.length;

  await page.locator('input[type="file"]').setInputFiles({ name: "chat.png", mimeType: "image/png", buffer: await makeShot(page) });
  await expect(page.getByText("Check every box before you share.")).toBeVisible();

  const list = page.locator(".ssx-list");
  await expect(list.getByRole("checkbox", { name: /Email/ })).toBeChecked({ timeout: 90_000 });
  await expect(list.getByRole("checkbox", { name: /Phone/ })).toBeChecked();
  await expect(list.getByRole("checkbox", { name: /Card/ })).toBeChecked();
  await expect(page.locator(".ssx-box")).toHaveCount(3);

  // Every OCR file came from our own site, and nothing after opening the picture went anywhere else
  // (site analytics is blocked here and checked for leaks below like everything else).
  const after = reqs.slice(before);
  const ocrReqs = after.filter((r) => /tesseract|worker\.min|traineddata/.test(r.url));
  expect(ocrReqs.map((r) => r.url.replace(/^.*\//, "").replace(/\.[\w-]{8}\./, "."))).toEqual(expect.arrayContaining(["eng.traineddata.gz", "worker.min.js", expect.stringMatching(/^tesseract-core-(simd-)?lstm\.wasm\.js$/)]));
  for (const r of after) if (!/^(data|blob):/.test(r.url) && !ANALYTICS.test(r.url)) expect(new URL(r.url).origin, r.url).toBe(new URL(baseURL).origin);

  // Blur warning appears when text is switched away from solid, and goes when switched back.
  await page.getByRole("radio", { name: "Blur" }).check();
  await expect(page.getByText("Blurred or pixelated text can sometimes be read back.")).toBeVisible();
  await page.getByRole("radio", { name: /Solid/ }).check();
  await expect(page.getByText("Blurred or pixelated text can sometimes be read back.")).toHaveCount(0);

  // Toggle the phone off, then add a box with the keyboard and move/delete it.
  await list.getByRole("checkbox", { name: /Phone/ }).uncheck();
  await page.getByRole("button", { name: "Add box in the middle" }).click();
  const manual = page.locator(".ssx-box.k-manual");
  await expect(manual).toBeFocused();
  const x0 = (await manual.boundingBox()).x;
  await page.keyboard.press("Shift+ArrowRight");
  await expect.poll(async () => (await manual.boundingBox()).x).toBeGreaterThan(x0);
  await page.keyboard.press("Delete");
  await expect(manual).toHaveCount(0);

  // Draw a box over the last line with the pointer.
  await page.getByRole("button", { name: "Draw a box" }).click();
  const fr = await page.locator(".ssx-img").boundingBox();
  const sx = fr.width / 1100, sy = fr.height / 420;
  await page.mouse.move(fr.x + 30 * sx, fr.y + 300 * sy);
  await page.mouse.down();
  await page.mouse.move(fr.x + 300 * sx, fr.y + 350 * sy, { steps: 5 });
  await page.mouse.up();
  await expect(page.locator(".ssx-box.k-manual")).toHaveCount(1);

  // Export and check the pixels and the bytes.
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download clean copy" }).click()]);
  expect(dl.suggestedFilename()).toBe("chat-scrubbed.png");
  const bytes = new Uint8Array(await (await dl.createReadStream()).toArray().then((a) => Buffer.concat(a)));
  expect(metadataBlocks(bytes)).toEqual([]);
  await expect(page.getByText(/Saved\. The file was redrawn from scratch/)).toBeVisible();

  const px = await page.evaluate(async (b64) => {
    const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
    const x = c.getContext("2d"); x.drawImage(img, 0, 0);
    // Share of dark pixels in a row band: covered lines are all black, uncovered text lines are mostly white.
    const dark = (y0, y1) => { const d = x.getImageData(0, y0, c.width, y1 - y0).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 40) n++; return n / (d.length / 4); };
    return { email: dark(50, 66), phone: dark(140, 156), w: img.width };
  }, Buffer.from(bytes).toString("base64"));
  expect(px.w).toBe(1100);
  expect(px.email).toBeGreaterThan(0.3); // covered
  expect(px.phone).toBeLessThan(0.2); // turned off by the user, so still readable

  // Nothing read from the picture left the page or was stored.
  for (const n of ["jo.bloggs", "07700", "4111"]) expect(reqs.filter((r) => r.url.includes(n) || r.body.includes(n))).toEqual([]);
  const stored = await page.evaluate(async () => JSON.stringify({ ls: { ...localStorage }, ss: { ...sessionStorage }, db: (await indexedDB.databases?.())?.map((d) => d.name) ?? [] }));
  for (const n of ["jo.bloggs", "07700", "4111", "keyval", "traineddata"]) expect(stored).not.toContain(n);
});

test("screenshot scrubber: empty and broken files get a clear message", async ({ page }) => {
  await blockAnalytics(page);
  await page.goto("/tools/privacy/screenshot-scrubber");
  await page.locator('input[type="file"]').setInputFiles({ name: "empty.png", mimeType: "image/png", buffer: Buffer.alloc(0) });
  await expect(page.getByRole("alert")).toContainText("This file is empty.");
  await page.locator('input[type="file"]').setInputFiles({ name: "broken.png", mimeType: "image/png", buffer: Buffer.from("not a picture at all") });
  await expect(page.getByRole("alert")).toContainText("couldn't be opened as a picture");
});

/** Draw text lines into a PNG of the given size in the page. */
async function textPng(page, lines, w, h) {
  const b64 = await page.evaluate(({ lines, w, h }) => {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const x = c.getContext("2d");
    x.fillStyle = "#fff"; x.fillRect(0, 0, w, h);
    x.fillStyle = "#111"; x.font = "36px Arial, Helvetica, sans-serif"; x.textBaseline = "top";
    lines.forEach((l, i) => x.fillText(l, 40, 40 + i * 90));
    return c.toDataURL("image/png").split(",")[1];
  }, { lines, w, h });
  return Buffer.from(b64, "base64");
}

test("screenshot scrubber: a second picture opened quickly replaces the first completely", async ({ page }) => {
  await blockAnalytics(page);
  await page.goto("/tools/privacy/screenshot-scrubber");
  const a = await textPng(page, ["Email: jo.bloggs@example.com"], 1000, 200);
  const b = await textPng(page, ["Phone: 07700 900123"], 760, 180);
  const input = page.locator('input[type="file"]');
  await input.setInputFiles({ name: "a.png", mimeType: "image/png", buffer: a });
  await input.setInputFiles({ name: "b.png", mimeType: "image/png", buffer: b });

  const list = page.locator(".ssx-list");
  await expect(list.getByRole("checkbox", { name: /Phone/ })).toBeChecked({ timeout: 90_000 });
  await expect(page.getByRole("button", { name: "Download clean copy" })).toBeEnabled();
  await page.waitForTimeout(500); // give a stale read of A every chance to land
  await expect(list.getByRole("checkbox", { name: /Email/ })).toHaveCount(0);
  await expect(page.locator(".ssx-box")).toHaveCount(1);
  await expect(page.locator(".ssx-dims")).toHaveText("760 × 180");

  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download clean copy" }).click()]);
  expect(dl.suggestedFilename()).toBe("b-scrubbed.png");
  const bytes = Buffer.concat(await (await dl.createReadStream()).toArray());
  expect(bytes.readUInt32BE(16)).toBe(760); // PNG IHDR width

  // A broken file leaves the current picture, its boxes and download as they were.
  await input.setInputFiles({ name: "broken.png", mimeType: "image/png", buffer: Buffer.from("not a picture") });
  await expect(page.getByRole("alert").filter({ hasText: "couldn't be opened" })).toBeVisible();
  await expect(page.locator(".ssx-box")).toHaveCount(1);
  await expect(page.locator(".ssx-dims")).toHaveText("760 × 180");
  await expect(page.getByRole("button", { name: "Download clean copy" })).toBeEnabled();
});

for (const mode of ["Blur", "Pixelate"]) test(`screenshot scrubber: ${mode.toLowerCase()} leaves no original pixels, even at the edge and on transparency`, async ({ page }) => {
  await blockAnalytics(page);
  await page.goto("/tools/privacy/screenshot-scrubber");
  // Random noise, with a fully transparent band on the left where the box will sit against the edge.
  const b64 = await page.evaluate(() => {
    const W = 600, H = 300, c = document.createElement("canvas"); c.width = W; c.height = H;
    const x = c.getContext("2d"), d = x.createImageData(W, H);
    let s = 7; const rnd = () => ((s = (s * 1103515245 + 12345) >>> 0) >>> 16) & 255;
    for (let i = 0; i < W * H; i++) { const col = i % W; d.data.set([rnd(), rnd(), rnd(), col < 90 ? 0 : 255], i * 4); }
    x.putImageData(d, 0, 0);
    window.__orig = x.getImageData(0, 0, W, H).data;
    return c.toDataURL("image/png").split(",")[1];
  });
  await page.locator('input[type="file"]').setInputFiles({ name: "noise.png", mimeType: "image/png", buffer: Buffer.from(b64, "base64") });
  await expect(page.getByRole("button", { name: "Download clean copy" })).toBeEnabled({ timeout: 90_000 });
  await page.getByRole("button", { name: "Add box in the middle" }).click();
  const box = page.locator(".ssx-box.k-manual");
  await expect(box).toBeFocused();
  for (let i = 0; i < 8; i++) await page.keyboard.press("Shift+ArrowLeft"); // to the left edge
  await page.locator(".ssx-item select").last().selectOption({ label: mode });
  const r = await box.evaluate((el) => ["left", "top", "width", "height"].map((k) => parseFloat(el.style[k])));
  const rect = { x: Math.round((r[0] * 600) / 100), y: Math.round((r[1] * 300) / 100), w: Math.round((r[2] * 600) / 100), h: Math.round((r[3] * 300) / 100) };
  expect(rect.x).toBe(0);

  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download clean copy" }).click()]);
  const out = Buffer.concat(await (await dl.createReadStream()).toArray()).toString("base64");
  const res = await page.evaluate(async ({ out, rect }) => {
    const img = new Image(); img.src = `data:image/png;base64,${out}`; await img.decode();
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
    const x = c.getContext("2d"); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data, o = window.__orig;
    let n = 0, same = 0, seeThrough = 0, outsideSame = 0, outsideN = 0;
    for (let y = 0; y < c.height; y++) for (let xx = 0; xx < c.width; xx++) {
      const i = (y * c.width + xx) * 4, inside = xx >= rect.x && xx < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
      const eq = d[i] === o[i] && d[i + 1] === o[i + 1] && d[i + 2] === o[i + 2] && d[i + 3] === o[i + 3];
      if (inside) { n++; if (d[i + 3] !== 255) seeThrough++; if (eq) same++; }
      else if (o[i + 3] === 255 && xx > rect.x + rect.w + 40) { outsideN++; if (eq) outsideSame++; }
    }
    return { n, same, seeThrough, outside: outsideSame / outsideN };
  }, { out, rect });
  expect(res.n).toBeGreaterThan(1000);
  expect(res.seeThrough).toBe(0); // fully opaque, including the transparent band
  expect(res.same / res.n).toBeLessThan(0.01); // no original pixels survive inside the box
  expect(res.outside).toBeGreaterThan(0.99); // and the rest of the picture is untouched
});
