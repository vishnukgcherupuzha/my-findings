// Secret checker: paste, review, jump to line, copy and download the redacted copy, open a file, reject a binary.
// The full fake keys must never appear in the page HTML, console, storage or any request. Fake keys only.
import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { hideDoneModal, blockAnalytics } from "./helpers.js";

const PEM = (k) => `-----${k} RSA PRIVATE KEY-----`;
const KEYS = {
  aws: "AKIAIOSFODNN7EXAMPLE",
  github: "ghp_EXAMPLEexample0000FAKEfake1111abcdef",
  openai: "sk-proj-FAKEexampleKEY0000notREAL1234",
  password: "hunter2-but-longer-and-fake",
  pem: "MIIEowIBAAKCAQEAfakefakefakeEXAMPLEexampleONLYnotAREALkey000000",
};
const TEXT = [
  "APP_NAME=demo-shop",
  `AWS_ACCESS_KEY_ID=${KEYS.aws}`,
  `GITHUB_TOKEN=${KEYS.github}`,
  `DB_PASSWORD="${KEYS.password}"`,
  `OPENAI_API_KEY=${KEYS.openai}`,
  PEM("BEGIN"), KEYS.pem, PEM("END"),
].join("\n");
const ALL = Object.values(KEYS);

test.beforeEach(async ({ page }) => { await hideDoneModal(page); await blockAnalytics(page); });

function watch(page) {
  const seen = { reqs: [], console: [] };
  page.on("request", (r) => seen.reqs.push(`${r.url()} ${r.postData() || ""}`));
  page.on("console", (m) => seen.console.push(m.text()));
  return seen;
}
async function expectNoLeak(page, seen) {
  const html = await page.content();
  const stored = await page.evaluate(() => JSON.stringify({ ls: { ...localStorage }, ss: { ...sessionStorage }, c: document.cookie, url: location.href, title: document.title }));
  for (const k of ALL) {
    expect(html, "page HTML").not.toContain(k);
    expect(stored, "storage, URL or title").not.toContain(k);
    expect(seen.console.join("\n"), "console").not.toContain(k);
    expect(seen.reqs.filter((r) => r.includes(k) || r.includes(encodeURIComponent(k))), "requests").toEqual([]);
  }
}

test("secret checker: paste, review masked findings, jump to line, copy and download redacted", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
  const seen = watch(page);
  await page.goto("/tools/privacy/secret-checker");
  await page.getByLabel("Code or logs to check").fill(TEXT);
  await page.getByRole("button", { name: "Check for secrets" }).click();

  await expect(page.getByRole("heading", { name: "5 possible secrets found" })).toBeVisible();
  const items = page.locator(".scx-item");
  await expect(items).toHaveCount(5);
  await expect(items.nth(0)).toContainText("AWS access key ID");
  await expect(items.nth(0)).toContainText("Line 2, col 19");
  await expect(items.nth(0)).toContainText("Medium");
  await expect(items.nth(0)).toContainText("aws-access-key-id");
  await expect(items.nth(0).locator(".scx-masked")).toHaveText("AKI…PLE");
  await expect(page.locator(".scx-counts")).toContainText("High3Medium2Low0");
  await expect(page.locator(".vm-review")).toContainText("Detection is never perfect");
  await expect(page.getByRole("heading", { name: "What to do next" })).toBeVisible();

  // Keyboard: select the GitHub token; its line is highlighted and shown masked.
  await items.nth(1).focus();
  await page.keyboard.press("Enter");
  await expect(items.nth(1)).toHaveAttribute("aria-pressed", "true");
  const hit = page.locator(".scx-row.is-hit");
  await expect(hit).toHaveCount(1);
  await expect(hit.locator(".scx-ln")).toHaveText("3");
  await expect(hit.locator("code")).toHaveText("GITHUB_TOKEN=ghp_…cdef");
  await items.nth(4).click();
  await expect(page.locator(".scx-row.is-hit")).toHaveCount(3);
  await expectNoLeak(page, seen);

  await page.getByRole("button", { name: "Copy redacted version" }).click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => null);
  if (clip !== null) {
    expect(clip).toContain("AWS_ACCESS_KEY_ID=[SECRET_1]");
    expect(clip).toContain("APP_NAME=demo-shop");
    for (const k of ALL) expect(clip).not.toContain(k);
  }

  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download redacted file" }).click()]);
  expect(dl.suggestedFilename()).toBe("redacted.txt");
  const body = await readFile(await dl.path(), "utf8");
  expect(body).toContain("[PRIVATE_KEY_1]");
  for (const k of ALL) expect(body).not.toContain(k);

  // Edit text brings the original back into the textarea (value only, not the HTML).
  await page.getByRole("button", { name: "Edit text" }).click();
  await expect(page.getByLabel("Code or logs to check")).toHaveValue(TEXT);
  await expectNoLeak(page, seen);
});

test("secret checker: open a text file, reject binaries and oversize files", async ({ page }) => {
  const seen = watch(page);
  await page.goto("/tools/privacy/secret-checker");
  const input = page.locator(".scx input[type=file]");

  await input.setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]) });
  await expect(page.getByRole("alert")).toContainText("binary file");

  await input.setInputFiles({ name: "empty.txt", mimeType: "text/plain", buffer: Buffer.from("") });
  await expect(page.getByRole("alert")).toContainText("empty");

  await input.setInputFiles({ name: "huge.log", mimeType: "text/plain", buffer: Buffer.alloc(10 * 1024 * 1024 + 1, 0x61) });
  await expect(page.getByRole("alert")).toContainText("up to 10 MB");

  const filler = "2026-12-21T10:00:00Z INFO GET /api/orders 200 12ms\n".repeat(80000); // ~4 MB each side, ~8 MB total
  await input.setInputFiles({ name: "app.log", mimeType: "text/plain", buffer: Buffer.from(`${filler}${TEXT}\n${filler}`) });
  await expect(page.getByRole("heading", { name: "5 possible secrets found" })).toBeVisible({ timeout: 20_000 });
  await expect(page.locator(".scx-src")).toContainText("app.log");
  await page.locator(".scx-item").nth(0).click();
  await expect(page.locator(".scx-row.is-hit .scx-ln")).toHaveText("80002");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download redacted file" }).click()]);
  expect(dl.suggestedFilename()).toBe("app.redacted.log");
  await expectNoLeak(page, seen);

  await page.getByRole("button", { name: "Check something else" }).click();
  await input.setInputFiles({ name: "clean.env", mimeType: "text/plain", buffer: Buffer.from("PORT=8080\nREGION=eu-west-2\n") });
  await expect(page.getByRole("heading", { name: "No keys or tokens found" })).toBeVisible();
  await expect(page.locator(".scx-none")).toContainText("doesn't prove");
});
