// Screenshots for the tool how-to articles in src/content/articles/how-to-*.mdx.
// Usage: npx astro build && node scripts/guide-shots.mjs [tool...]
// Builds realistic demo files with Chromium, drives each tool on the built site, saves JPGs to public/articles/<slug>/.
import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const PORT = 4411, BASE = `http://localhost:${PORT}`;
const FIX = path.resolve(process.env.JCODE_SCRATCH_DIR || "/tmp", "guide-fixtures");
const only = process.argv.slice(2);

const css = `body{font-family:Helvetica,Arial,sans-serif;color:#1C1F16;margin:0}
.pg{width:794px;height:1123px;padding:64px 72px;box-sizing:border-box;page-break-after:always;position:relative}
h1{font-size:34px;margin:0 0 4px} .muted{color:#6b705f;font-size:14px} table{width:100%;border-collapse:collapse;margin-top:28px;font-size:14px}
th{text-align:left;background:#eef1e6;padding:10px} td{padding:10px;border-bottom:1px solid #dde1d3} .r{text-align:right}
.tot{margin-top:24px;font-size:20px;font-weight:bold;text-align:right} p{font-size:15px;line-height:1.55}
.hero{height:420px;border-radius:12px;background:url(PHOTO) center/cover}`;

const invoice = `<div class="pg"><h1>Invoice #2041</h1><div class="muted">Northwind Studio · 12 Harbour Road, Bristol · hello@northwind.studio</div>
<p style="margin-top:36px"><b>Bill to:</b> Acme Ltd, 4 Mill Lane, Leeds<br>Date: 3 December 2026<br>Due: 2 January 2027</p>
<table><tr><th>Description</th><th class="r">Qty</th><th class="r">Price</th><th class="r">Total</th></tr>
<tr><td>Website design</td><td class="r">1</td><td class="r">£2,400.00</td><td class="r">£2,400.00</td></tr>
<tr><td>Logo refresh</td><td class="r">1</td><td class="r">£650.00</td><td class="r">£650.00</td></tr>
<tr><td>Hosting (12 months)</td><td class="r">12</td><td class="r">£15.00</td><td class="r">£180.00</td></tr></table>
<div class="tot">Total due: £3,230.00</div>
<p style="margin-top:48px">Please pay by bank transfer within 30 days. Account name Northwind Studio, sort code 12-34-56, account 87654321.</p>
<p>Thank you for your business.</p></div>
<div class="pg"><h1>Project notes</h1><div class="muted">Attached to invoice #2041</div>
<p style="margin-top:32px">The new website launched on 28 November. All pages were moved from the old platform and checked on phones, tablets and desktops.</p>
<p>The logo refresh keeps the original wordmark but adds a simpler icon for small sizes such as browser tabs and social profiles.</p>
<p>Hosting renews automatically each year. We will email a reminder 30 days before the renewal date.</p></div>`;

const brochure = (photo) => [1, 2, 3].map((n) => `<div class="pg"><h1>Lakeside Retreat · ${["Rooms", "Dining", "Activities"][n - 1]}</h1>
<div class="muted">Brochure 2027 · page ${n}</div><div class="hero" style="margin-top:24px;background-image:url(${photo})"></div>
<p>Wake up to views across the water, walk the forest trails, then settle in by the fire. Every room has a private balcony and a rain shower.</p>
<p>Book direct at <a href="https://example.com">lakeside.example</a> for the best rates.</p></div>`).join("");

const receipt = (shop, items, hue) => `<body style="margin:0;background:hsl(${hue} 25% 80%);display:grid;place-items:center;width:900px;height:1200px">
<div style="background:#fff;width:520px;padding:40px;font-family:Courier New,monospace;box-shadow:0 20px 50px #0004;transform:rotate(${hue % 7 - 3}deg)">
<h2 style="text-align:center;margin:0">${shop}</h2><p style="text-align:center">${"=".repeat(28)}</p>
${items.map(([a, b]) => `<div style="display:flex;justify-content:space-between;font-size:20px;margin:8px 0"><span>${a}</span><span>${b}</span></div>`).join("")}
<p style="text-align:center">${"=".repeat(28)}</p><p style="text-align:center;font-size:18px">Thank you!</p></div></body>`;

async function makeFixtures(browser) {
  await mkdir(FIX, { recursive: true });
  const p = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  // A detailed "photo" so compression has real work to do.
  await p.setContent(`<body style="margin:0;width:1600px;height:1000px;background:
    radial-gradient(circle at 70% 30%,#fff6c9 0,#f7c86a 8%,transparent 30%),linear-gradient(#7fb6e0,#cfe6f2 45%,#2f5d50 46%,#1d3b33 60%,#3a6f8f 61%,#183447)">
    ${Array.from({ length: 400 }, (_, i) => `<i style="position:absolute;left:${(i * 37) % 1600}px;top:${600 + ((i * 53) % 400)}px;width:${3 + (i % 9)}px;height:2px;background:#fff${(i % 6) + 2}"></i>`).join("")}</body>`);
  const photo = await p.screenshot({ type: "jpeg", quality: 95 });
  await writeFile(path.join(FIX, "lake.jpg"), photo);
  const pdf = async (name, body) => { await p.setContent(`<style>${css}</style>${body}`); await p.waitForTimeout(200); await p.pdf({ path: path.join(FIX, name), width: "794px", height: "1123px", printBackground: true }); };
  await pdf("invoice.pdf", invoice);
  await pdf("brochure.pdf", brochure(`data:image/jpeg;base64,${photo.toString("base64")}`));
  const receipts = [["Corner Cafe", [["Flat white", "3.20"], ["Croissant", "2.80"], ["Total", "6.00"]], 30], ["City Taxi", [["Fare", "14.50"], ["Tip", "2.00"], ["Total", "16.50"]], 200], ["Train Ticket", [["Bristol - Leeds", "48.00"], ["Seat", "4.00"], ["Total", "52.00"]], 120]];
  for (const [i, [s, it, h]] of receipts.entries()) {
    await p.setViewportSize({ width: 900, height: 1200 });
    await p.setContent(receipt(s, it, h));
    await writeFile(path.join(FIX, `receipt-${i + 1}.jpg`), await p.screenshot({ type: "jpeg", quality: 90 }));
  }
  await p.setViewportSize({ width: 600, height: 180 });
  await p.setContent(`<body style="margin:0;background:transparent"><div style="font:italic 84px 'Snell Roundhand','Brush Script MT',cursive;color:#1F3F8F;padding:20px 30px">Jane Carter</div></body>`);
  await writeFile(path.join(FIX, "signature.png"), await p.screenshot({ omitBackground: true }));
  await p.close();
}

const fx = (n) => path.join(FIX, n);
const settle = (page, ms = 600) => page.waitForTimeout(ms);

async function newTool(browser, slug, { clean = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.addInitScript(() => { try { localStorage.setItem("theme", "light"); localStorage.setItem("pe-local-notice-v1", "1"); } catch {} });
  await page.goto(`${BASE}/tools/pdf/${slug}`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  if (clean) await page.addStyleTag({ content: "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}" });
  return page;
}

function shooter(slug) {
  const dir = path.resolve("public/articles", slug);
  let n = 0;
  return async (page, name, opts = {}) => {
    await mkdir(dir, { recursive: true });
    await settle(page, opts.wait ?? 500);
    const file = path.join(dir, `${String(++n).padStart(2, "0")}-${name}.jpg`);
    const o = { path: file, type: "jpeg", quality: 85 };
    if (opts.el) await opts.el.screenshot(o); else await page.screenshot({ ...o, clip: opts.clip });
    console.log("  ", path.relative(process.cwd(), file));
  };
}

/* ---------------- PDF editor ---------------- */
async function editor(browser) {
  const shot = shooter("how-to-edit-a-pdf");
  const page = await newTool(browser, "pdf-editor");
  await shot(page, "start");
  await page.locator('input[type="file"]').first().setInputFiles(fx("invoice.pdf"));
  const pg = page.locator(".pe-page").first();
  await pg.waitFor({ timeout: 30_000 });
  await settle(page, 1500);
  await shot(page, "workspace");
  await shot(page, "toolbar", { clip: await toolbar(page) });

  // Select an existing line.
  const line = page.locator(".pe-page").first().getByText("Website design", { exact: true }).first();
  await line.click();
  await shot(page, "select-line");
  await line.dblclick();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Website design and build");
  await shot(page, "edit-in-place");
  await page.keyboard.press("Escape");
  await settle(page);
  await shot(page, "text-properties", { el: page.locator(".pe-right") });

  // Format bar for text.
  const fb = page.locator(".pe-fmt, [class*=format]").first();
  if (await fb.count()) await shot(page, "format-bar", { clip: await around(page, line, 260, 120) });

  // Add text.
  await page.keyboard.press("Escape");
  await page.keyboard.press("t");
  await pg.click({ position: { x: 480, y: 120 } });
  await page.keyboard.type("PAID 15 Dec 2026");
  await page.keyboard.press("Escape");
  await shot(page, "add-text");
  // Style it via Inspector: size + colour red.
  await page.keyboard.press("Escape");

  // Box.
  await page.keyboard.press("r");
  await dragOn(page, pg, [470, 100], [700, 160]);
  await shot(page, "draw-box");
  await shot(page, "box-properties", { el: page.locator(".pe-right") });
  await page.keyboard.press("Escape");

  // Highlight the total.
  await page.keyboard.press("h");
  const tot = page.locator(".pe-page").first().getByText(/Total due/).first();
  const tb = await tot.boundingBox();
  await page.mouse.move(tb.x - 6, tb.y - 2); await page.mouse.down(); await page.mouse.move(tb.x + tb.width + 6, tb.y + tb.height + 2, { steps: 8 }); await page.mouse.up();
  await shot(page, "highlight");
  await page.keyboard.press("Escape");

  // Eraser over bank details.
  await page.keyboard.press("e");
  const bank = page.locator(".pe-page").first().getByText(/sort code/).first();
  const bb = await bank.boundingBox();
  await page.mouse.move(bb.x - 4, bb.y - 2); await page.mouse.down(); await page.mouse.move(bb.x + bb.width + 4, bb.y + bb.height + 2, { steps: 8 }); await page.mouse.up();
  await shot(page, "eraser");
  await page.keyboard.press("Escape");

  // Image (signature-like): use receipt image.
  await page.locator('input[accept="image/*"]').setInputFiles(fx("signature.png"));
  await settle(page, 1000);
  const pb = await pg.boundingBox();
  await page.mouse.click(pb.x + pb.width / 2, pb.y + pb.height / 2);
  await page.locator(".pe-right").getByRole("button", { name: "Crop" }).waitFor({ timeout: 10_000 });
  // Move the signature under "Thank you".
  await page.mouse.move(pb.x + pb.width / 2, pb.y + pb.height / 2); await page.mouse.down();
  await page.mouse.move(pb.x + pb.width / 2 - 140, pb.y + 610, { steps: 10 }); await page.mouse.up();
  await settle(page, 800);
  await shot(page, "add-image");
  await shot(page, "image-properties", { el: page.locator(".pe-right") });
  const imgBtn = page.locator(".pe-right").getByRole("button", { name: "Crop" });
  if (await imgBtn.count()) { await imgBtn.click(); await shot(page, "crop"); await page.locator(".pe-right").getByRole("button", { name: "Done cropping" }).click(); }
  await page.keyboard.press("Escape");

  // Right-click menu on empty space, table submenu.
  await page.keyboard.press("Escape");
  await page.locator(".pe-scroll, main").first().evaluate((el) => el.scrollTo(0, 0)).catch(() => {});
  await pg.click({ button: "right", position: { x: 620, y: 700 } });
  await page.getByRole("menuitem", { name: /Table/ }).hover();
  await settle(page, 600);
  const cells = page.locator(".pe-grid-pick button");
  if (await cells.count()) await cells.nth(2 * 8 + 3).hover();
  await shot(page, "context-insert-table");
  if (await cells.count()) await cells.nth(2 * 8 + 3).click();
  await settle(page, 800);
  await page.mouse.move(700, 500); await page.mouse.wheel(0, 320);
  await shot(page, "table");
  await shot(page, "table-properties", { el: page.locator(".pe-right") });
  // Right-click inside table cell.
  const tcell = page.locator(".pe-page").first().locator("td").first();
  if (await tcell.count()) { await tcell.click({ button: "right" }); await shot(page, "table-menu"); await page.keyboard.press("Escape"); }
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");

  // Document panel: find & replace.
  await page.locator(".pe-right").getByPlaceholder("Find text").fill("Northwind Studio");
  await page.locator(".pe-right").getByPlaceholder("Replace with").fill("Northwind Design");
  await shot(page, "find-replace", { el: page.locator(".pe-right") });

  // Pages + layers panels.
  await shot(page, "pages-panel", { el: page.locator(".pe-left") });
  await page.locator(".pe-left").getByRole("tab", { name: /Layers/ }).click();
  await shot(page, "layers-panel", { el: page.locator(".pe-left") });
  await page.locator(".pe-left").getByRole("tab", { name: /Pages/ }).click();

  // Command palette.
  await page.locator(".pe-canvas, main").first().click({ position: { x: 5, y: 5 } }).catch(() => {});
  await page.keyboard.press("Escape");
  await page.keyboard.press("/");
  await page.keyboard.type("high");
  await shot(page, "command-palette");
  await page.keyboard.press("Escape");
  await page.keyboard.press("/");
  await shot(page, "command-palette-all");
  await page.keyboard.press("Escape");

  // Save status + restore banner on reload.
  await shot(page, "save-status", { el: page.locator(".pe-doc") });
  await page.reload({ waitUntil: "networkidle" });
  await page.locator(".pe-page").first().waitFor({ timeout: 30_000 });
  await shot(page, "restored", { wait: 1500 });
  await page.context().close();
}

async function toolbar(page) {
  const a = await page.locator(".pe-tools").boundingBox(), b = await page.locator(".pe-right-top").boundingBox();
  return { x: a.x - 10, y: b.y - 8, width: b.x + b.width - a.x + 18, height: b.height + 16 };
}
async function around(page, loc, padX, padY) {
  const b = await loc.boundingBox();
  return { x: Math.max(0, b.x - padX), y: Math.max(0, b.y - padY), width: Math.min(1440, b.width + padX * 2), height: b.height + padY * 2 };
}
async function dragOn(page, el, a, b) {
  const box = await el.boundingBox();
  await page.mouse.move(box.x + a[0], box.y + a[1]); await page.mouse.down();
  await page.mouse.move(box.x + b[0], box.y + b[1], { steps: 10 }); await page.mouse.up();
}

/* ---------------- Image to PDF ---------------- */
async function imageToPdf(browser) {
  const shot = shooter("how-to-convert-images-to-pdf");
  const page = await newTool(browser, "image-to-pdf");
  await shot(page, "start");
  await page.locator('input[type="file"]').first().setInputFiles([fx("receipt-1.jpg"), fx("receipt-2.jpg"), fx("receipt-3.jpg")]);
  await page.locator(".thumbs li").nth(2).waitFor({ timeout: 30_000 });
  await shot(page, "workspace", { wait: 1500 });
  await shot(page, "options", { el: page.locator("aside, .side").first() });
  await page.getByRole("radio", { name: "A4" }).click();
  await shot(page, "a4", { wait: 1000 });
  await page.getByRole("radio", { name: "Landscape" }).click();
  await shot(page, "landscape", { wait: 1000 });
  await page.getByRole("radio", { name: "Portrait" }).click();
  await page.getByRole("radio", { name: "Large" }).click();
  await shot(page, "margin-large", { wait: 1000 });
  await shot(page, "thumbs", { el: page.locator(".thumbs").first() });
  await page.getByRole("button", { name: /Move receipt-3.jpg earlier/ }).click();
  await shot(page, "reordered", { el: page.locator(".thumbs").first() });
  await page.context().close();
}

/* ---------------- Compress ---------------- */
async function compress(browser) {
  const shot = shooter("how-to-compress-a-pdf");
  const page = await newTool(browser, "compress-pdf");
  await shot(page, "start");
  await page.locator('input[type="file"]').first().setInputFiles(fx("brochure.pdf"));
  await page.getByRole("button", { name: /Download PDF/ }).first().waitFor({ timeout: 60_000 });
  await shot(page, "result", { wait: 1500 });
  await shot(page, "sidebar", { el: page.locator("aside, .side").first() });
  await page.getByRole("button", { name: "Original" }).click();
  await shot(page, "compare-original", { wait: 1200 });
  await page.getByRole("radio", { name: /Max/ }).click();
  await page.getByRole("button", { name: /Download PDF/ }).first().waitFor({ timeout: 60_000 });
  await shot(page, "max", { wait: 2000 });
  await page.context().close();
}

/* ---------------- PDF to images ---------------- */
async function toImages(browser) {
  const shot = shooter("how-to-convert-pdf-to-images");
  const page = await newTool(browser, "pdf-to-images");
  await shot(page, "start");
  await page.locator('input[type="file"]').first().setInputFiles(fx("brochure.pdf"));
  await page.locator(".thumbs").first().waitFor({ timeout: 30_000 });
  await shot(page, "workspace", { wait: 2000 });
  await shot(page, "options", { el: page.locator("aside, .side").first() });
  await page.getByRole("radio", { name: /JPG/ }).click();
  await shot(page, "jpg-quality", { el: page.locator("aside, .side").first() });
  await page.locator("input.range").fill("1, 3");
  await page.locator("input.range").blur();
  await shot(page, "range", { el: page.locator("aside, .side").first() });
  await shot(page, "thumbs", { el: page.locator(".thumbs").first() });
  await page.context().close();
}

/* ---------------- PDF to HTML ---------------- */
async function toHtml(browser) {
  const shot = shooter("how-to-convert-pdf-to-html");
  const page = await newTool(browser, "pdf-to-html");
  await shot(page, "start");
  await page.locator('input[type="file"]').first().setInputFiles(fx("brochure.pdf"));
  await page.getByRole("button", { name: /Download HTML/ }).waitFor({ timeout: 60_000 });
  await shot(page, "result", { wait: 2500 });
  await shot(page, "sidebar", { el: page.locator("aside, .side").first() });
  await page.getByRole("button", { name: "Fit width" }).click();
  await shot(page, "fit-width", { wait: 1500 });
  await page.context().close();
}


/* ---------------- Merge ---------------- */
async function merge(browser) {
  const shot = shooter("how-to-merge-pdf-files");
  const page = await newTool(browser, "merge-pdf");
  await shot(page, "start");
  await page.locator('input[type="file"]').first().setInputFiles([fx("invoice.pdf"), fx("brochure.pdf")]);
  await page.locator(".pk-file").nth(1).waitFor({ timeout: 30_000 });
  await shot(page, "files", { wait: 1500 });
  await page.getByRole("button", { name: "Move brochure.pdf up" }).click();
  await page.getByLabel(/Pages to use from invoice.pdf/).fill("1");
  await shot(page, "reorder-pages", { wait: 1000 });
  await page.context().close();
}

/* ---------------- Split ---------------- */
async function split(browser) {
  const shot = shooter("how-to-split-a-pdf");
  const page = await newTool(browser, "split-pdf");
  await shot(page, "start");
  await page.locator('input[type="file"]').first().setInputFiles(fx("brochure.pdf"));
  await page.locator(".pk-modes").waitFor({ timeout: 30_000 });
  await shot(page, "extract", { wait: 1500 });
  await page.getByRole("radio", { name: /Split by ranges/ }).click();
  await shot(page, "ranges", { wait: 800 });
  await page.getByRole("radio", { name: /Single pages/ }).click();
  await shot(page, "single", { wait: 800 });
  await page.context().close();
}

/* ---------------- Sign ---------------- */
async function sign(browser) {
  const shot = shooter("how-to-sign-a-pdf");
  const page = await newTool(browser, "sign-pdf");
  await shot(page, "start");
  await page.locator('input[type="file"]').first().setInputFiles(fx("invoice.pdf"));
  const pg = page.locator(".pe-page").first();
  await pg.waitFor({ timeout: 30_000 });
  await settle(page, 1500);
  await page.locator('input[accept="image/*"]').setInputFiles(fx("signature.png"));
  await settle(page, 1000);
  const pb = await pg.boundingBox();
  await page.mouse.click(pb.x + pb.width / 2, pb.y + pb.height / 2);
  await page.locator(".pe-right").getByRole("button", { name: "Crop" }).waitFor({ timeout: 10_000 });
  await page.mouse.move(pb.x + pb.width / 2, pb.y + pb.height / 2); await page.mouse.down();
  await page.mouse.move(pb.x + pb.width / 2 - 140, pb.y + 610, { steps: 10 }); await page.mouse.up();
  await shot(page, "signature", { wait: 800 });
  await page.keyboard.press("Escape");
  await page.keyboard.press("t");
  await pg.click({ position: { x: 420, y: 700 } });
  await page.keyboard.type("21 December 2026");
  await page.keyboard.press("Escape");
  await shot(page, "date", { wait: 800 });
  await page.context().close();
}

/* ---------------- Best free PDF editor ---------------- */
async function best(browser) {
  const shot = shooter("best-free-pdf-editor");
  const page = await newTool(browser, "pdf-editor");
  await page.locator('input[type="file"]').first().setInputFiles(fx("invoice.pdf"));
  await page.locator(".pe-page").first().waitFor({ timeout: 30_000 });
  await shot(page, "workspace", { wait: 1500 });
  const line = page.locator(".pe-page").first().getByText("Website design", { exact: true }).first();
  const clip = await around(page, line, 220, 140);
  await line.dblclick();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Website design and build");
  await shot(page, "edit-in-place", { clip });
  await page.context().close();
}

const JOBS = { merge, split, sign, best, editor, "image-to-pdf": imageToPdf, compress, "to-images": toImages, "to-html": toHtml };

const server = spawn("node", ["tests/serve.mjs", String(PORT)], { stdio: "ignore" });
await new Promise((r) => setTimeout(r, 800));
const browser = await chromium.launch();
try {
  await makeFixtures(browser);
  for (const [name, fn] of Object.entries(JOBS)) {
    if (only.length && !only.includes(name)) continue;
    console.log(name);
    try { await fn(browser); } catch (e) { console.error(`  FAILED ${name}:`, e.message.split("\n")[0]); }
  }
} finally {
  await browser.close();
  server.kill();
}
