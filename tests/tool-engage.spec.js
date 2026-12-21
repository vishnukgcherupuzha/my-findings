// Share + feedback: no section on the page; the floating pill (and the editor toolbar) open it in a dialog.
import { test, expect } from "@playwright/test";

test("no share/feedback section on the page, the pill opens it as a dialog", async ({ page }) => {
  await page.goto("/tools/pdf/image-to-pdf");
  await expect(page.locator(".tool-engage")).toBeHidden();
  await expect(page.locator(".te-band")).toHaveCount(0);
  await page.locator(".te-fab").getByRole("button", { name: "Feedback" }).click();
  const dlg = page.locator(".te-dialog[open]");
  await expect(dlg.locator("textarea")).toBeFocused();
  await dlg.getByRole("button", { name: "Close" }).click();
  await expect(page.locator(".te-dialog[open]")).toHaveCount(0);
  await expect(page.locator(".tool-engage")).toBeHidden();
});

test("pill stays visible at the bottom of the page", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/tools/pdf/merge-pdf");
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await expect(page.locator(".te-fab")).toBeInViewport();
});

test("Share pill button keeps its lime fill on hover (dark mode)", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("theme", "dark"));
  await page.goto("/tools/pdf/merge-pdf?theme=dark");
  const btn = page.locator(".te-fab .te-share");
  const before = await btn.evaluate((b) => getComputedStyle(b).backgroundColor);
  await btn.hover();
  await expect.poll(() => btn.evaluate((b) => getComputedStyle(b).backgroundColor)).toBe(before);
});

test("dialog switches between Share and Feedback and lists every share option", async ({ page }) => {
  await page.goto("/tools/pdf/merge-pdf");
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
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    const pill = await page.locator(".te-fab").boundingBox();
    for (const a of await page.locator(".site-foot a").all()) {
      const b = await a.boundingBox();
      const overlap = b.x < pill.x + pill.width && b.x + b.width > pill.x && b.y < pill.y + pill.height && b.y + b.height > pill.y;
      expect(overlap, await a.textContent()).toBe(false);
    }
  });
}
