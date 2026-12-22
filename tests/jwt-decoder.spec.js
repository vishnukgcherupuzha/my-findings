// JWT decoder: contents, dates, "not verified" at all times, hostile content as plain text, clear errors and no leaks.
// Every token is built here at run time from made-up claims.
import { test, expect } from "./fixtures.js";
import { expectNothingKept, expectNoUserDataLeaves, watchConsole, watchRequests } from "./helpers.js";

const URL = "/tools/privacy/jwt-decoder";
const NOW = Date.UTC(2030, 5, 15, 12) / 1000;
const b64 = (v) => Buffer.from(typeof v === "string" ? v : JSON.stringify(v)).toString("base64url");
const token = (payload, header = { alg: "HS256", typ: "JWT" }, sig = b64("made-up signature")) => [b64(header), b64(payload), sig].join(".");
const box = (page) => page.getByLabel("Paste a JSON Web Token");
const summary = (page) => page.getByRole("region", { name: "Summary" });

test.use({ timezoneId: "Asia/Kolkata" });
test.beforeEach(async ({ page }) => { await page.clock.setFixedTime(new Date(NOW * 1000)); });

test("JWT decoder: contents, dates and status, never verified, no leaks", async ({ page }) => {
  const lines = watchConsole(page), reqs = watchRequests(page);
  await page.goto(URL);
  await expect(page.locator(".jdx-note")).toContainText("Decoding is not verifying");
  await expect(page.locator(".jdx a[href='/tools/privacy/secret-checker']")).toBeVisible();
  const t = token({ sub: "marker-sub-8841", name: "Zoë വിഷ്ണു 🔐", id: "x", iat: NOW - 7200, nbf: NOW - 7200, exp: NOW - 3600 });
  await box(page).focus();
  await page.keyboard.insertText(`Bearer ${t}`);
  await expect(page.getByRole("region", { name: "Payload" }).last()).toContainText('"name": "Zoë വിഷ്ണു 🔐"');
  await expect(page.getByRole("region", { name: "Header" }).last()).toContainText('"alg": "HS256"');
  await expect(summary(page)).toContainText("Not verified");
  await expect(summary(page)).toContainText("Expired");
  await expect(summary(page)).toContainText("1 hour ago");
  await expect(summary(page)).toContainText(/16:30:00 (GMT\+5:30|IST)/);
  await expect(summary(page)).toContainText("11:00:00 UTC");

  for (const [claims, title] of [[{ exp: NOW + 600 }, "In date"], [{ exp: NOW + 600, nbf: NOW + 60 }, "Not yet valid"], [{ sub: "x" }, "No expiry date"], [{ exp: "tomorrow" }, "Date problem"], [{ exp: NOW * 1000 }, "looks like milliseconds"], [{ iat: NOW + 9999 }, "Issued in the future"]]) {
    await box(page).fill(token(claims));
    await expect(summary(page)).toContainText(title);
    await expect(summary(page)).toContainText("Not verified");
  }
  await box(page).fill(token({ sub: "x" }, { alg: "None" }, ""));
  await expect(summary(page)).toContainText("This token has no signature");

  expectNoUserDataLeaves(page, reqs, { text: ["marker-sub-8841", t, t.split(".")[1]] });
  await expectNothingKept(page, lines, ["marker-sub-8841", t, t.split(".")[1]]);
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pagehide")));
  await expect(box(page)).toHaveValue("");
  await expect(summary(page)).toHaveCount(0);
});

test("JWT decoder: HTML and script in a token stay plain text", async ({ page }) => {
  const lines = watchConsole(page);
  await page.goto(URL);
  const evil = '<img src=x onerror="window.__pwned=1"><script>window.__pwned=1</script></pre><h1 id="evil">hi</h1>';
  await box(page).fill(token({ sub: evil, [evil]: evil, exp: evil, "\u202eabc": "x" }, { alg: evil, typ: evil }));
  await expect(page.locator(".jdx pre")).toHaveCount(2);
  await expect(page.locator(".jdx pre").last()).toContainText("<script>window.__pwned=1</script>");
  await expect(page.locator(".jdx pre").last()).toContainText("\\u202eabc");
  await expect(page.locator(".jdx pre *, #evil, .jdx img, .jdx script")).toHaveCount(0);
  expect(await page.evaluate(() => window.__pwned)).toBeUndefined();
  await expectNothingKept(page, lines, [evil]);
});

test("JWT decoder: clear errors, example and clear", async ({ page }) => {
  await page.goto(URL);
  const ok = b64({ alg: "HS256" }), alert = page.locator(".jdx [role=alert]");
  for (const [value, message] of [
    [`${ok}.key.iv.text.tag`, "encrypted token (JWE)"], ["hello", "This has 1"], [`${ok}.a*b.x`, "characters that don't belong"], [`${ok}.${b64("{nope")}.x`, "isn't valid JSON"],
    [`${ok}.${b64("[1]")}.x`, "list of named values"], [`${Buffer.from([255, 254, 253]).toString("base64url")}.${ok}.x`, "header (the first part) isn't readable text"], ["a".repeat(200_001), "too long"],
  ]) {
    await box(page).fill(value);
    await expect(alert).toContainText(message);
    await expect(summary(page)).toHaveCount(0);
    await expect(page.locator(".jdx-note")).toBeVisible();
  }
  await page.getByRole("button", { name: "Clear" }).click();
  await expect(alert).toHaveCount(0);
  await page.getByRole("button", { name: "Try an example" }).click();
  await expect(summary(page)).toContainText("Expired");
});
