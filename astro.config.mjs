import mdx from "@astrojs/mdx";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";
import { writeFileSync } from "node:fs";
import { SITE } from "./src/site.js";
import { REDIRECTS } from "./src/tools.js";

// Permanent (301) redirects from old tool URLs, written to dist/_redirects from src/tools.js so they never drift.
// Cloudflare Workers static assets apply this file before serving files. Internal links always use the new URLs.
const toolRedirects = {
  name: "tool-redirects",
  hooks: {
    "astro:build:done": ({ dir }) => {
      const lines = REDIRECTS.flatMap((r) => [`${r.from} ${r.to} 301`, `${r.from}.html ${r.to} 301`]);
      writeFileSync(new URL("_redirects", dir), lines.join("\n") + "\n");
    },
  },
};

// Fully static output: every route is pre-rendered HTML that crawlers can read without JS.
// Interactive parts are React islands that hydrate on the client.
export default defineConfig({
  site: SITE.url,
  trailingSlash: "never",
  build: { format: "file" },
  integrations: [toolRedirects, react(), mdx(), sitemap({ filter: (page) => !page.includes("/admin") })],
  // In `astro dev`, send /api/* to the local Worker (`npm run dev:api`, port 8787) so login, admin and subscribe work.
  // optimizeDeps: pre-bundle the lazily imported tool libraries at dev startup, so the first drop doesn't hit
  // Vite's "504 Outdated Optimize Dep" and fail.
  vite: { server: { proxy: { "/api": "http://localhost:8787" } }, optimizeDeps: { include: ["exifr", "qrcode-generator"] } },
  prefetch: { prefetchAll: false, defaultStrategy: "hover" },
});
