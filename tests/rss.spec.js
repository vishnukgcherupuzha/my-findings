// RSS feed: valid basics, every item links to a page that exists, links match the canonical URL.
import { test, expect } from "@playwright/test";

test("rss feed items all open real pages", async ({ request }) => {
  const res = await request.get("/rss.xml");
  expect(res.ok()).toBe(true);
  const xml = await res.text();
  expect(xml).toContain('rel="self"');
  expect(xml).toContain("<language>en-gb</language>");
  expect(xml).toMatch(/<lastBuildDate>[^<]+<\/lastBuildDate>/);
  const links = [...xml.matchAll(/<item>[\s\S]*?<link>([^<]+)<\/link>/g)].map((m) => new URL(m[1]).pathname);
  expect(links.length).toBeGreaterThan(5);
  for (const path of links) {
    expect(path, "no trailing slash").not.toMatch(/.\/$/);
    const page = await request.get(path);
    expect(page.status(), path).toBe(200);
    const canonical = (await page.text()).match(/rel="canonical" href="([^"]+)"/)?.[1];
    expect(new URL(canonical).pathname, path).toBe(path);
  }
});
