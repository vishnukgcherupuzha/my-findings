// Real screenshots of the metadata remover, the convert tool and the Compress to 20 KB page.
// Usage: npx astro dev --port 4432, then node scripts/picmend-shots-tools.mjs <photo-dir> [metadata|formats|compress20...]
// Astro runs one dev server per project: if one is already up, point SHOTS_BASE at it (for example http://localhost:4321).
// <photo-dir> holds freely licensed photos, each needed only by its own shot:
//   trafalgar.jpg (metadata) and harbour.jpg (formats), both landscape
//   phone.jpg (compress20)  https://commons.wikimedia.org/wiki/File:Connect_four_and_gazebo_at_a_park_in_Bainbridge,_GA.jpg (CC0, iPhone 12, 4032×3024)
// Sample files are built in SHOTS_FIX (default: <photo-dir>/../fixtures). The EXIF written into the metadata sample is dummy data:
// the public coordinates of Trafalgar Square, a made-up phone model and date. Never use a photo with real personal metadata.
// Saves 912px-wide WebP files to public/picmend/shots/.
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const BASE = process.env.SHOTS_BASE || "http://localhost:4432";
const OUT = path.resolve("public/picmend/shots");
const W = 912;
const [dir, ...only] = process.argv.slice(2);
if (!dir) { console.error("Pass the folder with the freely licensed photos listed at the top of this script."); process.exit(1); }
const FIX = path.resolve(process.env.SHOTS_FIX || path.join(dir, "..", "fixtures"));
const src = (n) => path.join(dir, n), fx = (n) => path.join(FIX, n);

const fixtures = {
  // Dummy EXIF: Trafalgar Square (51.5080 N, 0.1281 W), invented camera and date.
  metadata: () => sharp(src("trafalgar.jpg")).resize({ width: 1600 }).jpeg({ quality: 90 }).withExif({
    IFD0: { Make: "Apple", Model: "iPhone 15 Pro", Software: "17.6.1", DateTime: "2024:12:23 18:42:10" },
    IFD2: { DateTimeOriginal: "2024:12:23 18:42:10" },
    IFD3: { GPSLatitudeRef: "N", GPSLatitude: "51/1 30/1 2880/100", GPSLongitudeRef: "W", GPSLongitude: "0/1 7/1 4116/100" },
  }).toFile(fx("trafalgar-square.jpg")),
  // The same pixels saved twice, so the list shows how the starting format changes the size.
  async formats() {
    const harbour = sharp(src("harbour.jpg")).resize({ width: 1600 });
    await harbour.clone().jpeg({ quality: 90 }).toFile(fx("harbour-from-jpg.jpg"));
    await harbour.clone().png().toFile(fx("harbour-from-png.png"));
  },
  // Saving through sharp drops the original metadata, location included.
  compress20: () => sharp(src("phone.jpg")).rotate().jpeg({ quality: 93 }).toFile(fx("park-photo.jpg")),
};

async function open(browser, url) {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.error("   page error:", e.message));
  await page.addInitScript(() => { try { localStorage.setItem("theme", "light"); } catch {} });
  await page.goto(`${BASE}${url}`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  // astro-dev-toolbar only exists on the dev server; hide it so it does not overlap the tool.
  await page.addStyleTag({ content: "astro-dev-toolbar{display:none!important}*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}" });
  return page;
}

/** Screenshot the tool (root element plus a small margin of page background) and save it as 912px WebP. */
async function shoot(page, root, name) {
  const el = page.locator(root).first();
  await el.scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(500);
  const b = await el.boundingBox();
  const PAD = Math.max(8, (W - b.width) / 2); // the tool is about 884px wide at this viewport, so the capture is 912px without scaling
  const buf = await page.screenshot({ clip: { x: b.x - PAD, y: b.y - PAD, width: b.width + PAD * 2, height: b.height + PAD * 2 } });
  const file = path.join(OUT, `${name}.webp`);
  const info = await sharp(buf).resize({ width: W }).webp({ quality: 82 }).toFile(file);
  console.log(`   ${path.relative(process.cwd(), file)} ${info.width}x${info.height} (tool ${Math.round(b.width)}px wide)`);
}

const drop = (page, ...files) => page.locator('input[type="file"]').first().setInputFiles(files);
const batchDone = (page, n, verb) => page.getByText(new RegExp(`${n} of ${n} photos? ${verb}$`)).first().waitFor({ timeout: 20_000 }); // a "Done" stamp sits in front

const shots = {
  async metadata(browser) {
    const page = await open(browser, "/tools/privacy/remove-photo-metadata");
    await drop(page, fx("trafalgar-square.jpg"));
    await page.locator(".mdr-item").first().waitFor({ timeout: 30_000 });
    await shoot(page, ".tk.mdr", "metadata");
    console.log("   ", (await page.locator(".mdr-item").first().innerText()).replace(/\s+/g, " "));
  },
  async formats(browser) {
    const page = await open(browser, "/tools/image/convert-image");
    await page.getByRole("radio", { name: "WebP" }).click();
    await page.getByRole("slider", { name: "Quality" }).focus();
    for (let i = 0; i < 12; i++) await page.keyboard.press("ArrowLeft"); // 92% → 80%
    await drop(page, fx("harbour-from-png.png"), fx("harbour-from-jpg.jpg"));
    await page.waitForTimeout(600);
    await batchDone(page, 2, "converted");
    await shoot(page, ".tk.pm", "formats");
    for (const t of await page.locator(".pm-li").allInnerTexts()) console.log("   ", t.replace(/\s+/g, " "));
  },
  async compress20(browser) {
    const page = await open(browser, "/tools/image/compress-image-to-20kb");
    await drop(page, fx("park-photo.jpg"));
    await batchDone(page, 1, "compressed");
    await shoot(page, ".tk.pm", "compress-20kb");
    console.log("   ", (await page.locator(".pm-li").first().innerText()).replace(/\s+/g, " "));
  },
};

await mkdir(FIX, { recursive: true });
const browser = await chromium.launch();
try {
  for (const [name, fn] of Object.entries(shots)) {
    if (only.length && !only.includes(name)) continue;
    console.log(name);
    await fixtures[name]();
    await fn(browser);
  }
} finally { await browser.close(); }
