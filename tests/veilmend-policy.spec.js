// Every page under /tools/privacy/ loads under the strict policy: no violations, no other site contacted, no analytics tag.
import { test, expect } from "./fixtures.js";
import { watchConsole, watchRequests } from "./helpers.js";
import { readdirSync, readFileSync } from "node:fs";

for (const f of readdirSync("src/pages/tools/privacy").filter((x) => x.endsWith(".astro") && !x.startsWith("_"))) {
  const url = `/tools/privacy/${f.replace(".astro", "")}`;
  test(`strict policy: ${url}`, async ({ page }) => {
    const lines = watchConsole(page), reqs = watchRequests(page);
    const res = await page.goto(url, { waitUntil: "networkidle" });
    expect(res.headers()["content-security-policy"]).toContain("default-src 'none'");
    expect(await page.content()).not.toContain("googletagmanager");
    expect(lines.filter((l) => /Content.Security.Policy|Refused to/i.test(l))).toEqual([]);
    const origin = new URL(page.url()).origin;
    expect(reqs.map((r) => r.url).filter((u) => !/^(data|blob):/.test(u) && new URL(u).origin !== origin)).toEqual([]);
  });
}

test("every worker script these pages can load is served with the strict worker policy", async ({ request }) => {
  const { workersFor, WORKER_POLICY } = await import("../scripts/veilmend-csp.mjs");
  const htmls = readdirSync("dist/tools/privacy").filter((f) => f.endsWith(".html")).map((f) => readFileSync(`dist/tools/privacy/${f}`, "utf8"));
  const workers = workersFor(htmls, "dist/_astro");
  expect(workers.some((w) => w.startsWith("secretChecker.worker"))).toBe(true);
  expect(workers.some((w) => w.startsWith("pdf.worker"))).toBe(true);
  for (const w of workers) expect((await request.get(`/_astro/${w}`)).headers()["content-security-policy"], w).toBe(WORKER_POLICY);
});

test("a .html address goes to the clean one, which has the policy", async ({ request }) => {
  const r = await request.get("/tools/privacy/password-generator.html");
  expect(r.url()).toMatch(/\/tools\/privacy\/password-generator$/);
  expect(r.headers()["content-security-policy"]).toContain("default-src 'none'");
});

test("every worker file has a new address, so no copy saved before the policy is reused", () => {
  const rules = (readFileSync("dist/_headers", "utf8").match(/^\/_astro\/.*worker.*$/gim) ?? [])
    .filter((f) => readFileSync(`dist${f}`).length > 1000); // not the small module that only holds a worker's address
  expect(rules.length).toBeGreaterThanOrEqual(3); // secret checker, PDF.js, text reader; more once later tools are out
  for (const r of rules) expect(r).toContain(".v2");
});
