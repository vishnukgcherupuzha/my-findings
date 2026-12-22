// Password generator: even distribution, exact strength maths, every option, the limits, the word list and no Math.random.
import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { LENGTH, LOOKALIKES, SEPARATORS, SETS, WORDS, charSets, countPasswords, log2Big, makePassphrase, makePassword, passphraseBits, passwordBits, strength } from "../../src/lib/privacy/passwords/generate.js";
import WORD_LIST from "../../src/lib/privacy/passwords/eff-large-wordlist.js";
import { loadWords } from "../../src/lib/privacy/passwords/words.js";

const ALL = /** @type {any} */ (Object.keys(SETS));
const times = (n, f) => Array.from({ length: n }, f);
/** Chi-squared against even counts. The limit is about 6 standard deviations out, so a fair generator does not fail by chance. */
function expectEven(items, values, what) {
  const c = new Map([...values].map((v) => [v, 0]));
  for (const i of items) if (c.has(i)) c.set(i, c.get(i) + 1);
  const n = [...c.values()].reduce((a, b) => a + b, 0), e = n / c.size, df = c.size - 1;
  expect(e, `${what}: enough samples`).toBeGreaterThan(20);
  expect([...c.values()].reduce((s, x) => s + (x - e) ** 2 / e, 0), what).toBeLessThan(df + 6 * Math.sqrt(2 * df) + 12);
}

describe("passwords", () => {
  it("draws every character of a set equally often", () => {
    const text = times(4000, () => makePassword({ length: 20, sets: ALL })).join("");
    for (const n of ALL) expectEven(text, SETS[n], n);
    expectEven(times(800, () => makePassword({ length: 32, sets: ["digits"] })).join(""), SETS.digits, "digits only");
  });
  it("keeps the exact distribution of a full redraw: the first character is a digit as often as the maths says", () => {
    // Length 8 is where forcing a set in, instead of drawing again, would show the most.
    const sizes = ALL.map((n) => SETS[n].length), total = sizes.reduce((a, b) => a + b, 0), n = 30000;
    // Strings of 7 that still use the other three sets, over the whole alphabet, times the digits, over all passwords.
    const others = sizes.filter((_, i) => ALL[i] !== "digits");
    let rest = 0n;
    for (let m = 0; m < 8; m++) { let left = total, sign = 1n; others.forEach((s, i) => { if (m & (1 << i)) { left -= s; sign = -sign; } }); rest += sign * BigInt(left) ** 7n; }
    const p = Number(10n * rest) / Number(countPasswords(sizes, 8));
    const hits = times(n, () => makePassword({ length: 8, sets: ALL })).filter((s) => /^\d/.test(s)).length;
    expect(Math.abs(hits - n * p)).toBeLessThan(6 * Math.sqrt(n * p * (1 - p)));
  });
  it("uses only the chosen sets, and each at least once, for every combination", () => {
    for (let m = 1; m < 16; m++) for (const noLookalikes of [false, true]) for (const length of [LENGTH.min, 33]) {
      const sets = ALL.filter((_, i) => m & (1 << i)), chars = charSets({ length, sets, noLookalikes });
      for (const s of times(25, () => makePassword({ length, sets, noLookalikes }))) {
        expect(s).toHaveLength(length);
        expect([...s].every((c) => chars.join("").includes(c))).toBe(true);
        for (const set of chars) expect([...s].some((c) => set.includes(c))).toBe(true);
        if (noLookalikes) for (const c of LOOKALIKES) expect(s).not.toContain(c);
      }
    }
  });
  it("has sets with no repeated or shared characters", () => {
    const all = Object.values(SETS).join("");
    expect(new Set(all).size).toBe(all.length);
    expect(/[\s"'`\\<>|]/.test(all)).toBe(false);
  });
  it("accepts the shortest and longest, and refuses anything outside", () => {
    for (const length of [LENGTH.min, LENGTH.max]) expect(makePassword({ length, sets: ALL })).toHaveLength(length);
    for (const length of [LENGTH.min - 1, LENGTH.max + 1, 0, -1, 12.5, NaN]) expect(() => makePassword({ length, sets: ALL })).toThrow(RangeError);
    expect(() => makePassword({ length: 12, sets: [] })).toThrow(RangeError);
  });
});

describe("password strength", () => {
  it("counts exactly the passwords that use every set (checked by listing them all)", () => {
    const sets = ["ab", "c", "def"], chars = [...sets.join("")];
    for (const len of [3, 4, 5]) {
      let all = [""];
      for (let i = 0; i < len; i++) all = all.flatMap((s) => chars.map((c) => s + c));
      expect(countPasswords([2, 1, 3], len)).toBe(BigInt(all.filter((s) => sets.every((x) => [...s].some((c) => x.includes(c)))).length));
    }
  });
  it("matches length x log2(characters) for one set, and is a little lower when several must appear", () => {
    expect(passwordBits({ length: 20, sets: ["digits"] })).toBeCloseTo(20 * Math.log2(10), 9);
    expect(passwordBits({ length: 128, sets: ["lower"] })).toBeCloseTo(128 * Math.log2(26), 9);
    const simple = 8 * Math.log2(26 + 26 + 10 + SETS.symbols.length), real = passwordBits({ length: 8, sets: ALL });
    expect(real).toBeLessThan(simple);
    expect(real).toBeGreaterThan(simple - 1.5);
  });
  it("grows with length and drops without lookalikes", () => {
    let last = 0;
    for (let length = LENGTH.min; length <= LENGTH.max; length++) { const b = passwordBits({ length, sets: ALL }); expect(b).toBeGreaterThan(last); last = b; }
    expect(passwordBits({ length: 20, sets: ALL, noLookalikes: true })).toBeLessThan(passwordBits({ length: 20, sets: ALL }));
  });
  it("takes log2 of very large numbers", () => { for (const n of [1, 10, 53, 54, 900]) expect(log2Big(1n << BigInt(n))).toBe(n); });
  it("names the levels, and the defaults are strong", () => {
    expect([0, 49.9, 50, 74.9, 75, 99.9, 100, 800].map((b) => strength(b).name)).toEqual(["Weak", "Weak", "Fair", "Fair", "Strong", "Strong", "Very strong", "Very strong"]);
    expect(strength(passwordBits({ length: LENGTH.start, sets: ALL })).level).toBe(4);
    expect(strength(passphraseBits({ words: WORDS.start, separator: "-" })).level).toBe(3);
  });
});

describe("passphrases", () => {
  it("has the real EFF large list: 7,776 different words, unchanged and credited", async () => {
    expect(WORD_LIST).toHaveLength(7776);
    expect(new Set(WORD_LIST).size).toBe(7776);
    expect(WORD_LIST.every((w) => /^[a-z]+(-[a-z]+)?$/.test(w))).toBe(true);
    // SHA-256 of the second column of eff_large_wordlist.txt, one word per line.
    expect(createHash("sha256").update(`${WORD_LIST.join("\n")}\n`).digest("hex")).toBe("6d557f0693958fb5e650b68b5bee585eb82cf4da32965505c789e924743bc522");
    expect(readFileSync("src/lib/privacy/passwords/eff-large-wordlist.js", "utf8").slice(0, 400)).toMatch(/Electronic Frontier Foundation[\s\S]*CC BY 4\.0/);
    expect(await loadWords()).toBe(WORD_LIST);
  });
  it("can be split back into its words even without a separator: no word starts another word", () => {
    const set = new Set(WORD_LIST);
    expect(WORD_LIST.filter((w) => Array.from(w).some((_, i) => i > 0 && set.has(w.slice(0, i))))).toEqual([]);
  });
  it("draws words evenly, repeats allowed", () => {
    const small = WORD_LIST.slice(0, 40);
    expectEven(times(1500, () => makePassphrase({ words: 6, separator: " " }, small)).join(" ").split(" "), small, "small list");
    const at = new Map(WORD_LIST.map((w, i) => [w, i]));
    expectEven(times(4000, () => makePassphrase({ words: 6, separator: " " }, WORD_LIST)).join(" ").split(" ").map((w) => at.get(w) % 96), Array.from({ length: 96 }, (_, i) => i), "full list");
  });
  it("applies every separator, capitals and the number", () => {
    const list = ["alpha", "bravo", "t-shirt"];
    for (const { value } of SEPARATORS) for (const capitals of [false, true]) for (const number of [false, true]) {
      const w = capitals ? "(Alpha|Bravo|T-shirt)" : "(alpha|bravo|t-shirt)", sep = value === "none" ? "" : `[${value === "-" ? "\\-" : value}]`;
      const re = new RegExp(`^${w}\\d?(${sep}${w}\\d?){4}$`);
      for (const s of times(20, () => makePassphrase({ words: 5, separator: value, capitals, number }, list))) {
        expect(s).toMatch(re);
        expect(s.match(/\d/g)?.length ?? 0).toBe(number ? 1 : 0);
      }
    }
  });
  it("picks the digit and its place evenly", () => {
    const made = times(6000, () => makePassphrase({ words: 6, separator: " ", number: true }, ["x"]));
    expectEven(made.map((s) => s.match(/\d/)[0]), "0123456789", "digit");
    expectEven(made.map((s) => s.split(" ").findIndex((w) => /\d/.test(w))), [0, 1, 2, 3, 4, 5], "place");
  });
  it("works out strength from the words and the number only", () => {
    expect(passphraseBits({ words: 6, separator: "-" })).toBeCloseTo(77.55, 2);
    expect(passphraseBits({ words: 6, separator: "none", capitals: true })).toBe(passphraseBits({ words: 6, separator: "-" }));
    expect(passphraseBits({ words: 6, separator: "-", number: true })).toBeCloseTo(77.549 + Math.log2(60), 2);
  });
  it("accepts the fewest and most words, and refuses anything outside", () => {
    for (const words of [WORDS.min, WORDS.max]) expect(makePassphrase({ words, separator: " " }, WORD_LIST).split(" ")).toHaveLength(words);
    for (const words of [WORDS.min - 1, WORDS.max + 1, 5.5, NaN]) expect(() => makePassphrase({ words, separator: " " }, WORD_LIST)).toThrow(RangeError);
  });
});

/** Code without whole-line and trailing comments. Kept simple on purpose: when unsure it leaves text in, so it can only over-report. */
const withoutComments = (s) => s.replace(/^\s*(\/\*[\s\S]*?\*\/|\/\/.*$)/gm, "").replace(/\s\/\/ .*$/gm, "");
const BANNED = /Math\s*(\?\.|\.)\s*random|Math\s*\[|\{[^}]*\brandom\b[^}]*\}\s*=\s*Math\b/;
it("Math.random appears nowhere in the Veilmend code", () => {
  for (const bad of ["x = Math.random()", "const r = Math . random;", 'Math["random"]()', "const { random } = Math;"]) expect(BANNED.test(withoutComments(bad)), bad).toBe(true);
  expect(BANNED.test(withoutComments("// never Math.random\n/* Math.random */\nMath.floor(1)"))).toBe(false);
  const files = ["src/lib/privacy", "src/components/tools/privacy", "src/pages/tools/privacy"].flatMap((d) => readdirSync(d, { recursive: true }).map((f) => path.join(d, String(f)))).filter((f) => /\.(m?js|jsx|ts|tsx|astro)$/.test(f));
  expect(files.some((f) => f.endsWith("PasswordGenerator.jsx")) && files.some((f) => f.endsWith("random.js"))).toBe(true);
  expect(files.filter((f) => BANNED.test(withoutComments(readFileSync(f, "utf8"))))).toEqual([]);
});
