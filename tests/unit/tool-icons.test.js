import { it, expect } from "vitest";
import { existsSync } from "node:fs";
import { ALL_TOOLS } from "../../src/tools.js";

it("every tool, live or coming soon, has a custom icon", () => {
  const missing = ALL_TOOLS.filter((t) => !existsSync(`src/assets/tool-icons/${t.slug}.svg`)).map((t) => t.slug);
  expect(missing).toEqual([]);
});
