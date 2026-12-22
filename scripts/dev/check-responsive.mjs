// Loads every page at phone to desktop widths and reports sideways overflow, content cut off at the screen edge,
// wrapped nav links, and (phone widths) touch targets under 44px. Inline text links are exempt.
// Usage: node scripts/dev/check-responsive.mjs [base URL] [path filter]   Pages come from dist/, so build first.
import { chromium } from "@playwright/test";
import { readdirSync } from "node:fs";

const base = process.argv[2] ?? "http://localhost:4321";
const filter = process.argv[3] ?? "";
const WIDTHS = [320, 390, 600, 768, 890, 1024, 1280];
const root = new URL("../../dist/", import.meta.url);
const dir = readdirSync(root).includes("client") ? new URL("client/", root) : root;
const pages = readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith(".html"))
  .map((f) => "/" + f.replace(/(^|\/)index\.html$/, "").replace(/\.html$/, "")).filter((p) => p.includes(filter)).sort();

/** Runs in the page. Returns short problem strings. */
function audit(phone) {
  const W = document.documentElement.clientWidth, out = [];
  const name = (e) => `${e.tagName.toLowerCase()}${typeof e.className === "string" && e.className ? "." + e.className.trim().split(/\s+/)[0] : ""}`;
  const seen = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const over = document.documentElement.scrollWidth - W;
  if (over > 0) out.push(`overflow +${over}px`);
  // Inside something that scrolls sideways or clips on purpose, being past the edge is fine.
  const boxed = (e) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(p).overflowX)) return true; return false; };
  for (const e of document.querySelectorAll("body *")) {
    if (e.closest("svg") !== null && e.tagName !== "svg") continue;
    if (e.closest("astro-dev-toolbar, [aria-hidden=true]") || !seen(e)) continue;
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    if ((r.right > W + 1 || r.left < -1) && r.right > 0 && r.width > 1 && !boxed(e)) out.push(`cut off: ${name(e)}`);
    const sh = getComputedStyle(e).boxShadow.match(/(-?[\d.]+)px (-?[\d.]+)px 0px/);
    if (sh && !boxed(e) && r.width < W && r.right + Number(sh[1]) > W) out.push(`shadow cut off: ${name(e)}`);
    if (e.matches(".nav a") && r.height > 0) {
      const range = document.createRange(); range.selectNodeContents(e);
      if (new Set([...range.getClientRects()].filter((q) => q.width > 1).map((q) => Math.round(q.bottom / 12))).size > 2) out.push(`wrapped nav: ${e.textContent.trim().slice(0, 20)}`);
    }
    if (phone && e.matches("a[href], button, select, summary, [role=button], input:not([type=hidden], [type=file], [type=range])")) {
      if (e.matches("a") && getComputedStyle(e).display === "inline") continue;
      const hit = e.matches("input[type=checkbox], input[type=radio]") ? (e.closest("label") ?? e) : e;
      const h = hit.getBoundingClientRect(), after = getComputedStyle(hit, "::after");
      const grow = after.position === "absolute" && after.content !== "none" ? Math.max(0, -parseFloat(after.top) || 0) * 2 : 0;
      if (Math.min(h.width, h.height) + grow < 43.5) out.push(`small ${Math.round(h.width)}x${Math.round(h.height)}: ${name(e)} "${(e.getAttribute("aria-label") ?? e.textContent).trim().slice(0, 18)}"`);
    }
  }
  return [...new Set(out)];
}

const found = new Map(); // problem -> list of "path@width"
const browser = await chromium.launch();
const queue = [...pages];
await Promise.all(Array.from({ length: 5 }, async () => {
  const page = await browser.newPage();
  page.setDefaultTimeout(20000);
  for (let path; (path = queue.shift());) {
    try {
      await page.setViewportSize({ width: WIDTHS[0], height: 800 });
      await page.goto(base + path, { waitUntil: "load" });
      await page.waitForTimeout(250);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 800 });
        await page.waitForTimeout(60);
        for (const p of await page.evaluate(audit, width < 600)) found.set(p, [...(found.get(p) ?? []), `${path}@${width}`]);
      }
    } catch (e) { found.set(`failed: ${e.message.split("\n")[0]}`, [...(found.get(`failed: ${e.message.split("\n")[0]}`) ?? []), path]); }
  }
}));
await browser.close();
for (const [p, where] of [...found].sort((a, b) => b[1].length - a[1].length)) console.log(`${String(where.length).padStart(4)}  ${p}   ${where.slice(0, 3).join("  ")}`);
console.log(`${pages.length} pages x ${WIDTHS.length} widths, ${found.size} kinds of problem`);
process.exitCode = found.size ? 1 : 0;
