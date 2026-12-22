// Encrypt a file: what kind of file was opened, names, size limits and password advice. No DOM, so Node tests can use it.

export const MIN_PASSWORD = 8, GOOD_PASSWORD = 16;
const MAGIC = "age-encryption.org/v1", ARMOR = "-----BEGIN AGE ENCRYPTED FILE-----";

/**
 * Looks at the first bytes only.
 * - "plain": not an age file. "locked": an age file opened with a password.
 * - "key": an age file locked for a key. "armor": age's text form. "costly": asks for more work than we allow.
 * @param {Blob} file @returns {Promise<{ kind: "plain"|"locked"|"key"|"armor"|"costly" }>}
 */
export async function peek(file) {
  const head = new TextDecoder("latin1").decode(await file.slice(0, 1024).arrayBuffer());
  if (head.startsWith(ARMOR)) return { kind: "armor" };
  if (!head.startsWith(`${MAGIC}\n`)) return { kind: "plain" };
  const m = head.slice(MAGIC.length + 1).match(/^-> scrypt \S+ (\d+)\n/);
  if (!m) return { kind: "key" };
  return { kind: Number(m[1]) > 20 ? "costly" : "locked" };
}

export const lockedName = (name) => `${name}.age`;
/** The name inside "report.pdf.age"; other names get a clear suffix so nothing is confused with the locked file. */
export const openedName = (name) => (/.\.age$/i.test(name) ? name.slice(0, -4) : `${name}.unlocked`);

const MB = 1024 * 1024;
/** Largest file each browser handled in our own tests, both ways (see handoff/B.md). Phones are untested, so lower. */
export const LIMITS = { chromium: 2047 * MB, firefox: 2047 * MB, webkit: 2047 * MB, phone: 200 * MB };
export function limitFor(ua, touchMac = false) {
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua) || touchMac) return LIMITS.phone;
  if (/Firefox\//.test(ua)) return LIMITS.firefox;
  if (/Chrome\/|Chromium\//.test(ua)) return LIMITS.chromium;
  return LIMITS.webkit;
}

// The ones every guessing program tries first, without the numbers and symbols people add to them.
const COMMON = new Set(("password passwort pass passcode qwerty azerty letmein welcome admin administrator iloveyou monkey dragon football baseball sunshine princess superman batman " +
  "trustno starwars whatever shadow master michael charlie liverpool arsenal chelsea everton rangers celtic tottenham secret changeme login access hello freedom computer internet google samsung").split(" "));
const ROWS = ["abcdefghijklmnopqrstuvwxyz", "qwertyuiopasdfghjklzxcvbnm", "1234567890", "1qaz2wsx3edc4rfv5tgb6yhn7ujm8ik9ol0p"];
/** Only what is certain to be guessed: common words, repeats and keyboard or number runs. @param {string} pw */
export function easyToGuess(pw) {
  const s = pw.toLowerCase(), back = [...s].reverse().join("");
  if (new Set(s).size <= 3 || /^(.{1,8}?)\1+$/.test(s)) return true;
  if (ROWS.some((r) => { const loop = r.repeat(Math.ceil(s.length / r.length) + 1); return loop.includes(s) || loop.includes(back); })) return true;
  const word = s.replace(/[^a-z]+$/, "").replace(/^[^a-z@$]+/, "");
  const plain = word.replace(/[@4]/g, "a").replace(/3/g, "e").replace(/[1!]/g, "i").replace(/0/g, "o").replace(/[$5]/g, "s");
  return COMMON.has(word) || COMMON.has(plain);
}

/** Plain advice from the length, after refusing the ones that are certain to be guessed. We don't score passwords people make up: a score would be a guess. */
export function passwordAdvice(pw) {
  const n = [...pw].length;
  if (!n) return null;
  if (n < MIN_PASSWORD) return { ok: false, text: `Too short. Use at least ${MIN_PASSWORD} characters.` };
  if (easyToGuess(pw)) return { ok: false, text: "Too easy to guess. Guessing programs try common words, repeats and runs like 1234 first." };
  if (n < GOOD_PASSWORD) return { ok: true, text: `Allowed, but short. Anyone with the file can keep guessing, so ${GOOD_PASSWORD} or more characters is much better.` };
  return { ok: true, text: "Good length. Make sure it isn't a quote, a name or a password you use elsewhere." };
}
