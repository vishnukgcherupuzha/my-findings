// run_worker_first in wrangler.toml: a page missing from the list would be a 404 at its short address, and Cloudflare allows
// 100 entries, none of them already covered by another. The expected list comes from the page files, so a new tool fails here until it is added.
import { expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";

const FIXED = ["/api/*", "/ai/*", "/", "/tools", "/tools/pdf", "/tools/image", "/tools/privacy", "/tools/pdf/*", "/tools/image/*", "/tools/privacy/*", "/tutorials*", "/sw.js", "/manifest.webmanifest"];
const slugs = ["pdf", "image", "privacy"].flatMap((c) => readdirSync(`src/pages/tools/${c}`).filter((f) => f.endsWith(".astro") && !f.startsWith("_")).map((f) => f.replace(".astro", "")));
const block = readFileSync("wrangler.toml", "utf8").match(/^run_worker_first = \[([\s\S]*?)^\]/m)[1].replace(/^\s*#.*$/gm, "");
const listed = [...block.matchAll(/"([^"]+)"/g)].map((m) => m[1]);

it("lists every page under a brand, and nothing else", () => {
  const needed = slugs.filter((s) => !slugs.some((o) => o !== s && s.startsWith(o)));
  expect([...listed].sort()).toEqual([...FIXED, ...needed.map((s) => `/${s}*`)].sort());
});

it("has no page name shared by two brands", () => {
  expect(slugs.filter((s, i) => slugs.indexOf(s) !== i)).toEqual([]);
});

it("stays well under Cloudflare's limit of 100", () => {
  expect(listed.length).toBeLessThanOrEqual(90);
});
