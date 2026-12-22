// Password generator: ready on load, every option, copying, the word list loading only when needed, and nothing kept or sent.
import { test, expect } from "./fixtures.js";
import { expectNoUserDataLeaves, expectNothingKept, hideDoneModal, watchConsole, watchRequests } from "./helpers.js";

const URL_ = "/tools/privacy/password-generator";
const secret = (page) => page.locator(".pgx-secret");
const strength = (page) => page.locator(".pgx-strength [role=status]");
/** The switch with this name, clicked through its row like a person would. */
const flip = (page, name) => page.getByRole("switch", { name }).click();
/** Sets a slider with the keyboard: Home, End, then arrows. */
const slider = (page, name) => page.getByRole("slider", { name });

test.beforeEach(({ page }) => hideDoneModal(page));

test("password: strong on load, options change it, nothing is kept or sent", async ({ page }) => {
  const lines = watchConsole(page), reqs = watchRequests(page);
  await page.goto(URL_);
  await expect(secret(page)).toHaveText(/^\S{20}$/);
  await expect(strength(page)).toContainText(/Very strong, 1\d\d bits/);
  const seen = [await secret(page).textContent()];

  await page.getByRole("button", { name: "Make another" }).click();
  await expect(secret(page)).not.toHaveText(seen[0]);
  await expect(page.getByText("New password made.")).toBeAttached();
  seen.push(await secret(page).textContent());

  // Limits, by keyboard
  await slider(page, "Length").press("Home");
  await expect(secret(page)).toHaveText(/^\S{8}$/);
  await expect(strength(page)).toContainText("Fair, 50 bits");
  await page.getByRole("button", { name: "Fewer characters" }).press("Enter"); // at the limit: stays focusable, does nothing
  await expect(secret(page)).toHaveText(/^\S{8}$/);
  await slider(page, "Length").press("End");
  await expect(secret(page)).toHaveText(/^\S{128}$/);
  await page.getByRole("button", { name: "Fewer characters" }).click();
  await expect(secret(page)).toHaveText(/^\S{127}$/);

  // Sets and lookalikes
  await flip(page, /Skip lookalikes/);
  await expect(secret(page)).toHaveText(/^[^0Oo1lI]{127}$/);
  await flip(page, /Skip lookalikes/);
  for (const n of [/Capital letters/, /Small letters/, /Symbols/]) await page.getByRole("checkbox", { name: n }).click();
  await expect(secret(page)).toHaveText(/^\d{127}$/);
  await page.getByRole("checkbox", { name: /Numbers/ }).click();
  await expect(page.getByRole("alert")).toContainText("Keep at least one");
  await expect(page.getByRole("checkbox", { name: /Numbers/ })).toBeChecked();
  await slider(page, "Length").press("Home");
  await expect(strength(page)).toContainText("Weak, 26 bits");
  seen.push(await secret(page).textContent());

  await expect(page.locator(".pgx")).toContainText("only describes a password made here");
  await expect(page.locator(".pgx")).toContainText("can't clear your clipboard");
  expect(await page.locator(".pgx").textContent()).not.toMatch(/crack|unhackable|military|100% secure/i);
  expectNoUserDataLeaves(page, reqs, { text: seen });
  await expectNothingKept(page, lines, seen);
  expect(reqs.filter((r) => /wordlist/.test(r.url)), "word list is not fetched for passwords").toEqual([]);
});

test("passphrase: loads the list once, every option works, credit is shown", async ({ page }) => {
  const lines = watchConsole(page), reqs = watchRequests(page);
  await page.goto(URL_);
  await page.getByRole("button", { name: "Passphrase", exact: true }).click();
  await expect(secret(page)).toHaveText(/^([a-z]+-){5,}[a-z]+$/);
  await expect(strength(page)).toContainText("Strong, 77 bits");
  expect(reqs.filter((r) => /wordlist/.test(r.url))).toHaveLength(1);
  await expect(page.locator(".pgx")).toContainText("Electronic Frontier Foundation");
  await expect(page.getByRole("link", { name: "CC BY 4.0" })).toHaveAttribute("href", "https://creativecommons.org/licenses/by/4.0/");
  const seen = [await secret(page).textContent()];

  await flip(page, /capital/);
  await expect(strength(page)).toContainText("77 bits"); // capitals follow a rule, so they add nothing
  await flip(page, /Add a number/);
  await expect(strength(page)).toContainText("83 bits");
  await page.getByRole("combobox", { name: "Between words" }).click();
  await page.getByRole("option", { name: "Space" }).click();
  await expect(secret(page)).toHaveText(/^([A-Z][a-z-]+\d? ){5}[A-Z][a-z-]+\d?$/);
  expect((await secret(page).textContent()).match(/\d/g)).toHaveLength(1);
  await page.getByRole("combobox", { name: "Between words" }).click();
  await page.getByRole("option", { name: "None" }).click();
  await expect(secret(page)).toHaveText(/^\S+$/);

  await slider(page, "Words").press("Home");
  await expect(strength(page)).toContainText("Fair, 57 bits");
  await slider(page, "Words").press("End");
  await expect(strength(page)).toContainText(/Very strong, 16\d bits/);
  seen.push(await secret(page).textContent());

  // Each mode keeps its own result.
  await page.getByRole("button", { name: "Password", exact: true }).click();
  await expect(secret(page)).toHaveText(/^\S{20}$/);
  await page.getByRole("button", { name: "Passphrase", exact: true }).click();
  await expect(secret(page)).toHaveText(seen[1]);
  expect(reqs.filter((r) => /wordlist/.test(r.url))).toHaveLength(1);
  expectNoUserDataLeaves(page, reqs, { text: seen });
  await expectNothingKept(page, lines, seen);
});

test("passphrase: says so when the word list can't load, and passwords still work", async ({ page }) => {
  await page.route(/wordlist/, (r) => r.abort());
  await page.goto(URL_);
  await page.getByRole("button", { name: "Passphrase", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("The word list didn't load");
  await expect(page.getByRole("button", { name: "Copy passphrase" })).toBeDisabled();
  await page.getByRole("button", { name: "Password", exact: true }).click();
  await expect(secret(page)).toHaveText(/^\S{20}$/);
});

test("copies exactly what is shown, and keyboard focus selects it", async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(navigator, "clipboard", { value: { writeText: async (t) => { /** @type {any} */ (window).__copied = t; } } }); });
  await page.goto(URL_);
  const text = await secret(page).textContent();
  expect((await secret(page).boundingBox()).height, "a 20-character password sits on one or two lines").toBeLessThan(130);
  await page.getByRole("button", { name: "Copy password" }).click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => /** @type {any} */ (window).__copied)).toBe(text);
  await secret(page).focus();
  expect(await page.evaluate(() => String(getSelection()))).toBe(text);
  await page.getByRole("button", { name: "Make another" }).focus();
  await page.keyboard.press("Enter");
  await expect(secret(page)).not.toHaveText(text);
});

test("the result is cleared when the page is left, and a new one is made on return", async ({ page }) => {
  await page.goto(URL_);
  const text = await secret(page).textContent();
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
  expect(await page.locator(".pgx").textContent()).not.toContain(text);
  await expect(page.getByRole("button", { name: "Copy password" })).toBeDisabled();
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await expect(secret(page)).toHaveText(/^\S{20}$/);
  await expect(secret(page)).not.toHaveText(text);
});
