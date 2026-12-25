// Playwright: visual regression (every page, light + dark, desktop + mobile) and PDF tool flows.
// Runs against the static production build so the Astro dev toolbar and HMR don't affect screenshots.
import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";
import { ALL_TOOLS, TOOLS } from "./src/tools.js";

// Firefox and WebKit run the Picmend and Veilmend tool specs (the image tools are the ones that must work in every
// browser for this release). Linemend PDF specs run in Chromium only for now; see docs/tasks/2026-12-22-picmend-expansion/STATUS.md.
const CROSS_BROWSER = [/brand-urls\.spec\.js/, /brand-drafts\.spec\.js/, /pdf-editor-tap\.spec\.js/, /tool-standalone\.spec\.js/, /image-editor\.spec\.js/, /privacy-tools\.spec\.js/, /veilmend[\w-]*\.spec\.js/, /password-generator\.spec\.js/, /encrypt-file\.spec\.js/, /protect-id-photo\.spec\.js/, /scam-link-checker\.spec\.js/, /file-hash-checker\.spec\.js/, /2fa-code-generator\.spec\.js/, /jwt-decoder\.spec\.js/, /screenshot-scrubber\.spec\.js/, /secret-checker\.spec\.js/, /tools\.spec\.js/, /tool-nav\.spec\.js/, /tool-layout\.spec\.js/, /picmend[\w-]*\.spec\.js/, /(heic|webp|png)-to-jpg\.spec\.js/, /passport[\w-]*\.spec\.js/, /blur-face\.spec\.js/, /image-to-text\.spec\.js/, /watermark-image\.spec\.js/, /photo-collage\.spec\.js/, /favicon-generator\.spec\.js/, /upscale-image\.spec\.js/, /convert[\w-]*\.spec\.js/];
// A tool that isn't released yet has no page, so its own spec (tests/<slug>.spec.js) waits for its release.
const HIDDEN = ALL_TOOLS.filter((t) => !TOOLS.some((l) => l.slug === t.slug) && existsSync(`tests/${t.slug}.spec.js`)).map((t) => `${t.slug}.spec.js`);
const PORT = Number(process.env.PORT) || 4410;
export default defineConfig({
  testDir: "tests",
  testIgnore: ["unit/**", ...HIDDEN], // Vitest unit tests (npm test)
  snapshotPathTemplate: "tests/__screenshots__/{testFilePath}/{projectName}/{arg}{ext}",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.002, animations: "disabled", caret: "hide" } },
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
    // Functional flows only: visual baselines stay on Chromium (visual.spec.js and the "look light/dark" screenshot tests).
    { name: "firefox", use: { ...devices["Desktop Firefox"] }, testMatch: CROSS_BROWSER, grepInvert: / look (light|dark)$/ },
    { name: "webkit", use: { ...devices["Desktop Safari"] }, testMatch: CROSS_BROWSER, grepInvert: / look (light|dark)$/ },
  ],
  // Two builds: the site with the brand tools switches off, and one as committed in src/brands.js for the brand-*.spec.js files (see tests/serve.mjs).
  webServer: { command: `npx astro build --outDir dist-brands && BRAND_TOOLS=off npx astro build && node tests/serve.mjs ${PORT}`, port: PORT, reuseExistingServer: !process.env.CI, timeout: 480_000 },
});
