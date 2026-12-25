// Every page in the sitemap answers at its own address, and no link between our pages goes through a redirect.
import { test, expect } from "./fixtures.js";
import { fixture, hideDoneModal, upload } from "./helpers.js";
import { readFileSync } from "node:fs";

const PORT = Number(process.env.PORT) || 4410, SITE = "vshnoooooo.uk", LOCAL = `site.localhost:${PORT}`;
const live = (s) => s.replace(new RegExp(`http://((?:\\w+\\.)?)${LOCAL}`, "g"), `https://$1${SITE}`);
const ours = (u) => u.hostname === SITE || u.hostname.endsWith(`.${SITE}`);
const attr = (html, re) => html.match(re)?.[1];

test.beforeEach(({}, info) => { test.skip(info.project.name !== "desktop", "same files in every browser"); });

test("sitemap pages and the links on them need no redirect", async ({ request }) => {
  test.setTimeout(120_000);
  const get = (url) => { const u = new URL(url); return request.get(`http://localhost:${PORT}${u.pathname}${u.search}`, { headers: { host: u.hostname.replace(SITE, LOCAL) }, maxRedirects: 0 }); };
  const urls = [...readFileSync("dist-brands/sitemap-0.xml", "utf8").matchAll(/<loc>([^<]+)/g)].map((m) => m[1]);
  expect(urls.length).toBeGreaterThan(100);
  expect(urls.filter((u) => /\/tools\/(pdf|image|privacy)(\/|$)/.test(u))).toEqual([]);

  const wrong = [], links = new Map();
  for (const url of urls) {
    const res = await get(url), html = live(await res.text());
    if (res.status() !== 200) { wrong.push(`${res.status()} ${url}`); continue; }
    const canonical = attr(html, /<link rel="canonical" href="([^"]+)"/), og = attr(html, /<meta property="og:url" content="([^"]+)"/);
    if (new URL(canonical).href !== new URL(url).href || og !== canonical) wrong.push(`${url} says canonical ${canonical}, og:url ${og}`);
    if (/vshnoooooo\.uk\/tools\/(pdf|image|privacy)\b/.test(html)) wrong.push(`${url} names an old address`);
    for (const [, href] of html.replace(/<script\b[\s\S]*?<\/script>/g, "").matchAll(/<a\s(?:[^>"']|"[^"]*"|'[^']*')*?\bhref="([^"]*)"/g)) {
      const to = new URL(href.replaceAll("&amp;", "&"), url);
      to.hash = "";
      if (/^https?:$/.test(to.protocol) && ours(to) && !links.has(to.href)) links.set(to.href, url);
    }
  }
  expect(links.size).toBeGreaterThan(100);
  for (const [to, from] of links) { const s = (await get(to)).status(); if (s !== 200) wrong.push(`${s} ${to}, linked from ${from}`); }
  expect(wrong).toEqual([]);
});

for (const [brand, slug, file, ready] of [["linemend", "pdf-editor", "sample.pdf", ".pe-back"], ["picmend", "image-editor", "photo-upright.jpg", ".ie-back"]]) {
  test(`links drawn by the ${slug} go straight to their address`, async ({ page }) => {
    await hideDoneModal(page);
    await page.goto(`http://${brand}.${LOCAL}/${slug}`);
    await upload(page, fixture(file));
    await expect(page.locator(ready).first()).toBeVisible({ timeout: 20_000 });
    const hrefs = await page.locator("a[href]").evaluateAll((els) => els.map((e) => e.getAttribute("href")));
    expect(hrefs.filter((h) => /\/tools\/(pdf|image|privacy)(\/|$)/.test(h) || h === "/tools")).toEqual([]);
  });
}
