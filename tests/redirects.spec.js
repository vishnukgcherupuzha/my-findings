// Every REDIRECTS entry (src/tools.js, written to dist/_redirects) is one 301 hop straight to a page that exists.
// A chain (old URL -> another redirect -> page) wastes crawl budget and loses signals, so the target must answer 200 itself.
// Trailing-slash forms (/tools/pdf-editor/) are not covered: dist/_redirects lists exact paths only, and tests/serve.mjs
// answers 404 for them, so they are not a single hop here (see docs/tasks/2026-12-22-picmend-expansion/handoff/F.md).
import { test, expect } from "./fixtures.js";
import { REDIRECTS } from "../src/tools.js";

for (const r of REDIRECTS) {
  for (const from of [r.from, `${r.from}.html`]) {
    test(`${from} is one 301 to ${r.to}`, async ({ request }) => {
      const res = await request.get(from, { maxRedirects: 0 });
      expect(res.status()).toBe(301);
      expect(res.headers().location).toBe(r.to);
      const final = await request.get(r.to, { maxRedirects: 0 });
      expect(final.status()).toBe(200);
    });
  }
}

test("the old flat PDF editor URL lands on the editor in one hop", async ({ request }) => {
  const res = await request.get("/tools/pdf-editor", { maxRedirects: 0 });
  expect(res.status()).toBe(301);
  expect(res.headers().location).toBe("/tools/pdf/pdf-editor");
  expect((await request.get("/tools/pdf/pdf-editor", { maxRedirects: 0 })).status()).toBe(200);
});

test("no redirect target is itself redirected", () => {
  const froms = new Set(REDIRECTS.map((r) => r.from));
  for (const r of REDIRECTS) expect(froms.has(r.to), `${r.from} -> ${r.to} chains`).toBe(false);
});
