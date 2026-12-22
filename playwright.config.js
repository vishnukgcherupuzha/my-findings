// Playwright: visual regression (every page, light + dark, desktop + mobile) and PDF tool flows.
// Runs against the static production build so the Astro dev toolbar and HMR don't affect screenshots.
import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.PORT) || 4410;
export default defineConfig({
  testDir: "tests",
  testIgnore: ["unit/**"], // Vitest unit tests (npm test)
  snapshotPathTemplate: "tests/__screenshots__/{testFilePath}/{projectName}/{arg}{ext}",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.002, animations: "disabled", caret: "hide" } },
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: { command: `npx astro build && node tests/serve.mjs ${PORT}`, port: PORT, reuseExistingServer: !process.env.CI, timeout: 240_000 },
});
