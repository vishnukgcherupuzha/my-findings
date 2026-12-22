// Reads a JSON Web Token (RFC 7519). It decodes only: nothing here checks a signature. Everything returned is text to be
// drawn as text. Errors are codes plus the part they are about, so a message can never carry token content.

export const MAX_LENGTH = 200_000;

export class TokenError extends Error {
  /** @param {"long"|"jwe"|"parts"|"base64"|"utf8"|"json"|"object"} code @param {"header"|"payload"} [part] @param {number} [count] */
  constructor(code, part, count) { super(code); this.name = "TokenError"; this.code = code; this.part = part; this.count = count; }
}

/** Strict base64url to text. Padding and the two standard base64 characters are accepted. */
export function decodePart(s, part) {
  const b = s.replace(/=+$/, "").replace(/-/g, "+").replace(/_/g, "/");
  if (!/^[A-Za-z0-9+/]+$/.test(b) || b.length % 4 === 1) throw new TokenError("base64", part);
  const bytes = Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { throw new TokenError("utf8", part); }
}

// Characters that can reorder or hide text on screen: shown as \uXXXX. Joiners stay, since many scripts and emoji need them.
const HIDDEN = /[\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180e\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\u3164\ufe00-\ufe0e\ufeff\uffa0]|\udb40[\udc00-\udfff]/g;
const showString = (raw) => JSON.stringify(JSON.parse(raw)).replace(HIDDEN, (c) => c.replace(/[^]/g, (u) => `\\u${u.charCodeAt(0).toString(16).padStart(4, "0")}`));

/** Re-indents JSON from its own text, so long numbers aren't rounded and repeated names aren't dropped. `json` must be valid. */
export function indentJson(json) {
  let out = "", depth = 0;
  const line = () => `\n${"  ".repeat(Math.min(depth, 40))}`;
  const tokens = json.match(/"[^"\\]*(?:\\.[^"\\]*)*"|[{}[\],:]|[^\s{}[\],:"]+/g) ?? [];
  tokens.forEach((t, i) => {
    if (t === "{" || t === "[") { depth++; out += t; if (!"}]".includes(tokens[i + 1])) out += line(); }
    else if (t === "}" || t === "]") { depth--; out += "{[".includes(tokens[i - 1]) ? t : line() + t; }
    else if (t === ",") out += t + line();
    else if (t === ":") out += ": ";
    else out += t[0] === '"' ? showString(t) : t;
  });
  return out;
}

function readJson(s, part) {
  const text = decodePart(s, part);
  let data;
  try { data = JSON.parse(text); } catch { throw new TokenError("json", part); }
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new TokenError("object", part);
  return { data, text: indentJson(text) };
}

/**
 * @param {string} input a token, with or without "Bearer ", quotes or line breaks
 * @returns {{ header: { data: any, text: string }, payload: { data: any, text: string }, unsigned: boolean, algNone: boolean } | null} null when empty
 */
export function decodeJwt(input) {
  if (input.length > MAX_LENGTH) throw new TokenError("long");
  const token = input.trim().replace(/^["'`]?\s*(?:authorization\s*:\s*)?(?:bearer(?:\s+|$))?["'`]?/i, "").replace(/["'`,;\s]+$/, "").replace(/\s+/g, "");
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length === 5) throw new TokenError("jwe");
  if (parts.length !== 3) throw new TokenError("parts", undefined, parts.length);
  const header = readJson(parts[0], "header"), payload = readJson(parts[1], "payload");
  return { header, payload, unsigned: !parts[2], algNone: String(header.data.alg).toLowerCase() === "none" };
}

/** A date claim. @returns {{ ms: number } | { bad: "type"|"range"|"ms" } | null} null when the claim isn't there; "ms": looks like milliseconds */
export function readDate(v) {
  if (v === undefined) return null;
  if (typeof v !== "number" || !Number.isFinite(v)) return { bad: "type" };
  if (Math.abs(v) > 8.64e12) return { bad: "range" };
  return Math.abs(v) >= 1e11 ? { bad: "ms" } : { ms: v * 1000 };
}

/**
 * What the dates say at `now`. Never "valid": that needs the signature.
 * @returns {"expired"|"early"|"baddate"|"noexpiry"|"indate"}
 */
export function dateStatus(claims, now) {
  const exp = readDate(claims.exp), nbf = readDate(claims.nbf);
  if (exp && "ms" in exp && exp.ms <= now) return "expired";
  if (nbf && "ms" in nbf && nbf.ms > now) return "early";
  if ((exp && "bad" in exp) || (nbf && "bad" in nbf)) return "baddate";
  return exp ? "indate" : "noexpiry";
}

const UNITS = [["year", 31557600], ["month", 2629800], ["day", 86400], ["hour", 3600], ["minute", 60], ["second", 1]];
/** "in 5 minutes", "3 days ago". */
export function relative(ms, now) {
  const s = Math.round((ms - now) / 1000);
  const [unit, size] = UNITS.find(([, n]) => Math.abs(s) >= n) ?? UNITS.at(-1);
  return new Intl.RelativeTimeFormat("en-GB", { numeric: "auto" }).format(Math.trunc(s / size), /** @type {any} */ (unit));
}

/** Date and time to the second with the zone's name. @param {string} [timeZone] this device's zone when left out */
export const formatDate = (ms, timeZone) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", timeZoneName: "short", hourCycle: "h23", timeZone }).format(ms);

/** Builds an unsigned-looking sample at run time, so no token-like string sits in the source. */
export function makeSample(now = Date.now()) {
  const enc = (o) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const t = Math.floor(now / 1000);
  return [enc({ alg: "HS256", typ: "JWT" }), enc({ sub: "example-user", name: "Zoë Example", iat: t - 7200, nbf: t - 7200, exp: t - 3600 }), enc("not a real signature")].join(".");
}
