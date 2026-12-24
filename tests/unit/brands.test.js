// Brand home pages on their own subdomains: which address serves, redirects or is left alone.
import { afterEach, describe, expect, it, vi } from "vitest";
import { BRANDS, homeHref, publicUrl } from "../../src/brands.js";
import { brandLink, brandResponse, brandRoute } from "../../worker/brands.js";

const route = (u, live) => brandRoute(new URL(u), live);
const MAIN = "https://vshnoooooo.uk";

describe("brand home addresses", () => {
  it("has one subdomain per brand", () => {
    expect(BRANDS.map((b) => [b.name, b.path, b.url])).toEqual([
      ["Linemend", "/tools/pdf", "https://linemend.vshnoooooo.uk/"],
      ["Picmend", "/tools/image", "https://picmend.vshnoooooo.uk/"],
      ["Veilmend", "/tools/privacy", "https://veilmend.vshnoooooo.uk/"],
    ]);
  });

  it("serves the brand page at the root of its subdomain, switched on or not", () => {
    for (const live of [true, false]) for (const b of BRANDS) expect(route(b.url, live)).toEqual({ serve: b.path });
  });

  it("redirects the old address only once switched on, and keeps the query", () => {
    expect(route(`${MAIN}/tools/pdf?utm_source=x`, true)).toEqual({ redirect: "https://linemend.vshnoooooo.uk/?utm_source=x" });
    expect(route(`${MAIN}/tools/pdf`, false)).toBeNull();
  });

  it("gives the page one address on its subdomain", () => {
    expect(route("https://picmend.vshnoooooo.uk/tools/image", false)).toEqual({ redirect: "https://picmend.vshnoooooo.uk/" });
  });

  it("leaves everything else alone", () => {
    for (const u of [`${MAIN}/`, `${MAIN}/tools/pdf/merge-pdf`, `${MAIN}/tools`, "http://localhost:8787/tools/pdf", "http://localhost:8787/", "https://my-findings.example.workers.dev/tools/pdf", "https://other.vshnoooooo.uk/", "https://linemend.vshnoooooo.uk/api/feedback"]) expect(route(u, true)).toBeNull();
  });

  it("points page links at the main site, and brand links at the brands", () => {
    expect(brandLink("/tools/pdf/merge-pdf", true)).toBe(`${MAIN}/tools/pdf/merge-pdf`);
    expect(brandLink("/", true)).toBe(`${MAIN}/`);
    expect(brandLink("/tools/image", true)).toBe("https://picmend.vshnoooooo.uk/");
    expect(brandLink("/tools/image", false)).toBe(`${MAIN}/tools/image`);
    for (const h of ["#faq", "https://github.com/x", "//cdn.example/x", "mailto:a@b.c", "/api/x"]) expect(brandLink(h, true)).toBeNull();
  });

  it("changes public addresses only for the home pages, and only once switched on", () => {
    expect(publicUrl("/tools/privacy", true)).toBe("https://veilmend.vshnoooooo.uk/");
    expect(publicUrl("/tools/privacy", false)).toBe(`${MAIN}/tools/privacy`);
    expect(publicUrl("/tools/privacy/text-scrubber", true)).toBe(`${MAIN}/tools/privacy/text-scrubber`);
    expect(homeHref("/tools/pdf", false)).toBe("/tools/pdf");
  });
});

describe("brandResponse", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("serves the built page with the security headers and no stale etag", async () => {
    vi.stubGlobal("HTMLRewriter", class { on() { return this; } transform(r) { return r; } });
    let asked;
    const env = { ASSETS: { fetch: async (r) => { asked = new URL(r.url).pathname; return new Response("<p>hi", { headers: { "content-type": "text/html", etag: '"a"' } }); } } };
    const url = new URL("https://linemend.vshnoooooo.uk/");
    const res = await brandResponse(new Request(url), env, url);
    expect(asked).toBe("/tools/pdf");
    expect(res.status).toBe(200);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("etag")).toBeNull();
  });
});
