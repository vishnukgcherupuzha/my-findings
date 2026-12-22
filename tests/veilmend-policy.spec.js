// Every page under /tools/privacy/ loads under the strict policy: no violations, no other site contacted, no analytics tag.
import { test, expect } from "./fixtures.js";
import { watchConsole, watchRequests } from "./helpers.js";
import { readdirSync } from "node:fs";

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
