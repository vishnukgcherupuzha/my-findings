// Public addresses for Linemend, Picmend and Veilmend. Google shows one site name and one logo per hostname, never per
// folder, so each brand gets its own subdomain. Pages are still built under /tools/ (that is the path used in the source);
// the Worker (worker/brands.js) maps linemend.vshnoooooo.uk/merge-pdf to the page built at /tools/pdf/merge-pdf.
import { SITE } from "./site.js";
import { LINEMEND } from "./linemend.js";
import { PICMEND } from "./picmend.js";
import { VEILMEND } from "./veilmend.js";

// The switch for the home pages, for the build and the Worker. Off: the subdomains answer, but nothing points to them. On:
// the old addresses redirect (301), and canonicals, sitemap, breadcrumbs and footer use the new ones. Turn it on only when
// all three subdomains open over HTTPS (Cloudflare: my-findings > Settings > Domains & Routes).
const LIVE = true;
const BRAND_HOMES_LIVE = globalThis.process?.env?.BRAND_HOMES ? globalThis.process.env.BRAND_HOMES === "on" : LIVE;

/** 0 = off, else the redirect status from the old address. Browsers remember a 301, so start with 302.
 * @typedef {0 | 302 | 301} Mode
 * @typedef {{ homes: boolean, tools: Record<string, Mode> }} Switches */

/** The switch for every page under a brand's home page. @type {Record<string, Mode>} */
const TOOLS = { linemend: 301, picmend: 301, veilmend: 301 };

/** TOOLS with the BRAND_TOOLS override: "off", "302" or "301" for all, or "veilmend=302,picmend=off" (the rest keep theirs).
 * @param {string} [env] @param {Record<string, Mode>} [base] @returns {Record<string, Mode>} */
export function toolModes(env, base = TOOLS) {
  if (!env) return { ...base };
  const mode = (/** @type {string} */ v) => {
    if (!["off", "302", "301"].includes(v)) throw new Error(`BRAND_TOOLS: "${env}" is not valid. Use off, 302 or 301, or for example veilmend=302,picmend=off.`);
    return /** @type {Mode} */ (v === "off" ? 0 : Number(v));
  };
  if (!env.includes("=")) return Object.fromEntries(Object.keys(base).map((id) => [id, mode(env)]));
  const out = { ...base };
  for (const part of env.split(",")) {
    const [id, value, ...rest] = part.trim().split("=");
    if (!Object.hasOwn(base, id) || rest.length) throw new Error(`BRAND_TOOLS: "${part}" is not valid. Brands: ${Object.keys(base).join(", ")}.`);
    out[id] = mode(value);
  }
  return out;
}

/** For the build and the Worker only: browser code can't see the overrides. @type {Switches} */
export const SWITCHES = { homes: BRAND_HOMES_LIVE, tools: toolModes(globalThis.process?.env?.BRAND_TOOLS) };

const site = new URL(SITE.url);
export const BRANDS = [LINEMEND, PICMEND, VEILMEND].map((b) => {
  const id = b.name.toLowerCase(), host = `${id}.${site.hostname}`;
  return { id, name: b.name, full: b.full, path: b.base, host, url: `https://${host}/` };
});

export const pathOf = (/** @type {string} */ href) => href.replace(/[?#].*$/, "");

/** The brand whose home page is at this path on the main site, if any. @param {string} path */
export const brandHome = (path) => BRANDS.find((b) => b.path === path);

/** The brand a main-site path belongs to: its home page or anything under it. @param {string} path */
export const brandOf = (path) => BRANDS.find((b) => path === b.path || path.startsWith(`${b.path}/`));

/** A page's path on its brand's subdomain: "/tools/pdf/merge-pdf" -> "/merge-pdf", "/tools/pdf" -> "/". @param {string} path */
export const shortPath = (path) => path.slice(brandOf(path)?.path.length ?? 0) || "/";

/** Redirect status from a page's old address, or 0 while its public address is still the old one. @param {string} path @param {Switches} [sw] @returns {Mode} */
export const modeOf = (path, sw = SWITCHES) => {
  const brand = brandOf(path);
  if (!brand) return 0;
  return path === brand.path ? (sw.homes ? 301 : 0) : sw.tools[brand.id];
};

/** Full public address of a page, given its path on the main site. Keeps ?query and #hash. @param {string} href @param {Switches} [sw] */
export const publicUrl = (href, sw = SWITCHES) => {
  const path = pathOf(href);
  return modeOf(path, sw) ? new URL(shortPath(path) + href.slice(path.length), brandOf(path)?.url).href : `${SITE.url}${href}`;
};

/** Link to a page: its own address once that is live, the path until then. @param {string} href @param {Switches} [sw] */
export const publicHref = (href, sw = SWITCHES) => (modeOf(pathOf(href), sw) ? publicUrl(href, sw) : href);

/** Which editor's draft each subdomain may fetch from the main site's /draft-bridge: only brands whose tools have moved.
 *  @param {Switches} [sw] @returns {Record<string, "pdf-editor" | "picmend-editor">} origin -> app (its database name) */
export const draftApps = (sw = SWITCHES) => Object.fromEntries(BRANDS.flatMap((b) => {
  const app = b.id === "linemend" ? "pdf-editor" : b.id === "picmend" ? "picmend-editor" : undefined;
  return app && sw.tools[b.id] ? [[new URL(b.url).origin, app]] : [];
}));
