// Checksums and value heuristics used by the detection rules. Pure functions, no I/O.

/** Luhn (mod 10) check for card numbers. `digits` must contain digits only. */
export const luhn = (digits) => {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = +digits[digits.length - 1 - i];
    if (i % 2) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return sum % 10 === 0;
};

/** IBAN mod-97 check (ISO 13616). Spaces are ignored. */
export const ibanOk = (raw) => {
  const s = raw.replace(/\s/g, "").toUpperCase();
  if (s.length < 15 || s.length > 34) return false;
  const r = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let m = 0;
  for (const ch of r) m = (m * 10 + +ch) % 97;
  return m === 1;
};

/** Shannon entropy in bits per character. */
export const entropy = (s) => {
  if (!s) return 0;
  const counts = new Map();
  for (const ch of s) counts.set(ch, (counts.get(ch) || 0) + 1);
  let e = 0;
  for (const n of counts.values()) { const p = n / s.length; e -= p * Math.log2(p); }
  return e;
};

// Whole-value placeholders only (never a prefix match, so "mytoken_realvalue" is still checked).
const PLACEHOLDER = /^(?:\$\{[^}]*\}|\$[A-Za-z_]\w*|%[A-Za-z_]\w*%|\{\{[^}]*\}\}|<[^<>]*>|\[[^[\]]*\]|\*+|x+|•+|\.{3,}|(?:your|my)[_-]?(?:api[_-]?|access[_-]?|secret[_-]?|auth[_-]?)?(?:key|token|secret|password|pass)(?:[_-]?here)?|placeholder|redacted|changeme|change[_-]?me|example|sample|dummy|password|secret|true|false|null|nil|none|undefined|required|optional|string)$/i;
const ENV_REF = /process\.env|os\.environ|getenv\(|ENV\[/;

/**
 * Does a value from a `password=` / `api_key:` style assignment look like a real secret?
 * Wants 8+ chars, not a placeholder or code reference, and enough variety: a digit or symbol plus another class
 * with entropy >= 2.5 bits/char, or 16+ mixed-case letters with entropy >= 3.5.
 */
export const looksSecret = (v) => {
  if (v.length < 8 || PLACEHOLDER.test(v) || ENV_REF.test(v)) return false;
  if (/^[\w.$]+\(.*\)$/.test(v)) return false; // getPassword()
  if (/^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)+$/.test(v)) return false; // config.db.password
  if (/^https?:\/\//i.test(v)) return false;
  const lower = /[a-z]/.test(v), upper = /[A-Z]/.test(v), digit = /\d/.test(v), sym = /[^\w.-]/.test(v);
  const classes = lower + upper + digit + sym;
  const e = entropy(v);
  if (digit || sym) return classes >= 2 && e >= 2.5;
  return v.length >= 16 && lower && upper && e >= 3.5;
};
