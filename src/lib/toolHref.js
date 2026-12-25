// Links that React draws in the browser. The build points the links in the HTML at each page's public address
// (scripts/brand-links.mjs), but can't see these, and browser code can't see the switches in src/brands.js. So
// astro.config.mjs puts in the addresses of the brands that have moved.
// In `astro dev` nothing changes, so links stay on localhost.

/** @type {{ main: string, moved: Record<string, string> }} moved: "/tools/pdf" -> "https://linemend.vshnoooooo.uk" */
// @ts-ignore: replaced by Vite's `define`
const SITES = import.meta.env?.PROD && typeof __TOOL_SITES__ !== "undefined" ? __TOOL_SITES__ : { main: "", moved: {} };

/** A tool page's own address, given its /tools/<category>/<slug> path. @param {string} path */
export function toolHref(path, sites = SITES) {
  const base = Object.keys(sites.moved).find((b) => path === b || path.startsWith(`${b}/`));
  return base ? sites.moved[base] + (path.slice(base.length) || "/") : path;
}

/** A main-site page, linked from a page under `base` ("/tools/pdf"), which may be on its own subdomain. */
export const mainHref = (/** @type {string} */ path, /** @type {string} */ base, sites = SITES) => (sites.moved[base] ? sites.main + path : path);
