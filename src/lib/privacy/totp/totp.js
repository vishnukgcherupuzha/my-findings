// Time-based one-time codes (TOTP, RFC 6238) from a setup key or an otpauth:// link. Web Crypto does the HMAC.
// Nothing is stored; errors are codes, so a message can never carry the key.

export const ALGORITHMS = ["SHA-1", "SHA-256", "SHA-512"];
export const DEFAULTS = Object.freeze({ algorithm: "SHA-1", digits: 6, period: 30 });
export const PERIOD_MIN = 5, PERIOD_MAX = 3600;

export class SetupError extends Error {
  /** @param {"chars"|"short"|"hotp"|"migration"|"link"|"type"|"nokey"|"algorithm"|"digits"|"period"} code */
  constructor(code) { super(code); this.name = "SetupError"; this.code = code; }
}

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
/** Base32, ignoring spaces, dashes, case and padding. @returns {{ bytes: Uint8Array<ArrayBuffer>, odd: boolean }} odd: a length base32 never has, so a character is probably missing */
export function decodeBase32(text) {
  const s = text.replace(/[\s\-\u2010-\u2015\u00a0]/g, "").replace(/=+$/, "").toUpperCase();
  const out = new Uint8Array(Math.floor(s.length * 5 / 8));
  let bits = 0, value = 0, n = 0;
  for (const c of s) {
    const i = B32.indexOf(c);
    if (i < 0) throw new SetupError("chars");
    value = (value << 5 | i) & 0xfff; bits += 5;
    if (bits >= 8) { bits -= 8; out[n++] = value >> bits & 0xff; }
  }
  if (!n) throw new SetupError("short");
  return { bytes: out, odd: [1, 3, 6].includes(s.length % 8) };
}

const decodePart = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
const wholeNumber = (s) => (/^\d{1,6}$/.test(s) ? Number(s) : NaN);

/**
 * A plain setup key or an otpauth://totp link. A plain key has no `settings`: the caller keeps the ones on screen.
 * @param {string} input
 * @returns {{ bytes: Uint8Array<ArrayBuffer>, odd: boolean, issuer: string, account: string, settings?: { algorithm: string, digits: number, period: number } }}
 */
export function parseSetup(input) {
  const text = input.trim();
  if (/^otpauth-migration:/i.test(text)) throw new SetupError("migration");
  if (!/^[a-z][a-z0-9+.-]*:/i.test(text)) return { ...decodeBase32(text), issuer: "", account: "" };
  const m = /^otpauth:\/\/([^/?#]+)(?:\/([^?#]*))?(?:\?([^#]*))?/i.exec(text);
  if (!m) throw new SetupError("link");
  const type = m[1].toLowerCase();
  if (type === "hotp") throw new SetupError("hotp");
  if (type !== "totp") throw new SetupError("type");
  const q = new Map([...new URLSearchParams(m[3] ?? "")].map(([k, v]) => [k.toLowerCase(), v]));
  if (!q.get("secret")) throw new SetupError("nokey");
  const alg = (q.get("algorithm") || "SHA1").toUpperCase().replace(/^HMAC/, "").replace(/[-_]/g, "");
  const algorithm = { SHA1: "SHA-1", SHA256: "SHA-256", SHA512: "SHA-512" }[alg];
  if (!algorithm) throw new SetupError("algorithm");
  const digits = wholeNumber(q.get("digits") || "6"), period = wholeNumber(q.get("period") || "30");
  if (digits !== 6 && digits !== 8) throw new SetupError("digits");
  if (!(period >= PERIOD_MIN && period <= PERIOD_MAX)) throw new SetupError("period");
  const [first, ...rest] = decodePart(m[2] ?? "").split(":");
  return {
    ...decodeBase32(q.get("secret")),
    issuer: (q.get("issuer") || (rest.length ? first : "")).trim(), account: (rest.length ? rest.join(":") : first).trim(),
    settings: { algorithm, digits, period },
  };
}

/** The key can sign but can't be read back out of the browser. */
export const importKey = (bytes, algorithm) => crypto.subtle.importKey("raw", bytes, { name: "HMAC", hash: algorithm }, false, ["sign"]);

/** Which time step a moment falls in, and how many seconds are left of it. */
export function timeStep(ms, period) {
  const s = ms / 1000, step = Math.floor(s / period);
  return { step, left: (step + 1) * period - s };
}

/** RFC 4226 code for one step. @param {CryptoKey} key */
export async function codeFor(key, step, digits) {
  const msg = new DataView(new ArrayBuffer(8));
  msg.setUint32(0, Math.floor(step / 2 ** 32)); msg.setUint32(4, step >>> 0);
  const mac = new DataView(await crypto.subtle.sign("HMAC", key, msg.buffer));
  const n = mac.getUint32(mac.getUint8(mac.byteLength - 1) & 15) & 0x7fffffff;
  return String(n % 10 ** digits).padStart(digits, "0");
}
