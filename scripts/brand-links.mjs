// Build step (called from astro.config.mjs after the build): points every page link at the page's public address, so links to
// a brand's pages go straight to its subdomain once that is switched on (src/brands.js) and not through a redirect. Done on
// the built HTML, so articles and components keep their plain /tools/... links, which also work in `astro dev`.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { brandOf, pathOf, publicHref, SWITCHES } from "../src/brands.js";

// A whole <script> (skipped), or one <a ...> tag. Quoted attributes may contain ">".
const PARTS = /<script\b[\s\S]*?<\/script>|<a\s(?:[^>"']|"[^"]*"|'[^']*')*>/g;

/** Where a link in the build points. Nothing changes until a brand's tools are switched on; then its home page link does too.
 *  @param {string} href @param {import("../src/brands.js").Switches} [sw] */
export const linkHref = (href, sw = SWITCHES) => (sw.tools[brandOf(pathOf(href))?.id ?? ""] ? publicHref(href, sw) : href);

/** @param {string} html @param {import("../src/brands.js").Switches} [sw] */
export const rewriteHtml = (html, sw = SWITCHES) => html.replace(PARTS, (part) => (part.startsWith("<script") ? part
  : part.replace(/(\shref=")(\/(?!\/)[^"]*)/, (_, before, href) => before + linkHref(href, sw))));

export function rewriteLinks(distUrl) {
  const dist = fileURLToPath(distUrl);
  let count = 0;
  for (const f of readdirSync(dist, { recursive: true }).filter((x) => x.endsWith(".html"))) {
    const html = readFileSync(join(dist, f), "utf8"), out = rewriteHtml(html);
    if (out !== html) { writeFileSync(join(dist, f), out); count++; }
  }
  return count;
}
