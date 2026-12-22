// Real screenshots of the Picmend editor AI tools (Eraser, Upscale, Faces) for the tool pages and image articles.
// Usage: npx astro dev --port 4433, then node scripts/picmend-shots-editor-ai.mjs <photo-dir> [eraser|upscale|faces...]
// Astro runs one dev server per project: if one is already up, point SHOTS_BASE at it (for example http://localhost:4321).
// <photo-dir> holds three public-domain photos from Wikimedia Commons:
//   beach.jpg  https://commons.wikimedia.org/wiki/File:Beach_ocean_waves_sand.jpg (Jon Sullivan, public domain, 1000×750)
//   doran.jpg  https://commons.wikimedia.org/wiki/File:DoranBeach3189.jpg (Stepheng3, released into the public domain, 1366×766)
//   solvay.jpg https://commons.wikimedia.org/wiki/File:Solvay_conference_1927.jpg (Benjamin Couprie, 1927, public domain)
// Sample files are built in SHOTS_FIX (default: <photo-dir>/../fixtures). Each run downloads the AI models from the site under test (/ai/*),
// and Upscale runs on the processor (about 6 s per 256 px tile), so allow a few minutes.
// Saves 912px-wide WebP files to public/picmend/shots/.
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const BASE = process.env.SHOTS_BASE || "http://localhost:4433";
const OUT = path.resolve("public/picmend/shots");
const W = 912;
const [dir, ...only] = process.argv.slice(2);
if (!dir) { console.error("Pass the folder with beach.jpg, doran.jpg and solvay.jpg (public-domain photos)."); process.exit(1); }
const FIX = path.resolve(process.env.SHOTS_FIX || path.join(dir, "..", "fixtures"));
const src = (n) => path.join(dir, n), fx = (n) => path.join(FIX, n);

async function makeFixtures() {
  await mkdir(FIX, { recursive: true });
  await sharp(src("beach.jpg")).jpeg({ quality: 92 }).toFile(fx("beach.jpg"));
  // A small 4:3 photo (400×300) so Upscale needs only four tiles.
  await sharp(src("doran.jpg")).extract({ left: 100, top: 0, width: 1021, height: 766 }).resize(400, 300).jpeg({ quality: 92 }).toFile(fx("doran-small.jpg"));
  // The whole photo: the face finder caught more faces in it (27 of 29) than in any tighter crop we tried.
  await sharp(src("solvay.jpg")).jpeg({ quality: 92 }).toFile(fx("solvay-group.jpg"));
}

async function open(browser, photo) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 820 }, deviceScaleFactor: 1, acceptDownloads: true });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.error("   page error:", e.message));
  await page.addInitScript(() => { try { localStorage.setItem("theme", "light"); localStorage.setItem("te-done-hide", "1"); } catch {} });
  await page.goto(`${BASE}/tools/image/image-editor`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  // astro-dev-toolbar only exists on the dev server; hide it so it does not overlap the tool.
  await page.addStyleTag({ content: "astro-dev-toolbar{display:none!important}*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}" });
  await page.locator('input[type="file"]').first().setInputFiles(photo);
  await page.locator(".ie-canvas").waitFor({ timeout: 30_000 });
  await page.waitForTimeout(800);
  return page;
}

const tool = async (page, name) => {
  await page.locator(`nav.ie-rail button[aria-label="${name}"]`).click();
  await page.waitForTimeout(400);
  // First use of an AI tool shows its model card; close it, the start card comes up again below.
  if (await page.locator(".ie-card").count()) await page.locator(".ie-card button", { hasText: "Not now" }).click();
};

/** Press an AI button, accept the download card and wait for the run to finish. */
async function run(page, button) {
  await button.click();
  await page.waitForTimeout(300);
  if (await page.locator(".ie-card").count()) await page.locator(".ie-card .sky").click();
  await page.locator(".ie-aiprog").waitFor({ state: "detached", timeout: 600_000 });
  await page.waitForTimeout(800);
}

/** Options panel plus canvas, saved as 912px WebP. */
async function shoot(page, name) {
  await page.evaluate(() => getSelection()?.removeAllRanges());
  await page.mouse.move(0, 0);
  await page.waitForTimeout(400);
  const a = await page.locator(".ie-left").boundingBox(), b = await page.locator(".ie-center").boundingBox();
  const PAD = 10, y = Math.min(a.y, b.y) - PAD;
  const clip = { x: a.x - PAD, y, width: b.x + b.width - a.x + PAD * 2, height: Math.max(a.y + a.height, b.y + b.height) - y + PAD };
  await save(await page.screenshot({ clip }), name);
}

async function save(buf, name) {
  const file = path.join(OUT, `${name}.webp`);
  const info = await sharp(buf).resize({ width: W }).webp({ quality: 82 }).toFile(file);
  console.log(`   ${path.relative(process.cwd(), file)} ${info.width}x${info.height}`);
}

/** Save the edited photo as PNG through the editor's own Save dialog. */
async function exportPng(page, file) {
  await page.getByRole("button", { name: "Save" }).first().click();
  await page.locator(".ie-export").waitFor();
  await page.locator(".ie-export [role=radio]", { hasText: "PNG" }).click();
  const [dl] = await Promise.all([page.waitForEvent("download"), page.locator(".ie-export button.sky").click()]);
  await dl.saveAs(file);
  await page.waitForTimeout(400);
  await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => d.close()));
  if (await page.locator(".ie-export").count()) await page.keyboard.press("Escape");
}

/** Two images side by side with a small label on each, 912px wide. */
async function pair(left, right, labels, name) {
  const half = (W - 8) / 2;
  const [l, r] = await Promise.all([left, right].map((img) => sharp(img).resize({ width: half }).png().toBuffer()));
  const h = (await sharp(l).metadata()).height;
  const tag = (t) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${t.length * 9 + 24}" height="30"><rect width="100%" height="30" rx="15" fill="rgba(20,20,20,.72)"/><text x="12" y="20" font-family="Helvetica, Arial, sans-serif" font-size="15" font-weight="600" fill="#fff">${t}</text></svg>`);
  const buf = await sharp({ create: { width: W, height: h, channels: 3, background: "#ffffff" } })
    .composite([{ input: l, left: 0, top: 0 }, { input: r, left: half + 8, top: 0 }, { input: tag(labels[0]), left: 12, top: 12 }, { input: tag(labels[1]), left: half + 20, top: 12 }])
    .png().toBuffer();
  await save(buf, name);
}

/** Paint zigzag strokes over a rectangle given in image pixels. */
async function paint(page, imgW, [x0, y0, x1, y1], step) {
  const box = await page.locator(".ie-box").boundingBox();
  const s = box.width / imgW;
  for (let y = y0; y <= y1; y += step) {
    await page.mouse.move(box.x + x0 * s, box.y + y * s);
    await page.mouse.down();
    await page.mouse.move(box.x + x1 * s, box.y + y * s, { steps: 10 });
    await page.mouse.up();
  }
}

const shots = {
  /** Eraser: the two people walking on the beach painted over, then the before and after. */
  async eraser(browser) {
    const page = await open(browser, fx("beach.jpg"));
    await tool(page, "Eraser");
    await paint(page, 1000, [128, 522, 300, 742], 22);
    await shoot(page, "ed-erase-paint");
    await run(page, page.locator(".ie-left button", { hasText: /^Erase$/ }));
    console.log("   ", (await page.locator(".ie-left").innerText()).replace(/\s+/g, " ").slice(0, 160));
    await exportPng(page, fx("beach-erased.png"));
    await pair(fx("beach.jpg"), fx("beach-erased.png"), ["Before", "After Erase"], "ed-erase-pair");
    await page.context().close();
  },
  /** Upscale: the panel on a 400×300 photo, then a zoomed crop of plain resizing against Upscale 2x. */
  async upscale(browser) {
    const page = await open(browser, fx("doran-small.jpg"));
    await tool(page, "Upscale");
    await shoot(page, "ed-upscale-panel");
    await run(page, page.locator(".ie-left button", { hasText: "Upscale 2x" }));
    console.log("   ", (await page.locator(".ie-left").innerText()).replace(/\s+/g, " ").slice(0, 160));
    await exportPng(page, fx("doran-upscaled.png"));
    await page.context().close();
    // Same 226×170 area of both 800×600 results, each shown at 2x with no smoothing so the difference is visible.
    const area = { left: 140, top: 236, width: 226, height: 170 };
    const zoom = (img) => sharp(img).extract(area).resize({ width: 452, kernel: "nearest" }).png().toBuffer();
    const plain = await sharp(fx("doran-small.jpg")).resize(800, 600, { kernel: "lanczos3" }).png().toBuffer();
    await pair(await zoom(plain), await zoom(fx("doran-upscaled.png")), ["Plain resize 2x", "Upscale 2x"], "ed-upscale-compare");
  },
  /** Faces: the 1927 Solvay group photo after Hide faces automatically in the Blur tool. */
  async faces(browser) {
    const page = await open(browser, fx("solvay-group.jpg"));
    await tool(page, "Blur");
    await run(page, page.locator(".ie-left .ie-teaser"));
    await page.keyboard.press("Escape");
    console.log("   ", (await page.locator(".ie-left").innerText()).replace(/\s+/g, " ").slice(0, 200));
    await shoot(page, "ed-faces");
    await page.context().close();
  },
};

await makeFixtures();
const browser = await chromium.launch();
try {
  for (const [name, fn] of Object.entries(shots)) {
    if (only.length && !only.includes(name)) continue;
    console.log(name);
    try { await fn(browser); } catch (e) { console.error(`   FAILED ${name}:`, e.message.split("\n")[0]); process.exitCode = 1; }
  }
} finally { await browser.close(); }
