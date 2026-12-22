import mdx from "@astrojs/mdx";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";
import { existsSync, writeFileSync, readdirSync, statSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { SITE } from "./src/site.js";
import { REDIRECTS } from "./src/tools.js";
import { writeLinemendSw, writePicmendSw } from "./scripts/linemend-sw.mjs";
import { writeVeilmendCsp } from "./scripts/veilmend-csp.mjs";
import { serveAiAsset } from "./scripts/serve-ai-assets.mjs";

// Permanent (301) redirects from old tool URLs, written to dist/_redirects from src/tools.js so they never drift.
// Cloudflare Workers static assets apply this file before serving files. Internal links always use the new URLs.
const toolRedirects = {
  name: "tool-redirects",
  hooks: {
    "astro:build:done": ({ dir }) => {
      // Each old URL also gets its trailing-slash form (/heic-to-jpg/): Cloudflare matches _redirects paths exactly, so
      // without it the slash version 404s instead of going straight to the page in one hop.
      const lines = REDIRECTS.flatMap((r) => [`${r.from} ${r.to} 301`, `${r.from}/ ${r.to} 301`, `${r.from}.html ${r.to} 301`]);
      writeFileSync(new URL("_redirects", dir), lines.join("\n") + "\n");
      // Picmend: the ONNX Runtime wasm is loaded from /ai/ort/ (R2, see src/lib/ai/assets.js); drop the unused bundled copy, it's over the 25 MiB asset limit.
      const astroDir = new URL("_astro/", dir);
      for (const f of readdirSync(astroDir)) if (/^ort-wasm.*\.wasm$/.test(f) && statSync(new URL(f, astroDir)).size > 20e6) rmSync(new URL(f, astroDir));
      console.log(`[veilmend] security policy written for ${writeVeilmendCsp(dir)} pages`);
      const sw = writeLinemendSw(dir);
      console.log(`[linemend] service worker ${sw.version}: ${sw.count} files precached`);
      const pmSw = writePicmendSw(dir);
      console.log(`[picmend] service worker ${pmSw.version}: ${pmSw.count} files precached`);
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

// <lastmod> for the sitemap: last git commit touching the page's source (page file or article/topic content).
// Falls back to no lastmod when the source can't be found, rather than guessing.
const lastmodFor = (url) => {
  const path = new URL(url).pathname.replace(/\/$/, "") || "/index";
  const slug = path.split("/").pop();
  const candidates = [`src/pages${path}.astro`, `src/content/articles/${slug}.mdx`, `src/content/articles/${slug}.md`, `src/topics/${slug}`];
  const file = candidates.find((f) => existsSync(f));
  if (!file) return undefined;
  // Tool pages take their copy from src/tools.js, so its changes count too.
  const files = path.startsWith("/tools") ? [file, "src/tools.js", "src/components/ToolAbout.astro"] : [file];
  try { return execFileSync("git", ["log", "-1", "--format=%cI", "--", ...files], { encoding: "utf8" }).trim() || undefined; } catch { return undefined; }
};

// Fully static output: every route is pre-rendered HTML that crawlers can read without JS.
// Interactive parts are React islands that hydrate on the client.
// Worker files are cached for a year, headers included. ".v2" gives them new addresses, so no one keeps a copy saved before
// they had a security policy (December 2026). Raise it if the policy for workers changes.
const workerNames = {
  environments: { client: { build: { rolldownOptions: { output: { assetFileNames: (/** @type {any} */ a) => `_astro/[name]${/worker/i.test(a.names?.[0] ?? "") ? ".v2" : ""}.[hash][extname]` } } } } },
  worker: { rolldownOptions: { output: { entryFileNames: "_astro/[name].v2-[hash].js" } } },
};
export default defineConfig({
  site: SITE.url,
  trailingSlash: "never",
  build: { format: "file" },
  integrations: [toolRedirects, react(), mdx(), sitemap({ filter: (page) => !page.includes("/admin"), serialize: (item) => ({ ...item, lastmod: lastmodFor(item.url) ?? item.lastmod }) })],
  // In `astro dev`, send /api/* to the local Worker (`npm run dev:api`, port 8787) so login, admin and subscribe work.
  // optimizeDeps: pre-bundle the lazily imported tool libraries at dev startup, so the first drop doesn't hit
  // Vite's "504 Outdated Optimize Dep" and fail.
  vite: { plugins: [aiAssets], server: { proxy: { "/api": "http://localhost:8787" } }, optimizeDeps: { include: ["exifr", "qrcode-generator"] }, ...workerNames },
  prefetch: { prefetchAll: false, defaultStrategy: "hover" },
});
