import mdx from "@astrojs/mdx";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";
import { SITE } from "./src/site.js";

// Fully static output: every route is pre-rendered HTML that crawlers can read without JS.
// Interactive parts are React islands that hydrate on the client.
export default defineConfig({
  site: SITE.url,
  trailingSlash: "never",
  build: { format: "file" },
  integrations: [react(), mdx(), sitemap({ filter: (page) => !page.includes("/admin") })],
  // In `astro dev`, send /api/* to the local Worker (`npm run dev:api`, port 8787) so login, admin and subscribe work.
  vite: { server: { proxy: { "/api": "http://localhost:8787" } } },
  prefetch: { prefetchAll: false, defaultStrategy: "hover" },
});
