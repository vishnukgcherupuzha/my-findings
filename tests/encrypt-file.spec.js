// Encrypt a file in a real browser, under the strict security policy: lock, open, errors, and proof nothing is kept or sent.
import { test, expect } from "./fixtures.js";
import { readFileSync, writeFileSync } from "node:fs";
import { expectNothingKept, expectNoUserDataLeaves, watchConsole, watchRequests } from "./helpers.js";
import { decryptFile } from "../scripts/veilmend-decrypt.mjs";

test.use({ actionTimeout: 10_000 });
const URL_ = "/tools/privacy/encrypt-file";
const PW = "marker-Pw-8841 quiet lamp", NAME = "marker-name-5520.txt", BODY = `marker-body-7713 ${"text ".repeat(40000)}`;
const pick = (page, name, buffer) => page.locator('input[type="file"]').setInputFiles({ name, mimeType: "application/octet-stream", buffer });

async function lock(page, { name = NAME, body = BODY, pw = PW } = {}) {
  await pick(page, name, Buffer.from(body));
  await page.getByLabel("New password").fill(pw);
  await page.getByLabel("Type it again").fill(pw);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Lock this file" }).click();
  await expect(page.getByRole("heading", { name: "Your file is locked" })).toBeVisible({ timeout: 60_000 });
}
async function download(page, button) {
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: button }).click()]);
  return { name: dl.suggestedFilename(), bytes: readFileSync(await dl.path()) };
}

test("lock, open again, and nothing is sent or kept", async ({ page }, info) => {
  test.setTimeout(120_000);
  const lines = watchConsole(page), reqs = watchRequests(page);
  await page.goto(URL_);
  await lock(page);
  const locked = await download(page, "Download locked file");
  expect(locked.name).toBe(`${NAME}.age`);
  expect(locked.bytes.subarray(0, 22).toString()).toBe("age-encryption.org/v1\n");
  expect(locked.bytes.toString("latin1")).toMatch(/^.*\n-> scrypt \S+ 18\n/);
  expect(locked.bytes.includes("marker-body")).toBe(false);

  const src = info.outputPath("a.age"), out = info.outputPath("a.txt");
  writeFileSync(src, locked.bytes);
  await decryptFile(src, out, PW);
  expect(readFileSync(out, "utf8")).toBe(BODY);

  await page.reload();
  await pick(page, locked.name, locked.bytes);
  await page.getByLabel("Password", { exact: true }).fill("not it");
  await page.getByRole("button", { name: "Open this file" }).click();
  await expect(page.getByText("Wrong password, or the file is damaged.")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("button", { name: /Download/ })).toHaveCount(0);
  await page.getByLabel("Password", { exact: true }).fill(PW);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Your file is open" })).toBeVisible({ timeout: 60_000 });
  const opened = await download(page, "Download opened file");
  expect(opened.name).toBe(NAME);
  expect(opened.bytes.toString()).toBe(BODY);

  expectNoUserDataLeaves(page, reqs, { names: [NAME], text: [PW, "marker-body-7713"] });
  await expectNothingKept(page, lines, [PW, NAME, "marker-body-7713"]);
});

test("a damaged file gives the same clear error and no download", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(URL_);
  await lock(page, { body: BODY });
  const { bytes } = await download(page, "Download locked file");
  await page.reload();
  await pick(page, "cut.txt.age", bytes.subarray(0, bytes.length - 4000));
  await page.getByLabel("Password", { exact: true }).fill(PW);
  await page.getByRole("button", { name: "Open this file" }).click();
  await expect(page.getByText("Wrong password, or the file is damaged.")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("button", { name: /Download/ })).toHaveCount(0);
});

test("the button waits for a long enough password, a match and the warning", async ({ page }) => {
  await page.goto(URL_);
  await pick(page, "a.pdf", Buffer.from("x"));
  await expect(page.getByRole("link", { name: "Protect PDF", exact: true })).toBeVisible();
  const go = page.getByRole("button", { name: "Lock this file" });
  await page.getByLabel("New password").fill("short");
  await expect(page.getByText("Too short.")).toBeVisible();
  await page.getByLabel("New password").fill("long enough words");
  await page.getByLabel("Type it again").fill("long enough word");
  await expect(page.getByText("The passwords don't match.")).toBeVisible();
  await page.getByRole("checkbox").check();
  await expect(go).toBeDisabled();
  await page.getByLabel("Type it again").fill("long enough words");
  await expect(go).toBeEnabled();
  await page.getByRole("checkbox").uncheck();
  await expect(go).toBeDisabled();
});

test("stop cancels, and empty files work", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(URL_);
  await pick(page, "a.txt", Buffer.from("x"));
  await page.getByLabel("New password").fill(PW);
  await page.getByLabel("Type it again").fill(PW);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Lock this file" }).click();
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(page.getByRole("button", { name: "Lock this file" })).toBeEnabled();
  await page.getByRole("button", { name: "Use another file" }).click();
  await lock(page, { name: "empty.txt", body: "" });
});

test("clear errors for files it can't open", async ({ page }) => {
  await page.goto(URL_);
  for (const [name, body, text] of [
    ["k.age", "age-encryption.org/v1\n-> X25519 abc\n", "locked for a key"],
    ["t.age", "-----BEGIN AGE ENCRYPTED FILE-----\n", "text form"],
    ["c.age", `age-encryption.org/v1\n-> scrypt ${"A".repeat(22)} 30\n`, "more memory"],
    ["n.age", "hello", "isn't an age file"],
  ]) {
    await pick(page, name, Buffer.from(body));
    await expect(page.getByRole("alert")).toContainText(text);
  }
  const res = await page.request.get("/tools/privacy/veilmend-decrypt.mjs");
  expect(await res.text()).toBe(readFileSync("scripts/veilmend-decrypt.mjs", "utf8"));
});

test("leaving the page clears the password and the file name at once", async ({ page }) => {
  await page.goto(URL_);
  await pick(page, NAME, Buffer.from("x"));
  await page.getByLabel("New password").fill(PW);
  // Read in the same task as the event: a page kept for the Back button is frozen before any later update.
  const left = await page.evaluate(() => { dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })); return [document.body.innerText, ...[...document.querySelectorAll("input")].map((i) => i.value)].join("|"); });
  expect(left).not.toContain(PW);
  expect(left).not.toContain(NAME);
});

test("the script is offered on every screen, focus moves, and the button says what is left to do", async ({ page }) => {
  await page.goto(URL_);
  const script = page.locator('a[href$="veilmend-decrypt.mjs"]');
  await expect(script).toBeVisible();
  await pick(page, NAME, Buffer.from("x"));
  await expect(page.getByRole("heading", { name: "Choose a password" })).toBeFocused();
  await page.getByLabel("New password").fill(PW);
  await expect(page.getByText("Next: type the password again.")).toBeVisible();
  await page.getByLabel("Type it again").fill(PW);
  await expect(page.getByText("Next: tick the box")).toBeVisible();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Lock this file" }).click();
  await expect(page.getByRole("heading", { name: "Your file is locked" })).toBeVisible({ timeout: 60_000 });
  await expect(script).toBeVisible();
});
