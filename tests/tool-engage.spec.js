// Share + feedback: no section on the page; a quiet Feedback link, then (after a download) the floating pill, open it in a dialog.
import { test, expect } from "./fixtures.js";

/** Pretend a file was downloaded, with the "how did it go" popup switched off. */
const finish = (page) => page.evaluate(() => {
  localStorage.setItem("te-done-hide", "1");
  dispatchEvent(new CustomEvent("tool:done", { detail: { file: "merged.pdf" } }));
});

test("no share/feedback section or pill before a download, the quiet link opens feedback", async ({ page }) => {
  await page.goto("/tools/pdf/image-to-pdf");
  await expect(page.locator(".tool-engage")).toBeHidden();
  await expect(page.locator(".te-band")).toHaveCount(0);
  await expect(page.locator(".te-fab")).toBeHidden();
  await page.locator(".te-quiet").getByRole("button", { name: "Send feedback" }).click();
  const dlg = page.locator(".te-dialog[open]");
  await expect(dlg.locator("textarea")).toBeFocused();
  await dlg.getByRole("button", { name: "Close" }).click();
  await expect(page.locator(".te-dialog[open]")).toHaveCount(0);
  await expect(page.locator(".tool-engage")).toBeHidden();
});

test("after a download the pill stays visible at the bottom of the page", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/tools/pdf/merge-pdf");
  await finish(page);
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await expect(page.locator(".te-fab")).toBeInViewport();
});

test("Share pill button keeps its lime fill on hover (dark mode)", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("theme", "dark"));
  await page.goto("/tools/pdf/merge-pdf?theme=dark");
  await finish(page);
  const btn = page.locator(".te-fab .te-share");
  const before = await btn.evaluate((b) => getComputedStyle(b).backgroundColor);
  await btn.hover();
  await expect.poll(() => btn.evaluate((b) => getComputedStyle(b).backgroundColor)).toBe(before);
});

test("dialog switches between Share and Feedback and lists every share option", async ({ page }) => {
  await page.goto("/tools/pdf/merge-pdf");
  await finish(page);
  await page.locator(".te-fab").getByRole("button", { name: "Share" }).click();
  const dlg = page.locator(".te-dialog[open]");
  await expect(dlg.locator(".js-copy")).toBeFocused();
  for (const n of ["WhatsApp", "X", "LinkedIn", "Facebook", "Reddit", "Email"]) await expect(dlg.locator(`[aria-label="Share on ${n}"]`)).toBeVisible();
  await expect(dlg.locator("textarea")).toBeHidden();
  await dlg.getByRole("button", { name: "Feedback" }).click();
  await expect(dlg.locator("textarea")).toBeFocused();
  await expect(dlg.locator(".js-copy")).toBeHidden();
});

test("feedback sends optional name and country (country prefilled from the browser)", async ({ browser }) => {
  const ctx = await browser.newContext({ locale: "en-GB" });
  const page = await ctx.newPage();
  let sent;
  await page.route("**/api/feedback", async (r) => { sent = r.request().postDataJSON(); await r.fulfill({ json: { ok: true } }); });
  await page.goto("/tools/pdf/merge-pdf");
  await finish(page);
  await page.locator(".te-fab").getByRole("button", { name: "Feedback" }).click();
  const fb = page.locator(".te-dialog[open] .js-fb");
  await fb.locator("textarea").fill("Pages came out in the wrong order");
  await expect(fb.locator("input[name=country]")).toHaveValue("United Kingdom");
  await fb.locator("input[name=name]").fill("Asha");
  await fb.locator("input[name=country]").fill("India");
  await fb.getByRole("button", { name: /Send/ }).click();
  await expect(fb.locator(".status")).toHaveText(/Thanks/);
  expect(sent).toMatchObject({ slug: "merge-pdf", message: "Pages came out in the wrong order", name: "Asha", country: "India" });
  await expect(fb.locator("input[name=country]")).toHaveValue("United Kingdom"); // refilled after reset
  await ctx.close();
});

for (const w of [390, 1440]) {
  test(`pill doesn't cover footer links at ${w}px`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto("/tools/pdf/merge-pdf");
    await finish(page);
    // Scroll and measure in one go, and again until the page has settled: late fonts can still move the footer.
    await expect.poll(() => page.evaluate(() => {
      scrollTo(0, document.documentElement.scrollHeight);
      const p = document.querySelector(".te-fab").getBoundingClientRect();
      return [...document.querySelectorAll(".site-foot a")].filter((a) => {
        const b = a.getBoundingClientRect();
        return b.left < p.right && b.right > p.left && b.top < p.bottom && b.bottom > p.top;
      }).map((a) => a.textContent.trim() || a.getAttribute("aria-label"));
    })).toEqual([]);
  });
}

test("a copy brings up the pill on Veilmend, without the popup, but not on a PDF tool", async ({ page }) => {
  const copied = () => page.evaluate(() => dispatchEvent(new CustomEvent("tool:copied")));
  await page.goto("/tools/privacy/text-scrubber");
  await expect(page.locator(".te-fab")).toHaveAttribute("hidden");
  await copied();
  await expect(page.locator(".te-fab")).not.toHaveAttribute("hidden");
  await expect(page.locator(".te-done[open]")).toHaveCount(0);
  await page.goto("/tools/pdf/merge-pdf");
  await copied();
  await expect(page.locator(".te-fab")).toBeHidden();
});
