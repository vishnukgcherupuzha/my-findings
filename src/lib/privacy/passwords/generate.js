// Passwords and passphrases, and how strong they are. Every choice goes through randomInt (random.js).
// Strength is worked out from how the result was made: log2 of the number of equally likely results. It is never
// guessed from the finished text, so it says nothing about a password somebody typed or changed.
import { pick, randomInt } from "../random.js";

export const LENGTH = { min: 8, max: 128, start: 20 };
export const WORDS = { min: 4, max: 12, start: 6 };
/** Characters that are easy to mix up when read or typed by hand. */
export const LOOKALIKES = "0Oo1lI";
/** Symbols most sites accept: no quotes, backslash, angle brackets, backtick, pipe or spaces. */
export const SETS = {
  upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  lower: "abcdefghijklmnopqrstuvwxyz",
  digits: "0123456789",
  symbols: "!#$%&()*+,-./:;=?@[]^_{}~",
};
/** @typedef {keyof typeof SETS} SetName */
/** @typedef {{ length: number, sets: SetName[], noLookalikes?: boolean }} PasswordOptions */
/** @typedef {{ words: number, separator: string, capitals?: boolean, number?: boolean }} PassphraseOptions */

export const SEPARATORS = [
  { value: "-", label: "Hyphen ( - )" },
  { value: " ", label: "Space" },
  { value: ".", label: "Full stop ( . )" },
  { value: "_", label: "Underscore ( _ )" },
  { value: "none", label: "None" },
];

const check = (n, { min, max }, what) => { if (!Number.isInteger(n) || n < min || n > max) throw new RangeError(`${what} must be a whole number from ${min} to ${max}`); };

/** The chosen sets as lists of characters. @param {PasswordOptions} o @returns {string[]} */
export function charSets({ sets, noLookalikes }) {
  const names = /** @type {SetName[]} */ (Object.keys(SETS)).filter((n) => sets.includes(n));
  if (!names.length) throw new RangeError("choose at least one set of characters");
  return names.map((n) => (noLookalikes ? [...SETS[n]].filter((c) => !LOOKALIKES.includes(c)).join("") : SETS[n]));
}

/**
 * A random password with at least one character from every chosen set. If a set is missing the whole password is thrown
 * away and drawn again, so every password that qualifies stays equally likely. Swapping a character in would skew it.
 * @param {PasswordOptions} o
 */
export function makePassword(o) {
  check(o.length, LENGTH, "length");
  const sets = charSets(o), all = sets.join("");
  for (;;) {
    let s = "";
    for (let i = 0; i < o.length; i++) s += pick(all);
    if (sets.every((set) => [...s].some((c) => set.includes(c)))) return s;
  }
}

/** log2 of a whole number too big for a normal one. @param {bigint} n */
export function log2Big(n) {
  const extra = Math.max(0, n.toString(2).length - 53);
  return Math.log2(Number(n >> BigInt(extra))) + extra;
}

/** How many strings of this length use every set at least once (inclusion-exclusion). @param {number[]} sizes @param {number} length */
export function countPasswords(sizes, length) {
  const all = sizes.reduce((a, b) => a + b, 0);
  let count = 0n;
  for (let mask = 0; mask < 1 << sizes.length; mask++) {
    let left = all, sign = 1n;
    sizes.forEach((n, i) => { if (mask & (1 << i)) { left -= n; sign = -sign; } });
    count += sign * BigInt(left) ** BigInt(length);
  }
  return count;
}

/** Exact strength in bits, after the "every set at least once" rule. @param {PasswordOptions} o */
export const passwordBits = (o) => log2Big(countPasswords(charSets(o).map((s) => s.length), o.length));

/**
 * Words drawn one by one, each equally likely, repeats allowed. The number, if wanted, is one digit after one random word.
 * @param {PassphraseOptions} o @param {string[]} list
 */
export function makePassphrase(o, list) {
  check(o.words, WORDS, "words");
  const words = Array.from({ length: o.words }, () => pick(list));
  const out = o.capitals ? words.map((w) => w[0].toUpperCase() + w.slice(1)) : words;
  if (o.number) { const at = randomInt(out.length); out[at] += randomInt(10); }
  return out.join(o.separator === "none" ? "" : o.separator);
}

/**
 * Capitals and the separator are fixed by the settings, so they add nothing. The number adds its 10 values times the
 * places it can go. No word in the list starts another word, so two draws can't give the same text, even unseparated.
 * @param {PassphraseOptions} o @param {number} listSize
 */
export const passphraseBits = (o, listSize = 7776) => o.words * Math.log2(listSize) + (o.number ? Math.log2(10 * o.words) : 0);

const LEVELS = [
  { from: 0, level: 1, name: "Weak", advice: "Make it longer if the site lets you." },
  { from: 50, level: 2, name: "Fair", advice: "Fine for an everyday account. Go longer for email, banking or a password manager." },
  { from: 75, level: 3, name: "Strong", advice: "Good for important accounts, a password manager or a locked file." },
  { from: 100, level: 4, name: "Very strong", advice: "More than enough for any account, password manager or locked file." },
];
/** Plain-word strength for a number of bits. @param {number} bits */
export const strength = (bits) => LEVELS.findLast((l) => bits >= l.from) ?? LEVELS[0];
