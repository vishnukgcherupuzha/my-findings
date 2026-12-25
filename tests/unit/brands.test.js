// Linemend, Picmend and Veilmend on their own subdomains: which address serves, redirects or is left alone.
import { afterEach, describe, expect, it, vi } from "vitest";
import { BRANDS, modeOf, publicHref, publicUrl, shortPath, SWITCHES, toolModes } from "../../src/brands.js";
import { brandRouter } from "../../worker/brands.js";
import { rewriteHtml } from "../../scripts/brand-links.mjs";
import { mainHref, toolHref } from "../../src/lib/toolHref.js";
import { retiredSw, shortManifest } from "../../scripts/linemend-sw.mjs";

const MAIN = "https://vshnoooooo.uk", LM = "https://linemend.vshnoooooo.uk", PM = "https://picmend.vshnoooooo.uk", VM = "https://veilmend.vshnoooooo.uk";
const all = (mode) => ({ linemend: mode, picmend: mode, veilmend: mode });
const OFF = { homes: true, tools: all(0) }, ON = { homes: true, tools: all(302) };
const PAGES = {
  linemend: ["", "merge-pdf", "organise-pdf", "tutorials", "tutorials/why-linemend"],
  picmend: ["", "heic-to-jpg", "image-editor"],
  veilmend: ["", "text-scrubber", "tutorials/stop-pasting"],
};
const REDIRECTS = { "/heic-to-jpg": "/tools/image/heic-to-jpg", "/tools/pdf/organize-pdf": "/tools/pdf/organise-pdf", "/photo-editor": "/tools/image/image-editor", "/tools/image/photo-editor": "/tools/image/image-editor" };
const build = (switches, extra) => ({ switches, pages: PAGES, redirects: REDIRECTS, policies: { "/tools/privacy/text-scrubber": "default-src 'none'" }, swPolicy: "sw-policy", ...extra });
const router = (sw) => brandRouter(build(sw));
const route = (u, sw) => router(sw).route(new URL(u));

describe("switches", () => {
  it("are committed as they should be live: change this with TOOLS in src/brands.js", () => {
    if (!process.env.BRAND_TOOLS) expect(SWITCHES.tools).toEqual({ linemend: 301, picmend: 301, veilmend: 301 });
  });

  it("read the BRAND_TOOLS override, and stop the build when it is wrong", () => {
    const base = { linemend: 0, picmend: 302, veilmend: 301 };
    expect(toolModes(undefined, base)).toEqual(base);
    expect(toolModes("off", base)).toEqual(all(0));
    expect(toolModes("302", base)).toEqual(all(302));
    expect(toolModes("301", base)).toEqual(all(301));
    expect(toolModes("veilmend=302, picmend=off", base)).toEqual({ linemend: 0, picmend: 0, veilmend: 302 });
    for (const bad of ["on", "303", "veilmend", "veilmend=", "veilmend=yes", "docmend=302", "veilmend=302,", "toString=302", "veilmend=302=1"]) expect(() => toolModes(bad, base), bad).toThrow(/BRAND_TOOLS/);
  });
});

describe("addresses", () => {
  it("has one subdomain per brand", () => {
    expect(BRANDS.map((b) => [b.id, b.name, b.path, b.url])).toEqual([
      ["linemend", "Linemend", "/tools/pdf", `${LM}/`],
      ["picmend", "Picmend", "/tools/image", `${PM}/`],
      ["veilmend", "Veilmend", "/tools/privacy", `${VM}/`],
    ]);
  });

  it("shortens a page's path", () => {
    for (const [from, to] of [["/tools/pdf", "/"], ["/tools/pdf/merge-pdf", "/merge-pdf"], ["/tools/image/tutorials/x", "/tutorials/x"], ["/tools/pdf-editor", "/tools/pdf-editor"], ["/about", "/about"]]) expect(shortPath(from)).toBe(to);
  });

  it("gives the redirect status for home pages and tools separately", () => {
    expect(modeOf("/tools/pdf", OFF)).toBe(301);
    expect(modeOf("/tools/pdf", { ...ON, homes: false })).toBe(0);
    expect(modeOf("/tools/pdf/merge-pdf", OFF)).toBe(0);
    expect(modeOf("/tools/pdf/merge-pdf", ON)).toBe(302);
    for (const p of ["/", "/tools", "/tools/pdf-editor", "/tools/everyday/qr-code-generator"]) expect(modeOf(p, ON)).toBe(0);
  });

  it("changes public addresses only once switched on, and keeps the query and hash", () => {
    expect(publicUrl("/tools/privacy", OFF)).toBe(`${VM}/`);
    expect(publicUrl("/tools/privacy", { ...OFF, homes: false })).toBe(`${MAIN}/tools/privacy`);
    expect(publicUrl("/tools/privacy/text-scrubber?a=1#b", OFF)).toBe(`${MAIN}/tools/privacy/text-scrubber?a=1#b`);
    expect(publicUrl("/tools/privacy/text-scrubber?a=1#b", ON)).toBe(`${VM}/text-scrubber?a=1#b`);
    expect(publicUrl("", ON)).toBe(MAIN);
    expect(publicHref("/tools/pdf/merge-pdf", OFF)).toBe("/tools/pdf/merge-pdf");
    expect(publicHref("/tools/pdf/merge-pdf#faq", ON)).toBe(`${LM}/merge-pdf#faq`);
    expect(publicHref("/articles?x=/tools/pdf/merge-pdf", ON)).toBe("/articles?x=/tools/pdf/merge-pdf");
  });
});

describe("routing", () => {
  const r = (redirect, status) => ({ redirect, status });
  // [address, switched off, switched on (302)]
  const cases = [
    [`${MAIN}/tools/pdf?utm_source=x`, r(`${LM}/?utm_source=x`, 301), r(`${LM}/?utm_source=x`, 301)],
    [`${MAIN}/tools/pdf/`, r(`${LM}/`, 301), r(`${LM}/`, 301)],
    [`${MAIN}/tools/pdf/merge-pdf?a=1`, null, r(`${LM}/merge-pdf?a=1`, 302)],
    [`${MAIN}/tools/pdf/merge-pdf/`, null, r(`${LM}/merge-pdf`, 302)],
    [`${MAIN}/tools/pdf/merge-pdf.html`, null, r(`${LM}/merge-pdf`, 302)],
    [`${MAIN}/tools/pdf/tutorials/why-linemend`, null, r(`${LM}/tutorials/why-linemend`, 302)],
    [`${MAIN}/tools/pdf/organize-pdf?a=1`, r(`${MAIN}/tools/pdf/organise-pdf?a=1`, 301), r(`${LM}/organise-pdf?a=1`, 302)],
    ...["", "/", ".html"].map((v) => [`${MAIN}/heic-to-jpg${v}`, r(`${MAIN}/tools/image/heic-to-jpg`, 301), r(`${PM}/heic-to-jpg`, 302)]),
    [`${MAIN}/tools/pdf/sw.js`, null, { file: "/_brand/linemend/retired-sw.js" }],
    [`${LM}/tools/pdf/sw.js`, null, { file: "/_brand/linemend/retired-sw.js" }],
    [`${MAIN}/tools/pdf/manifest.webmanifest`, null, null],
    ...["/", "/tools", "/tools/pdf/nope", "/merge-pdf", "/sw.js", "/manifest.webmanifest", "/tutorials"].map((p) => [MAIN + p, null, null]),
    [`${LM}/`, { serve: "/tools/pdf" }, { serve: "/tools/pdf" }],
    [`${LM}/tools/pdf`, r(`${LM}/`, 301), r(`${LM}/`, 301)],
    [`${LM}/merge-pdf?a=1`, { serve: "/tools/pdf/merge-pdf" }, { serve: "/tools/pdf/merge-pdf" }],
    [`${LM}/tutorials`, { serve: "/tools/pdf/tutorials" }, { serve: "/tools/pdf/tutorials" }],
    [`${PM}/heic-to-jpg`, { serve: "/tools/image/heic-to-jpg" }, { serve: "/tools/image/heic-to-jpg" }],
    [`${LM}/merge-pdf/`, r(`${LM}/merge-pdf`, 302), r(`${LM}/merge-pdf`, 302)],
    [`${LM}/tools/pdf/merge-pdf?from=images`, r(`${LM}/merge-pdf?from=images`, 302), r(`${LM}/merge-pdf?from=images`, 302)],
    [`${LM}/tools/pdf/organize-pdf/`, r(`${LM}/organise-pdf`, 302), r(`${LM}/organise-pdf`, 302)],
    [`${LM}/sw.js`, { file: "/_brand/linemend/sw.js" }, { file: "/_brand/linemend/sw.js" }],
    [`${VM}/manifest.webmanifest`, { file: "/_brand/veilmend/manifest.webmanifest" }, { file: "/_brand/veilmend/manifest.webmanifest" }],
    [`${LM}/tools/image`, r(`${PM}/`, 301), r(`${PM}/`, 301)],
    [`${LM}/tools/image/image-editor?a=1`, r(`${MAIN}/tools/image/image-editor?a=1`, 302), r(`${PM}/image-editor?a=1`, 302)],
    [`${VM}/heic-to-jpg`, r(`${MAIN}/tools/image/heic-to-jpg`, 302), r(`${PM}/heic-to-jpg`, 302)],
    [`${LM}/tools?a=1`, r(`${MAIN}/tools?a=1`, 302), r(`${MAIN}/tools?a=1`, 302)],
    ...["/nope", "/image-editor", "/tools/pdf/nope", "/tools/image/nope", "/tutorials/stop-pasting"].map((p) => [LM + p, null, null]),
    ["http://localhost:8787/tools/pdf/organize-pdf", r("/tools/pdf/organise-pdf", 301), r("/tools/pdf/organise-pdf", 301)],
    ...["http://localhost:8787/tools/pdf", "http://localhost:8787/merge-pdf", "https://my-findings.example.workers.dev/tools/pdf/merge-pdf", "https://other.vshnoooooo.uk/sw.js"].map((u) => [u, null, null]),
  ];
  it.each(cases)("%s", (url, off, on) => {
    expect(route(url, OFF), "off").toEqual(off);
    expect(route(url, ON), "on").toEqual(on);
  });

  it("uses each brand's own status", () => {
    const sw = { homes: true, tools: { linemend: 301, picmend: 302, veilmend: 0 } };
    expect(route(`${MAIN}/tools/pdf/merge-pdf`, sw).status).toBe(301);
    expect(route(`${LM}/tools/pdf/merge-pdf`, sw).status).toBe(301);
    expect(route(`${VM}/tools/image/image-editor`, sw)).toEqual(r(`${PM}/image-editor`, 302));
    expect(route(`${LM}/tools/privacy/text-scrubber`, sw)).toEqual(r(`${MAIN}/tools/privacy/text-scrubber`, 302));
  });

  it("serves every page in one hop, whatever the host, form and switches, and never loops", () => {
    const modes = [0, 302, 301], states = [true, false].flatMap((homes) => modes.flatMap((linemend) => modes.flatMap((picmend) => modes.map((veilmend) => ({ homes, tools: { linemend, picmend, veilmend } })))));
    const pages = BRANDS.flatMap((b) => PAGES[b.id].map((p) => ({ b, built: p ? `${b.path}/${p}` : b.path })));
    let checked = 0;
    for (const sw of states) {
      const { route: go } = router(sw);
      const servedBy = (url) => { const to = go(url); return to === null ? url.pathname : to.serve; };
      for (const host of [MAIN, LM, PM, VM, "http://localhost:8787"]) {
        const own = BRANDS.find((b) => b.url === `${host}/`);
        const addresses = [
          ...pages.flatMap(({ b, built }) => [[built, built], ...(b === own && built !== b.path ? [[shortPath(built), built]] : [])]),
          ...Object.entries(REDIRECTS).filter(([from]) => from.startsWith("/tools/") || from === "/heic-to-jpg"),
        ];
        for (const [path, built] of addresses) for (const form of ["", "/", ".html"]) {
          const url = new URL(`${host}${path}${form}?q=1`), to = go(url), label = `${url} ${JSON.stringify(sw)}`;
          checked++;
          if (!to?.redirect) {
            // Served here, or a slash or .html form that the asset server sends to the clean path on the same host.
            if (to) expect(to.serve, label).toBe(built);
            else expect(servedBy(new URL(`${host}${path}`)), label).toBe(built);
            continue;
          }
          const target = new URL(to.redirect, url);
          expect([301, 302], label).toContain(to.status);
          expect(target.search, label).toBe("?q=1");
          expect(servedBy(target), `${label} -> ${target}`).toBe(built);
        }
      }
    }
    expect(checked).toBeGreaterThan(5000);
  });

  it("never redirects an old service worker address", () => {
    for (const sw of [OFF, ON, { homes: true, tools: all(301) }]) for (const host of [MAIN, LM, PM, VM, "http://localhost:8787"]) for (const b of BRANDS) expect(route(`${host}${b.path}/sw.js`, sw)?.redirect).toBeUndefined();
  });
});

describe("links", () => {
  it("point at each page's public address from a brand's subdomain", () => {
    for (const [href, off, on] of [
      ["/tools/pdf/merge-pdf", `${MAIN}/tools/pdf/merge-pdf`, `${LM}/merge-pdf`],
      ["/tools/image", `${PM}/`, `${PM}/`],
      ["/", `${MAIN}/`, `${MAIN}/`],
      ["/privacy#sent", `${MAIN}/privacy#sent`, `${MAIN}/privacy#sent`],
    ]) { expect(router(OFF).link(href)).toBe(off); expect(router(ON).link(href)).toBe(on); }
    for (const h of ["#faq", "https://github.com/x", "//cdn.example/x", "mailto:a@b.c", "/api/x"]) expect(router(ON).link(h)).toBeNull();
  });

  it("are rewritten in built pages, but not in scripts or other tags", () => {
    const html = `<a href="/tools/pdf/merge-pdf?x=1&amp;y=2#z">a</a><a title="a > b" class="c" href="/tools/image/image-editor">b</a><a href="/tools/privacy">h</a><a href="/about">c</a><a href="//x.y/tools/pdf/q">d</a>
<link href="/tools/pdf/manifest.webmanifest"><abbr href="/tools/pdf/q"></abbr><script>const s = '<a href="/tools/pdf/merge-pdf">';</script>`;
    expect(rewriteHtml(html, ON)).toBe(html.replace('<a href="/tools/pdf/merge-pdf?', `<a href="${LM}/merge-pdf?`).replace("/tools/image/image-editor", `${PM}/image-editor`).replace("/tools/privacy", `${VM}/`));
    expect(rewriteHtml(html, OFF)).toBe(html);
  });
});

describe("headers", () => {
  const h = (...a) => router(OFF).headers(...a);
  it("puts the build's policy on Veilmend tool pages, and refuses one without", () => {
    expect(h("/tools/privacy/text-scrubber", 200, "text/html; charset=utf-8")).toMatchObject({ set: { "content-security-policy": "default-src 'none'" }, refuse: false });
    expect(h("/tools/privacy/text-scrubber", 304, null).set["content-security-policy"]).toBe("default-src 'none'");
    for (const p of ["/tools/privacy/new-tool", "/tools/privacy/new%2Dtool", "/tools/privacy//new-tool", "/tools/privacy/new-tool/", "/tools/privacy/constructor", "/tools/privacy/%zz"]) expect(h(p, 200, "text/html").refuse, p).toBe(true);
    for (const [p, s, t] of [["/tools/privacy/new-tool", 404, "text/html"], ["/tools/privacy", 200, "text/html"], ["/tools/privacy/tutorials/stop-pasting", 200, "text/html"], ["/tools/pdf/merge-pdf", 200, "text/html"], ["/tools/privacy/manifest.webmanifest", 200, "application/manifest+json"]]) {
      const out = h(p, s, t);
      expect(out.refuse, p).toBe(false);
      expect(out.set["content-security-policy"], p).toBeUndefined();
    }
  });

  it("keeps service workers fresh and types the manifests", () => {
    for (const p of ["/tools/privacy/sw.js", "/_brand/veilmend/sw.js", "/_brand/veilmend/retired-sw.js"]) expect(h(p, 200, "text/javascript").set).toMatchObject({ "cache-control": "no-cache", "content-security-policy": "sw-policy" });
    for (const p of ["/tools/pdf/sw.js", "/_brand/picmend/retired-sw.js"]) { const { set } = h(p, 200, "text/javascript"); expect(set["cache-control"]).toBe("no-cache"); expect(set["content-security-policy"]).toBeUndefined(); }
    expect(h("/_brand/linemend/manifest.webmanifest", 200, null).set).toMatchObject({ "content-type": "application/manifest+json", "cache-control": "public, max-age=3600" });
  });
});

describe("respond", () => {
  afterEach(() => vi.unstubAllGlobals());
  /** Asks for an address, with an asset server that answers every path with `body` and `headers`. */
  const ask = async (address, data = build(OFF), { headers = { "content-type": "text/html", etag: '"a"' }, status = 200 } = {}) => {
    vi.stubGlobal("HTMLRewriter", class { on() { return this; } transform(r) { return r; } });
    let asked;
    const env = { ASSETS: { fetch: async (r) => { asked = r; return new Response("<p>hi", { status, headers }); } } };
    const res = await brandRouter(data).respond(new Request(address, { headers: { "if-none-match": '"a"' } }), env, new URL(address));
    return { res, asked, path: asked && new URL(asked.url).pathname };
  };

  it("serves the built page with the security headers and no stale etag", async () => {
    const { res, asked, path } = await ask(`${LM}/`);
    expect(path).toBe("/tools/pdf");
    expect(asked.headers.get("if-none-match")).toBeNull();
    expect(res.status).toBe(200);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("etag")).toBeNull();
  });

  it("sends exactly one policy, the build's, at the old and the short address", async () => {
    for (const [sw, url] of [[OFF, `${MAIN}/tools/privacy/text-scrubber`], [OFF, `${VM}/text-scrubber`], [ON, `${VM}/text-scrubber`], [ON, "http://localhost:8787/tools/privacy/text-scrubber"]]) {
      const { res } = await ask(url, build(sw), { headers: { "content-type": "text/html", "content-security-policy": "from _headers" } });
      expect(res.headers.get("content-security-policy"), url).toBe("default-src 'none'");
    }
  });

  it("doesn't send a Veilmend page that has no policy", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (const url of [`${MAIN}/tools/privacy/text-scrubber`, `${VM}/text-scrubber`, "http://localhost:8787/tools/privacy/text-scrubber"]) {
      const { res } = await ask(url, build(OFF, { policies: {} }));
      expect(res.status, url).toBe(500);
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(await res.text()).not.toContain("<p>hi");
    }
    vi.restoreAllMocks();
  });

  it("asks for the unknown path itself, so the answer is a real 404", async () => {
    for (const url of [`${VM}/merge-pdf`, `${MAIN}/tools/privacy/nope`]) {
      const { res, path } = await ask(url, build(ON), { status: 404 });
      expect(path).toBe(new URL(url).pathname);
      expect(res.status).toBe(404);
    }
  });

  it("redirects with the security headers and without asking for a page", async () => {
    const { res, asked } = await ask(`${MAIN}/tools/pdf/merge-pdf?a=1`, build(ON));
    expect([res.status, res.headers.get("location"), res.headers.get("x-content-type-options"), res.headers.get("cache-control"), asked]).toEqual([302, `${LM}/merge-pdf?a=1`, "nosniff", "public, max-age=3600", undefined]);
  });
});

describe("links drawn in the browser", () => {
  it("go to the new address only for brands that have moved", () => {
    const sites = { main: MAIN, moved: { "/tools/pdf": LM } };
    expect(["/tools/pdf", "/tools/pdf/merge-pdf?a=1", "/tools/pdf-editor", "/tools/image/image-editor"].map((p) => toolHref(p, sites))).toEqual([`${LM}/`, `${LM}/merge-pdf?a=1`, "/tools/pdf-editor", "/tools/image/image-editor"]);
    expect([mainHref("/tools", "/tools/pdf", sites), mainHref("/tools", "/tools/image", sites)]).toEqual([`${MAIN}/tools`, "/tools"]);
  });
});

describe("installed app", () => {
  it("gets a manifest with the short addresses", () => {
    const m = { id: "/tools/pdf/pdf-editor", name: "Linemend", start_url: "/tools/pdf/pdf-editor", scope: "/tools/pdf/", icons: [{ src: "/linemend/icon-192.png" }], shortcuts: [{ name: "Merge", url: "/tools/pdf/merge-pdf" }] };
    expect(shortManifest(m)).toEqual({ ...m, id: "/pdf-editor", start_url: "/pdf-editor", scope: "/", shortcuts: [{ name: "Merge", url: "/merge-pdf" }] });
    expect(shortManifest({ ...m, file_handlers: [{ action: "/tools/pdf/pdf-editor", accept: {} }] }).file_handlers).toEqual([{ action: "/pdf-editor", accept: {} }]);
  });

  it("drops Picmend's old AI models only once the move is permanent", () => {
    const has = (name, mode) => retiredSw({ name, cachePrefix: `${name.toLowerCase()}-`, mode }).includes("transformers-cache");
    expect([has("Picmend", 301), has("Picmend", 302), has("Linemend", 301)]).toEqual([true, false, false]);
  });
});
