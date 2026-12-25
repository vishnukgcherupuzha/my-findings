// Linemend, Picmend and Veilmend on their own subdomains (linemend.vshnoooooo.uk/merge-pdf and so on): which address serves
// which built page, redirects or is left alone. See src/brands.js for why and the switches.
import { BRANDS, brandOf, modeOf, publicUrl, shortPath } from "../src/brands.js";
import { SITE } from "../src/site.js";

const MAIN_HOST = new URL(SITE.url).hostname;
// The "/*" rules in public/_headers, which Cloudflare doesn't promise to add to responses that come from the Worker.
const HEADERS = { "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin" };
// Browsers may remember a 301 for good. An hour at most, so a brand can still be switched off again; search engines ignore this.
export const REDIRECT_CACHE = { "cache-control": "public, max-age=3600" };
const CONDITIONAL = ["if-none-match", "if-modified-since"];

/** @param {{ switches: import("../src/brands.js").Switches, pages: Record<string, string[]>, redirects: Record<string, string>, policies: Record<string, string>, swPolicy: string }} data
 *  the build's own dist/_brand/build.mjs, see scripts/brand-build.mjs */
export function brandRouter(data) {
  const sw = data.switches;
  /** The brand that has this main-site path as a page, if any. */
  const pageBrand = (path) => { const b = brandOf(path); return b && data.pages[b.id].includes(shortPath(path).slice(1)) ? b : undefined; };

  /** What to do with a request: { redirect, status }, { serve: path of the built page }, { file: path in dist }, or null for the
   *  plain asset at that path (which is the 404 page if there is none). */
  function route(url) {
    const { pathname, search, hostname } = url;
    // Trailing slash and .html forms are the same page.
    const clean = pathname.replace(/(?<=.)(?:\/|\.html)$/, "");
    const old = data.redirects[clean] ?? clean;
    const own = BRANDS.find((b) => b.host === hostname);
    if (!own && hostname !== MAIN_HOST) return old === clean ? null : { redirect: old + search, status: 301 };

    // Browsers reject a service worker script that redirects, so the old address answers itself whatever the switch says.
    const swBrand = BRANDS.find((b) => pathname === `${b.path}/sw.js`);
    if (swBrand) return sw.tools[swBrand.id] ? { file: `/_brand/${swBrand.id}/retired-sw.js` } : null;

    const brand = pageBrand(old), mode = brand ? modeOf(old, sw) : 0;
    if (!own) {
      if (!brand || (!mode && old === clean)) return null; // the asset server sends the slash and .html forms to the clean path
      return { redirect: publicUrl(old, sw) + search, status: mode || 301 };
    }

    if (pathname === "/") return { serve: own.path };
    if (pathname === "/sw.js" || pathname === "/manifest.webmanifest") return { file: `/_brand/${own.id}${pathname}` };
    if (clean === "/tools") return { redirect: `${SITE.url}/tools${search}`, status: 302 };
    const page = own.path + clean;
    if (pageBrand(page)) return clean === pathname ? { serve: page } : { redirect: `https://${own.host}${clean}${search}`, status: modeOf(page, sw) || 302 };
    if (!brand) return null;
    // A page's old path on its own subdomain stays there: one address per page, and the same storage for a document in progress.
    if (brand === own) return { redirect: `https://${own.host}${shortPath(old)}${search}`, status: old === own.path ? 301 : mode || 302 };
    return { redirect: publicUrl(old, sw) + search, status: mode || 302 };
  }

  /** Full address for a page link on a brand's subdomain: its brand's, or the main site. Returns null to leave a link alone. */
  function link(href) {
    if (!/^\/(?!\/)/.test(href) || href.startsWith("/api/")) return null;
    return new URL(publicUrl(href, sw)).href;
  }

  /** Headers for a built file. `refuse`: a Veilmend tool page without its security policy, which must not be sent.
   *  @param {string} path of the file in dist, without .html */
  function headers(path, status, type) {
    const set = { ...HEADERS };
    if (status >= 400) return { set, refuse: false };
    if (/\/(retired-)?sw\.js$/.test(path)) {
      set["cache-control"] = "no-cache";
      if (/^\/(tools\/privacy|_brand\/veilmend)\//.test(path)) set["content-security-policy"] = data.swPolicy;
    } else if (path.endsWith("/manifest.webmanifest")) {
      set["content-type"] = "application/manifest+json";
      set["cache-control"] = "public, max-age=3600";
    }
    let page = path;
    try { page = decodeURIComponent(path); } catch { /* malformed %-escape: no page has one */ }
    page = page.replace(/\/{2,}/g, "/");
    if (!/^\/tools\/privacy\/[^/]+\/?$/.test(page)) return { set, refuse: false };
    const policy = Object.hasOwn(data.policies, page) && data.policies[page];
    if (policy) set["content-security-policy"] = policy;
    return { set, refuse: !policy && status >= 200 && status < 300 && /^text\/html/i.test(type ?? "") };
  }

  /** The response for any request that isn't for /api/ or /ai/. */
  async function respond(request, env, url) {
    const to = route(url);
    if (to?.redirect) return new Response(null, { status: to.status, headers: { location: to.redirect, ...HEADERS, ...REDIRECT_CACHE } });
    const path = to?.serve ?? to?.file ?? url.pathname, onBrand = BRANDS.some((b) => b.host === url.hostname);
    const req = new Request(new URL(path + url.search, url), request);
    // Pages are changed below, so "not modified" would describe the wrong version.
    if (to?.serve) for (const h of CONDITIONAL) req.headers.delete(h);
    const asset = await env.ASSETS.fetch(req);
    const type = asset.headers.get("content-type"), { set, refuse } = headers(path, asset.status, type);
    if (refuse) {
      console.error(`No security policy for ${path}, so the page was not sent`);
      return new Response("This page can't be shown safely right now. Please try again later.", { status: 500, headers: { ...HEADERS, "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
    }
    const res = new Response(asset.body, asset);
    for (const [k, v] of Object.entries(set)) res.headers.set(k, v);
    if (!onBrand || !type?.startsWith("text/html")) return res;
    res.headers.delete("etag"); // it describes the page before its links are changed
    return new HTMLRewriter().on("a[href]", {
      element(el) {
        const href = link(el.getAttribute("href"));
        if (href) el.setAttribute("href", href);
      },
    }).on('link[rel="manifest"]', { element(el) { el.setAttribute("href", "/manifest.webmanifest"); } }).transform(res);
  }

  return { route, link, headers, respond };
}
