// Picmend image editor: open a photo, edit with every core tool, save, and prove nothing is uploaded.
import { test, expect } from "./fixtures.js";
import { blockAnalytics, hideDoneModal } from "./helpers.js";

/** A 1200×800 JPEG made in the page, so the test needs no binary fixture. */
async function photo(page) {
  const b64 = await page.evaluate(() => {
    const c = document.createElement("canvas"); c.width = 1200; c.height = 800; const x = c.getContext("2d");
    const g = x.createLinearGradient(0, 0, 0, 800); g.addColorStop(0, "#F6B26B"); g.addColorStop(1, "#20505F");
    x.fillStyle = g; x.fillRect(0, 0, 1200, 800); x.fillStyle = "#222"; x.fillRect(700, 400, 30, 200);
    return c.toDataURL("image/jpeg", 0.9).split(",")[1];
  });
  return { name: "beach.jpg", mimeType: "image/jpeg", buffer: Buffer.from(b64, "base64") };
}

test.beforeEach(async ({ page }) => { await blockAnalytics(page); await hideDoneModal(page); });

test("image editor: open, adjust, text, blur, crop, undo, save, no upload", async ({ page, isMobile }) => {
  const sent = [];
  page.on("request", (r) => { if (r.method() !== "GET" || r.postData()) sent.push(r.url()); });
  await page.goto("/tools/image/image-editor");
  await page.locator('input[type="file"]').setInputFiles(await photo(page));
  await expect(page.locator(".ie-canvas")).toBeVisible();
  const tool = (name) => page.locator(isMobile ? ".ie-mbar .ie-tool" : ".ie-rail .ie-tool", { hasText: name });

  // Phones show one tool at a time: finish it before picking the next.
  const done = async () => { if (isMobile) await page.getByRole("button", { name: /^Done with/ }).click(); };

  await tool("Adjust").click();
  await page.getByRole("button", { name: isMobile ? /^Auto/ : /Auto enhance/ }).click();
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeEnabled();
  await done();

  await tool("Text").click();
  await page.getByRole("button", { name: isMobile ? "Add text" : "+ Add text" }).click();
  await page.locator("#ie-text-input").fill("Hello");
  await done();
  if (isMobile) await page.getByRole("button", { name: "Layers" }).click();
  await expect(page.locator(".ie-layers")).toContainText("Hello");
  if (isMobile) await page.locator(".ie-scrim2").click({ position: { x: 10, y: 300 } });

  await tool("Blur").click();
  const box = await page.locator(".ie-box").boundingBox();
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.2);
  await page.mouse.down(); await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.4, { steps: 5 }); await page.mouse.up();
  await done();

  await tool("Crop").click();
  await page.getByRole("radio", { name: "Square" }).click();
  await expect(page.locator(isMobile ? ".ie-tbar" : ".ie-pb")).toContainText("800 × 800");

  await page.getByRole("button", { name: "Save" }).first().click();
  await expect(page.getByRole("dialog")).toContainText("800 × 800 px");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /^Download/ }).click()]);
  expect(dl.suggestedFilename()).toBe("beach-edited.jpg");

  // Reload: work comes back from this device.
  await page.reload();
  await expect(page.locator(".ie-canvas")).toBeVisible();
  await expect(page.locator(".ie-toast")).toContainText("restored");

  expect(sent).toEqual([]);
});

test("image editor: AI tools explain themselves before downloading anything", async ({ page, isMobile }) => {
  const hf = [];
  page.on("request", (r) => { if (/huggingface|hf\.co|jsdelivr/.test(r.url())) hf.push(r.url()); });
  await page.goto("/tools/image/image-editor");
  await page.locator('input[type="file"]').setInputFiles(await photo(page));
  if (isMobile) await page.locator(".ie-mbar .ie-tool", { hasText: "AI" }).click();
  await (isMobile ? page.getByRole("button", { name: /Remove BG/ }) : page.locator(".ie-rail .ie-tool", { hasText: "Remove BG" })).click();
  const card = page.getByRole("dialog");
  await expect(card).toContainText("Your photo is never uploaded");
  await expect(card).toContainText("Apache-2.0");
  await expect(card).toContainText("MB");
  await card.getByRole("button", { name: "Not now" }).click();
  expect(hf).toEqual([]);
});

test("AI & privacy page lists every model", async ({ page }) => {
  await page.goto("/tools/image/ai-privacy");
  for (const name of ["Remove background", "Magic eraser", "Smart select", "Upscale 2x", "Hide faces"]) await expect(page.locator("main")).toContainText(name);
});
