// File hash checker: hashes, compare box, cancel, a changing file, empty and large files, keyboard, and no leaks.
import { test, expect } from "./fixtures.js";
import { createHash } from "node:crypto";
import { mkdtempSync, openSync, writeSync, closeSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expectNothingKept, expectNoUserDataLeaves, hideDoneModal, watchConsole, watchRequests } from "./helpers.js";

const URL = "/tools/privacy/file-hash-checker";
const MARK = "MARKER-hash-7731";
const body = Buffer.from(`${MARK} a small file\n`.repeat(50));
const h = (alg, b = body) => createHash(alg).update(b).digest("hex");
const file = (buffer = body, name = `${MARK}.bin`) => ({ name, mimeType: "application/octet-stream", buffer });
const box = (page) => page.getByLabel("The hash you were given");

test.beforeEach(async ({ page }) => { await hideDoneModal(page); });

test("file hash checker: hashes, compare and no leaks", async ({ page }) => {
  const lines = watchConsole(page), reqs = watchRequests(page);
  await page.goto(URL);
  await page.locator(".fhx-pick input[type=file]").setInputFiles(file());
  await expect(page.locator(".fhx code")).toHaveText(h("sha256"));
  await expect(page.locator(".fhx code")).toHaveCount(1); // the others only when asked for

  await box(page).fill(`SHA256: ${h("sha256").toUpperCase().match(/.{8}/g).join(" ")}`);
  const verdict = page.locator(".fhx-card [role=status]").first();
  await expect(verdict).toContainText("Match");
  await expect(verdict).not.toContainText("can be faked");
  await box(page).fill(h("sha256", "other"));
  await expect(verdict).toContainText("No match");
  await box(page).fill("hello there");
  await expect(verdict).toContainText("Not a hash we can check");
  await box(page).fill(h("sha256").slice(1));
  await expect(verdict).toContainText("That has 63 characters");
  await box(page).fill(`${h("md5")}  ${MARK}.bin`); // worked out because it was pasted
  await expect(verdict).toContainText("Match");
  await expect(verdict).toContainText("MD5 can be faked");

  // Keyboard: ask for the other two.
  for (const [name, alg] of [["SHA-512", "sha512"], ["SHA-1", "sha1"]]) {
    await page.getByRole("button", { name: `Work out ${name}`, exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".fhx li", { has: page.getByRole("heading", { name, exact: true }) }).locator("code")).toHaveText(h(alg));
  }
  await expect(page.getByText("Not for security")).toHaveCount(2);
  await expect(page.locator(".fhx .vm-review")).toContainText("Get the hash from a source you trust");

  // Another file: the pasted hash stays and is checked again.
  await box(page).fill(h("sha256"));
  await page.locator(".fhx-bar input[type=file]").setInputFiles(file(Buffer.from("changed"), "other.bin"));
  await expect(verdict).toContainText("No match");
  await page.locator(".fhx-bar input[type=file]").setInputFiles(file(Buffer.alloc(0), "nothing.bin"));
  await expect(page.locator(".fhx-file")).toContainText("This file is empty");
  await expect(page.locator(".fhx li code").first()).toHaveText(h("sha256", ""));

  expectNoUserDataLeaves(page, reqs, { names: [`${MARK}.bin`], text: [MARK, h("sha256"), h("md5")] });
  await expectNothingKept(page, lines, [MARK, h("sha256"), h("md5")]);
});

test("file hash checker: large file with progress, cancel and restart", async ({ page }) => {
  const dir = mkdtempSync(path.join(tmpdir(), "fhx-")), big = path.join(dir, "big.bin");
  try {
    const chunk = Buffer.alloc(8 * 1024 * 1024, "veilmend"), hash = createHash("sha256"), fd = openSync(big, "w");
    for (let i = 0; i < 40; i++) { writeSync(fd, chunk); hash.update(chunk); }
    closeSync(fd);
    await page.goto(URL);
    await page.locator(".fhx-pick input[type=file]").setInputFiles(big);
    await expect(page.getByRole("progressbar")).toBeVisible();
    await page.getByRole("button", { name: "Cancel SHA-256" }).click();
    await expect(page.getByRole("progressbar")).toHaveCount(0);
    await expect(page.locator(".fhx code")).toHaveCount(0);
    await box(page).fill(hash.copy().digest("hex"));
    await expect(page.locator(".fhx-card [role=status]").first()).toContainText("Match", { timeout: 60_000 });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("file hash checker: cleared when the page is left", async ({ page }) => {
  await page.goto(URL);
  await page.locator(".fhx-pick input[type=file]").setInputFiles(file());
  await expect(page.locator(".fhx code")).toHaveCount(1);
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pagehide")));
  await expect(page.getByRole("heading", { name: "Choose a file to check" })).toBeVisible();
  expect(await page.content()).not.toContain(MARK);
});
