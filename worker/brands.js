// Brand home pages on their own subdomains (linemend.vshnoooooo.uk and so on). See src/brands.js for why and the switch.
import { BRANDS, BRAND_HOMES_LIVE, brandHome, homeHref } from "../src/brands.js";
import { SITE } from "../src/site.js";

const MAIN_HOST = new URL(SITE.url).hostname;
// The "/*" rules in public/_headers, which Cloudflare doesn't promise to add to responses that come from the Worker.
const HEADERS = { "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin" };

/** What to do with a request: { redirect }, { serve: path of the built page }, or null to carry on as normal. */
export function brandRoute(url, live = BRAND_HOMES_LIVE) {
  if (url.hostname === MAIN_HOST) {
    const brand = live && brandHome(url.pathname);
    return brand ? { redirect: brand.url + url.search } : null;
  }
  const brand = BRANDS.find((b) => b.host === url.hostname);
  if (!brand) return null;
  if (url.pathname === "/") return { serve: brand.path };
  // The page's old path on its own subdomain: one address per page.
  return url.pathname === brand.path ? { redirect: brand.url + url.search } : null;
}

/** Page links go to the main site, where the tools (and people's saved drafts) are. Returns null to leave a link alone. */
export function brandLink(href, live = BRAND_HOMES_LIVE) {
  if (!/^\/(?!\/)/.test(href) || href.startsWith("/api/")) return null;
  return new URL(homeHref(href, live), SITE.url).href;
}

const withHeaders = (res) => {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(HEADERS)) out.headers.set(k, v);
  return out;
};

/** Response for a brand address, or null. */
export async function brandResponse(request, env, url) {
  const route = brandRoute(url);
  if (!route) return null;
  if (route.redirect) return new Response(null, { status: 301, headers: { location: route.redirect, ...HEADERS } });
  const res = withHeaders(await env.ASSETS.fetch(new Request(new URL(route.serve + url.search, url), request)));
  if (!res.headers.get("content-type")?.startsWith("text/html")) return res;
  res.headers.delete("etag"); // it describes the page before its links are changed
  return new HTMLRewriter().on("a[href]", {
    element(el) {
      const href = brandLink(el.getAttribute("href"));
      if (href) el.setAttribute("href", href);
    },
  }).transform(res);
}

/** The built file for a path that only runs through the Worker because of the brand addresses. */
export const asset = async (request, env) => withHeaders(await env.ASSETS.fetch(request));
