// Share + feedback band: sits after About/FAQ, floating pill still opens it in a dialog.
import { test, expect } from "@playwright/test";

test("band comes after About and the pill opens it as a dialog", async ({ page }) => {
  await page.goto("/tools/pdf/image-to-pdf");
  const about = page.locator(".tool-about"), band = page.locator(".te-band");
  expect((await about.boundingBox()).y).toBeLessThan((await band.boundingBox()).y);
  await page.locator(".te-fab").getByRole("button", { name: "Feedback" }).click();
  const dlg = page.locator(".te-dialog[open]");
  await expect(dlg.locator("textarea")).toBeFocused();
  await dlg.getByRole("button", { name: "Close" }).click();
  await expect(band.locator(".tool-engage")).toHaveCount(1);
});

for (const w of [1280, 1600, 1920]) {
  test(`share/feedback strip lines up with the content column and stays compact at ${w}px`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto("/tools/pdf/protect-pdf");
    const [band, about] = await Promise.all([page.locator(".te-band").boundingBox(), page.locator(".tool-about").boundingBox()]);
    expect(Math.abs(band.x - about.x)).toBeLessThanOrEqual(1); // same left edge as the content above
    expect(band.height).toBeLessThan(220); // was ~450px before
    const fb = page.locator(".te-band .js-fb");
    await expect(fb.locator("input[type=email]")).toBeHidden(); // appears once you start writing
    await fb.locator("textarea").fill("hello");
    await expect(fb.locator("input[type=email]")).toBeVisible();
    for (const n of ["WhatsApp", "X", "LinkedIn", "Facebook", "Reddit", "Email"]) await expect(page.locator(`.te-band [aria-label="Share on ${n}"]`)).toBeVisible();
  });
}

test("Share pill button keeps its lime fill on hover (dark mode)", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("theme", "dark"));
  await page.goto("/tools/pdf/merge-pdf?theme=dark");
  const btn = page.locator(".te-fab .te-share");
  const before = await btn.evaluate((b) => getComputedStyle(b).backgroundColor);
  await btn.hover();
  await expect.poll(() => btn.evaluate((b) => getComputedStyle(b).backgroundColor)).toBe(before);
});

test("dialog switches between Share and Feedback", async ({ page }) => {
  await page.goto("/tools/pdf/merge-pdf");
  await page.locator(".te-fab").getByRole("button", { name: "Share" }).click();
  const dlg = page.locator(".te-dialog[open]");
  await expect(dlg.locator(".js-copy")).toBeFocused();
  await expect(dlg.locator("textarea")).toBeHidden();
  await dlg.getByRole("button", { name: "Feedback" }).click();
  await expect(dlg.locator("textarea")).toBeFocused();
  await expect(dlg.locator(".js-copy")).toBeHidden();
  await dlg.getByRole("button", { name: "Close" }).click();
  // The in-page strip shows both again after closing.
  await expect(page.locator(".te-band .js-copy")).toBeVisible();
  await expect(page.locator(".te-band textarea")).toBeVisible();
});

test("feedback sends optional name and country (country prefilled from the browser)", async ({ browser }) => {
  const ctx = await browser.newContext({ locale: "en-GB" });
  const page = await ctx.newPage();
  let sent;
  await page.route("**/api/feedback", async (r) => { sent = r.request().postDataJSON(); await r.fulfill({ json: { ok: true } }); });
  await page.goto("/tools/pdf/merge-pdf");
  const fb = page.locator(".te-band .js-fb");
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
