// Password-protected PDFs: wrong password retries, right password opens. Uses whatever dialog the tool shows.
import { test, expect } from "@playwright/test";
import { fixture, upload } from "./helpers.js";

/** Answer the password request. Works with the native prompt today and the custom PromptModal later. */
async function answerPassword(page, answers) {
  const queue = [...answers];
  page.on("dialog", (d) => d.accept(queue.shift() ?? ""));
  for (;;) {
    const modal = page.getByRole("dialog");
    if (!queue.length) return;
    try { await modal.waitFor({ timeout: 4000 }); } catch { return; } // native prompt path handled by listener
    await modal.locator("input").fill(queue.shift());
    await modal.getByRole("button", { name: /open|unlock|ok/i }).click();
  }
}

for (const [slug, ready] of [
  ["compress-pdf", (p) => p.getByRole("button", { name: "Download PDF" })],
  ["pdf-to-html", (p) => p.frameLocator("iframe.out").getByText("Fixture page 1")],
  ["pdf-editor", (p) => p.locator(".pe-page").first()],
]) {
  test(`${slug}: wrong then right password`, async ({ page }) => {
    await page.goto(`/tools/pdf/${slug}`);
    await upload(page, fixture("locked.pdf"));
    await answerPassword(page, ["nope", "secret"]);
    await expect(ready(page)).toBeVisible({ timeout: 30_000 });
  });
}
