// Home page addresses for Linemend, Picmend and Veilmend. Google shows one site name and one logo per hostname, never per
// folder, so each brand's home page gets its own subdomain. The tools themselves stay under /tools/ on the main site.
import { SITE } from "./site.js";
import { LINEMEND } from "./linemend.js";
import { PICMEND } from "./picmend.js";
import { VEILMEND } from "./veilmend.js";

// The one switch, for the build and the Worker. Off: the subdomains answer, but nothing points to them. On: the old
// addresses redirect (301), and canonicals, sitemap, breadcrumbs and footer use the new ones. Turn it on only when all
// three subdomains open over HTTPS (Cloudflare: my-findings > Settings > Domains & Routes).
const LIVE = false;
export const BRAND_HOMES_LIVE = globalThis.process?.env?.BRAND_HOMES ? globalThis.process.env.BRAND_HOMES === "on" : LIVE;

const site = new URL(SITE.url);
export const BRANDS = [LINEMEND, PICMEND, VEILMEND].map((b) => {
  const host = `${b.name.toLowerCase()}.${site.hostname}`;
  return { name: b.name, full: b.full, path: b.base, host, url: `https://${host}/` };
});

/** The brand whose home page is at this path on the main site, if any. @param {string} path */
export const brandHome = (path) => BRANDS.find((b) => b.path === path);

/** Full public address of a page, given its path on the main site. @param {string} path @param {boolean} [live] */
export const publicUrl = (path, live = BRAND_HOMES_LIVE) => (live && brandHome(path)?.url) || `${SITE.url}${path}`;

/** Link to a brand's home page: its own address once live, the path until then. @param {string} path @param {boolean} [live] */
export const homeHref = (path, live = BRAND_HOMES_LIVE) => (live && brandHome(path)?.url) || path;
