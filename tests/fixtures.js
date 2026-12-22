// Every spec imports { test, expect } from here, so analytics is blocked for every page in every test,
// including popups and pages a spec opens itself. Tests never send (or wait on) Google Tag Manager / Analytics.
import { test as base } from "@playwright/test";
import { ANALYTICS } from "./helpers.js";

export const test = base.extend({
  context: async ({ context }, provide) => {
    await context.route(ANALYTICS, (r) => r.abort());
    await provide(context);
  },
});
export { expect } from "@playwright/test";
