import { defineConfig } from "vitest/config";
// Unit tests only. Browser flows and screenshots are Playwright (tests/*.spec.js).
export default defineConfig({ test: { include: ["tests/unit/**/*.test.js"], environment: "node" } });
