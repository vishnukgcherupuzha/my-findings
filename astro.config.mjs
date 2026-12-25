import mdx from "@astrojs/mdx";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";
import { writeFileSync, readdirSync, statSync, rmSync } from "node:fs";
import { SITE } from "./src/site.js";
import { BRANDS, modeOf, publicUrl, SWITCHES } from "./src/brands.js";
import { REDIRECTS } from "./src/tools.js";
import { writeLinemendSw, writePicmendSw, writeVeilmendSw } from "./scripts/linemend-sw.mjs";
import { writeVeilmendCsp } from "./scripts/veilmend-csp.mjs";
import { linkHref, rewriteLinks } from "./scripts/brand-links.mjs";
import { writeBrandBuild, writeDraftBridgePolicy } from "./scripts/brand-build.mjs";
import { serveAiAsset } from "./scripts/serve-ai-assets.mjs";
import { sitemapDates } from "./scripts/sitemap-dates.mjs";

// Permanent (301) redirects from old tool URLs, written to dist/_redirects from src/tools.js so they never drift.
// Cloudflare Workers static assets apply this file before serving files. Internal links always use the new URLs.
const toolRedirects = {
  name: "tool-redirects",
  hooks: {
    "astro:build:done": ({ dir }) => {
      // Each old URL also gets its trailing-slash form (/heic-to-jpg/): Cloudflare matches _redirects paths exactly, so
      // without it the slash version 404s instead of going straight to the page in one hop.
      // Once a brand's tools are on their subdomain, its short links go straight there.
      const lines = REDIRECTS.flatMap((r) => [r.from, `${r.from}/`, `${r.from}.html`].map((from) => `${from} ${linkHref(r.to)} ${modeOf(r.to) || 301}`));
      writeFileSync(new URL("_redirects", dir), lines.join("\n") + "\n");
      // Picmend: the ONNX Runtime wasm is loaded from /ai/ort/ (R2, see src/lib/ai/assets.js); drop the unused bundled copy, it's over the 25 MiB asset limit.
      const astroDir = new URL("_astro/", dir);
      for (const f of readdirSync(astroDir)) if (/^ort-wasm.*\.wasm$/.test(f) && statSync(new URL(f, astroDir)).size > 20e6) rmSync(new URL(f, astroDir));
      console.log(`[brands] links updated in ${rewriteLinks(dir)} pages`); // before the policies and service workers, which are made from the final pages
      const policies = writeVeilmendCsp(dir);
      console.log(`[veilmend] security policy written for ${Object.keys(policies).length} pages`);
      console.log(`[brands] ${writeBrandBuild(dir, policies)} pages listed for the Worker`);
      writeDraftBridgePolicy(dir);
      const sw = writeLinemendSw(dir);
      console.log(`[linemend] service worker ${sw.version}: ${sw.count} files precached`);
      const pmSw = writePicmendSw(dir);
      console.log(`[picmend] service worker ${pmSw.version}: ${pmSw.count} files precached`);
      const vmSw = writeVeilmendSw(dir);
      console.log(`[veilmend] service worker ${vmSw.version}: ${vmSw.count} files precached`);
    },
  },
};

// In `astro dev`, serve Picmend's AI models and ONNX Runtime wasm (/ai/*) from .ai-assets/, like the Worker does from R2.
const aiAssets = {
  name: "picmend-ai-assets",
  configureServer(server) {
    server.middlewares.use((req, res, next) => { serveAiAsset(req, res).then((done) => done || next(), next); });
  },
};

// Fully static output: every route is pre-rendered HTML that crawlers can read without JS.
// Interactive parts are React islands that hydrate on the client.
// Worker files are cached for a year, headers included. ".v2" gives them new addresses, so no one keeps a copy saved before
// they had a security policy (December 2026). Raise it if the policy for workers changes.
const workerNames = {
  environments: { client: { build: { rolldownOptions: { output: { assetFileNames: (/** @type {any} */ a) => `_astro/[name]${/worker/i.test(a.names?.[0] ?? "") ? ".v2" : ""}.[hash][extname]` } } } } },
  worker: { rolldownOptions: { output: { entryFileNames: "_astro/[name].v2-[hash].js" } } },
};
const lastmodFor = sitemapDates();
// Brand pages are listed at their own address once that is live (src/brands.js); every other page as it is.
const sitemapUrl = (/** @type {string} */ url) => { const path = new URL(url).pathname, to = publicUrl(path); return to === `${SITE.url}${path}` ? url : to; };
// For links drawn in the browser, see src/lib/toolHref.js.
const toolSites = { main: SITE.url, moved: Object.fromEntries(BRANDS.filter((b) => SWITCHES.tools[b.id]).map((b) => [b.path, new URL(b.url).origin])) };
export default defineConfig({
  site: SITE.url,
  trailingSlash: "never",
  build: { format: "file" },
  integrations: [toolRedirects, react(), mdx(), sitemap({ filter: (page) => !/\/(admin|tags|draft-bridge)(\/|$)/.test(new URL(page).pathname), serialize: (item) => ({ ...item, url: sitemapUrl(item.url), lastmod: lastmodFor(item.url) }) })],
  // In `astro dev`, send /api/* to the local Worker (`npm run dev:api`, port 8787) so login, admin and subscribe work.
  // optimizeDeps: pre-bundle the lazily imported tool libraries at dev startup, so the first drop doesn't hit
  // Vite's "504 Outdated Optimize Dep" and fail.
  vite: { plugins: [aiAssets], define: { __TOOL_SITES__: JSON.stringify(toolSites) }, server: { proxy: { "/api": "http://localhost:8787" } }, optimizeDeps: { include: ["exifr", "qrcode-generator"] }, ...workerNames },
  prefetch: { prefetchAll: false, defaultStrategy: "hover" },
});
