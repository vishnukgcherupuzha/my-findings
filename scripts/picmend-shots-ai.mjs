// Real screenshots of the Picmend AI tools for the image articles: a background-removal before/after and the AI model card.
// Usage: npx astro dev --port 4431, then node scripts/picmend-shots-ai.mjs <photo.jpg> [bg|card...]
// The photo must be freely licensed. The first run downloads the AI model from the site (/ai/*), so allow a few minutes.
// Saves 912px-wide WebP files to public/picmend/shots/.
import { chromium } from "@playwright/test";
import sharp from "sharp";
import path from "node:path";

const BASE = process.env.SHOTS_BASE || "http://localhost:4431";
const OUT = path.resolve("public/picmend/shots");
const W = 912;
const [photo, ...only] = process.argv.slice(2);
if (!photo) { console.error("Pass the path of a freely licensed sample photo."); process.exit(1); }

async function open(browser, slug) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.error("   page error:", e.message));
  await page.addInitScript(() => { try { localStorage.setItem("theme", "light"); } catch {} });
  await page.goto(`${BASE}/tools/image/${slug}`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  // astro-dev-toolbar only exists on the dev server; hide it so it does not overlap the tool.
  await page.addStyleTag({ content: "astro-dev-toolbar{display:none!important}*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}" });
  return page;
}

async function save(buf, name) {
  const file = path.join(OUT, `${name}.webp`);
  const info = await sharp(buf).resize({ width: W }).webp({ quality: 82 }).toFile(file);
  console.log(`   ${path.relative(process.cwd(), file)} ${info.width}x${info.height}`);
}

/** Remove background: drop the photo, wait for the real model run, capture the before/after slider. */
async function bg(browser) {
  const page = await open(browser, "remove-background");
  await page.locator('input[type="file"]').first().setInputFiles(photo);
  const done = page.locator(".pm-bg");
  await done.waitFor({ timeout: 480_000 });
  await page.locator(".pm-cmp-b").waitFor({ timeout: 30_000 });
  // Widen or narrow the window until the tool is exactly 912px, so the shot is not rescaled.
  for (let i = 0; i < 4; i++) {
    const w = Math.round((await done.boundingBox()).width);
    if (w === W) break;
    const v = page.viewportSize();
    await page.setViewportSize({ width: v.width + (W - w), height: v.height });
    await page.waitForTimeout(300);
  }
  console.log("   tool width", Math.round((await done.boundingBox()).width));
  await page.waitForTimeout(1200);
  await done.scrollIntoViewIfNeeded();
  await save(await done.screenshot(), "bg-pet");
  await page.context().close();
}

/** Editor: open the photo, ask for Remove background, capture the model card shown before anything downloads. */
async function card(browser) {
  const page = await open(browser, "image-editor");
  await page.locator('input[type="file"]').first().setInputFiles(photo);
  await page.getByRole("button", { name: /Remove BG/ }).first().click({ timeout: 60_000 });
  const dlg = page.locator(".ie-card");
  await dlg.waitFor({ timeout: 30_000 });
  await page.getByText("Checking…").waitFor({ state: "detached", timeout: 15_000 });
  await page.waitForTimeout(600);
  const b = await dlg.boundingBox();
  const pad = 28;
  const clip = { x: Math.round(b.x + b.width / 2 - W / 2), y: Math.max(0, Math.round(b.y - pad)), width: W, height: Math.round(b.height + pad * 2) };
  await save(await page.screenshot({ clip }), "ai-card");
  await page.context().close();
}

const JOBS = { bg, card };
const browser = await chromium.launch();
try {
  for (const [name, fn] of Object.entries(JOBS)) {
    if (only.length && !only.includes(name)) continue;
    console.log(name);
    try { await fn(browser); } catch (e) { console.error(`   FAILED ${name}:`, e.message.split("\n")[0]); process.exitCode = 1; }
  }
} finally {
  await browser.close();
}
