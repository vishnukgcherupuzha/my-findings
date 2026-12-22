// RFC 6238 appendix B vectors, RFC 4648 base32 vectors and the setup link rules. The keys are the RFCs' own test keys.
import { describe, expect, it } from "vitest";
import { codeFor, decodeBase32, importKey, parseSetup, timeStep } from "../../src/lib/privacy/totp/totp.js";

const seed = (n) => new TextEncoder().encode("1234567890".repeat(7).slice(0, n));
const text = (b) => new TextDecoder().decode(b);
const codeOf = (f) => { try { f(); } catch (e) { return e.code; } return "none"; };
const KEY = ["JBSW", "Y3DP", "EHPK", "3PXP"].join(""); // "Hello!" + DE AD BE EF, the usual documentation key
const link = (rest, type = "totp") => `otpauth://${type}/Example:me%40example.com?${rest}`;

describe("codeFor", () => {
  const TIMES = [59, 1111111109, 1111111111, 1234567890, 2000000000, 20000000000];
  const VECTORS = {
    "SHA-1": [20, "94287082 07081804 14050471 89005924 69279037 65353130"],
    "SHA-256": [32, "46119246 68084774 67062674 91819424 90698825 77737706"],
    "SHA-512": [64, "90693936 25091201 99943326 93441116 38618901 47863826"],
  };
  for (const [alg, [len, codes]] of Object.entries(VECTORS)) it(`matches RFC 6238 for ${alg}`, async () => {
    const key = await importKey(seed(len), alg);
    expect(key.extractable).toBe(false);
    for (const [i, code] of codes.split(" ").entries()) {
      const { step } = timeStep(TIMES[i] * 1000, 30);
      expect(await codeFor(key, step, 8)).toBe(code);
      expect(await codeFor(key, step, 6)).toBe(code.slice(2));
    }
  });
  it("handles steps above 32 bits", async () => { expect(await codeFor(await importKey(seed(20), "SHA-1"), 2 ** 33 + 1, 6)).toMatch(/^\d{6}$/); });
});

it("timeStep changes exactly on the boundary", () => {
  expect(timeStep(29_999, 30).step).toBe(0);
  expect(timeStep(30_000, 30)).toEqual({ step: 1, left: 30 });
  expect(timeStep(75_000, 60)).toEqual({ step: 1, left: 45 });
});

describe("decodeBase32", () => {
  it("matches RFC 4648", () => {
    for (const [b, t] of [["MY======", "f"], ["MZXQ====", "fo"], ["MZXW6===", "foo"], ["MZXW6YQ=", "foob"], ["MZXW6YTB", "fooba"], ["MZXW6YTBOI======", "foobar"]]) expect(text(decodeBase32(b).bytes)).toBe(t);
  });
  it("ignores spaces, dashes and case", () => { expect(text(decodeBase32(" mzxw 6ytb-oi\n").bytes)).toBe("foobar"); });
  it("flags odd lengths and rejects other characters", () => {
    expect(decodeBase32("MZXW6Y").odd).toBe(true); expect(decodeBase32("MZXW6YQ").odd).toBe(false);
    for (const s of ["MZXW0", "MZXW1", "MZXW8", "MZ=XW", "ключ", "MZXW6!"]) expect(codeOf(() => decodeBase32(s)), s).toBe("chars");
    for (const s of ["", "A", "===="]) expect(codeOf(() => decodeBase32(s)), s).toBe("short");
  });
});

describe("parseSetup", () => {
  it("reads a link's key, names and settings", () => {
    expect(parseSetup(` ${link(`secret=${KEY.toLowerCase()}&issuer=Example+Shop&algorithm=SHA256&digits=8&period=60`)} `))
      .toMatchObject({ issuer: "Example Shop", account: "me@example.com", settings: { algorithm: "SHA-256", digits: 8, period: 60 }, odd: false });
    expect(parseSetup(`OTPAUTH://TOTP/just-me?SECRET=${KEY}`)).toMatchObject({ issuer: "", account: "just-me", settings: { algorithm: "SHA-1", digits: 6, period: 30 } });
    expect(parseSetup(link(`secret=${KEY}&algorithm=HmacSHA512`)).settings.algorithm).toBe("SHA-512");
    expect(parseSetup(`otpauth://totp/%E0%A4%A?secret=${KEY}`).account).toBe("%E0%A4%A"); // broken escape: shown as it is
    expect(parseSetup(KEY).settings).toBeUndefined();
  });
  it("rejects what it can't do, with a reason", () => {
    for (const [s, code] of [
      [link(`secret=${KEY}&counter=1`, "hotp"), "hotp"], ["otpauth-migration://offline?data=AAAA", "migration"], [link(`secret=${KEY}`, "steam"), "type"],
      [link("issuer=x"), "nokey"], [link(`secret=${KEY}&algorithm=MD5`), "algorithm"], [link(`secret=${KEY}&digits=7`), "digits"], [link(`secret=${KEY}&digits=6.5`), "digits"],
      [link(`secret=${KEY}&period=0`), "period"], [link(`secret=${KEY}&period=99999`), "period"], [link("secret=not+base32!"), "chars"], ["https://example.com/", "link"], ["otpauth:totp", "link"],
    ]) expect(codeOf(() => parseSetup(s)), s).toBe(code);
  });
});
