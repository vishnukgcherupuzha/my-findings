// Text scrubber: finds personal info in text, swaps it for numbered placeholders like [EMAIL_1], and swaps it back.
// Pure functions, no I/O. The mapping only ever lives in the caller's memory.

const luhn = (digits) => {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = +digits[digits.length - 1 - i];
    if (i % 2) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return sum % 10 === 0;
};

const ibanOk = (raw) => {
  const s = raw.replace(/\s/g, "").toUpperCase();
  if (s.length < 15 || s.length > 34) return false;
  const r = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let m = 0;
  for (const ch of r) m = (m * 10 + +ch) % 97;
  return m === 1;
};

const SECRET_QUERY = /[?&#](?:[\w.-]*(?:token|secret|key|sig|signature|password|passwd|pwd|auth|session|credential)[\w.-]*|code|apikey|X-Amz-[\w-]+)=[^&#\s]+/i;

/**
 * Pattern list, in priority order: when two matches overlap, the earlier type wins.
 * `test` optionally rejects a raw match; `ctx` gets the whole text and match index for context checks.
 */
export const PATTERNS = [
  {
    type: "SECRET", label: "API key or secret",
    re: /(?<![\w-])(?:sk-(?:proj-|ant-(?:api\d{2}-)?)?[A-Za-z0-9_-]{20,}|(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{22,}|(?:AKIA|ASIA)[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}|xox[abprs]-[A-Za-z0-9-]{10,}|(?:sk|pk|rk)_(?:live|test)_[0-9A-Za-z]{16,}|glpat-[A-Za-z0-9_-]{20,}|eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})(?![\w-])/g,
  },
  {
    type: "URL", label: "Link with a key or token",
    re: /\bhttps?:\/\/[^\s<>"'`)\]]+/g,
    test: (m) => SECRET_QUERY.test(m),
  },
  { type: "EMAIL", label: "Email", re: /(?<![\w.%+-])[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}(?![\w-])/g },
  {
    type: "IBAN", label: "IBAN",
    re: /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,4})?\b/g,
    test: ibanOk,
  },
  {
    type: "CARD", label: "Card number",
    re: /(?<![\d-])\d(?:[ -]?\d){12,18}(?![\d-])/g,
    test: (m) => { const d = m.replace(/\D/g, ""); return d.length >= 13 && d.length <= 19 && !/^(\d)\1+$/.test(d) && luhn(d); },
  },
  {
    type: "NI", label: "National Insurance number",
    re: /\b(?!BG|GB|KN|NK|NT|TN|ZZ)[A-CEGHJ-PR-TW-Z][A-CEGHJ-NPR-TW-Z] ?\d{2} ?\d{2} ?\d{2} ?[A-D]\b/gi,
  },
  {
    type: "SORT_CODE", label: "Sort code",
    re: /(?<![\d-])\d{2}([- ])\d{2}\1\d{2}(?![\d-])/g,
    // Dashes are clear enough. With spaces, only when "sort code" is nearby.
    test: (m, text, i) => m.includes("-") || /sort\s*code/i.test(text.slice(Math.max(0, i - 30), i)),
  },
  {
    type: "ACCOUNT", label: "Account number",
    re: /(?<!\d)\d{8}(?!\d)/g,
    // An 8-digit number on its own is too common, so only near "account"/"acc"/"a/c" or a sort code.
    test: (m, text, i) => /(?:account|acc(?:t|ount)?\.?|a\/c)(?:\s*(?:no\.?|number|#))?\s*:?\s*$/i.test(text.slice(Math.max(0, i - 30), i))
      || /\d{2}-\d{2}-\d{2}[\s,;/]*$/.test(text.slice(Math.max(0, i - 15), i)),
  },
  {
    type: "PHONE", label: "Phone number",
    re: /(?<![\w+])(?:\+\d{1,3}[\s.-]?(?:\(0\)[\s.-]?)?(?:\(\d{1,4}\)[\s.-]?)?\d{1,4}(?:[\s.-]?\d{2,4}){1,4}|0\d{2,4}[\s-]?\d{3,4}[\s-]?\d{3,4}|\(0\d{2,4}\)\s?\d{3,4}[\s-]?\d{3,4}|\(\d{3}\)\s?\d{3}[\s.-]\d{4})(?![\w-])/g,
    test: (m) => {
      const d = m.replace(/\D/g, "");
      if (m.startsWith("+")) return d.length >= 8 && d.length <= 15;
      if (m.startsWith("(") && !m.startsWith("(0")) return d.length === 10;
      return d.length === 10 || d.length === 11; // UK national: 0 + 9 or 10 digits
    },
  },
  {
    type: "IP", label: "IP address",
    re: /(?<![\w.:])(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?![\w.]*\d)|(?<![\w:])(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}(?![\w:])|(?<![\w:])(?:[0-9a-f]{1,4}:){1,6}:(?:[0-9a-f]{1,4}(?::[0-9a-f]{1,4}){0,5})?(?![\w:])/gi,
    test: (m) => !m.includes(":") || /[0-9a-f]{1,4}:.*[0-9a-f]/i.test(m) && m.split(":").length >= 3,
  },
  {
    type: "POSTCODE", label: "UK postcode",
    re: /\b(?:GIR ?0AA|[A-PR-UWYZ](?:\d[A-HJKPSTUW\d]?|[A-HK-Y]\d[ABEHMNPRV-Y\d]?) ?\d[ABD-HJLNP-UW-Z]{2})\b/g,
  },
];

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Find personal info. Returns non-overlapping matches sorted by position.
 * @param {string} text
 * @param {{ custom?: string[] }} [opts] custom words or phrases (names, company names) to hide, matched case-insensitively
 * @returns {{ type: string, label: string, start: number, end: number, value: string }[]}
 */
export function detect(text, { custom = [] } = {}) {
  const found = [];
  const words = [...new Set(custom.map((w) => w.trim()).filter(Boolean))].sort((a, b) => b.length - a.length);
  if (words.length) {
    const re = new RegExp(`(?<![\\p{L}\\p{N}@._%+-])(?:${words.map(escapeRe).join("|")})(?![\\p{L}\\p{N}@_-]|\\.[\\p{L}\\p{N}])`, "giu");
    for (const m of text.matchAll(re)) found.push({ type: "NAME", label: "Name", start: m.index, end: m.index + m[0].length, value: m[0], prio: -1 });
  }
  PATTERNS.forEach((p, prio) => {
    for (const m of text.matchAll(p.re)) {
      let v = m[0], start = m.index;
      if (p.type === "URL") v = v.replace(/[.,;:!?]+$/, ""); // trailing punctuation belongs to the sentence
      if (p.test && !p.test(v, text, start)) continue;
      found.push({ type: p.type, label: p.label, start, end: start + v.length, value: v, prio });
    }
  });
  found.sort((a, b) => a.prio - b.prio || a.start - b.start || b.end - a.end);
  const kept = [];
  for (const f of found) if (!kept.some((k) => f.start < k.end && k.start < f.end)) kept.push(f);
  return kept.sort((a, b) => a.start - b.start).map(({ prio: _p, ...rest }) => rest);
}

/**
 * Replace matches with placeholders. The same value (case-insensitive for names/emails) reuses its placeholder.
 * @param {string} text
 * @param {ReturnType<typeof detect>} matches only the ones the user wants hidden
 * @returns {{ text: string, mapping: Record<string, string>, ids: string[] }} mapping is placeholder -> original; ids[i] is the placeholder for matches[i]
 */
export function scrub(text, matches) {
  const mapping = {}, byValue = new Map(), counters = {}, ids = [];
  let out = "", last = 0;
  for (const m of [...matches].sort((a, b) => a.start - b.start)) {
    const key = `${m.type}|${/NAME|EMAIL/.test(m.type) ? m.value.toLowerCase() : m.value.replace(/[\s-]/g, "")}`;
    let ph = byValue.get(key);
    if (!ph) {
      counters[m.type] = (counters[m.type] || 0) + 1;
      ph = `[${m.type}_${counters[m.type]}]`;
      byValue.set(key, ph);
      mapping[ph] = m.value;
    }
    ids.push(ph);
    out += text.slice(last, m.start) + ph;
    last = m.end;
  }
  return { text: out + text.slice(last), mapping, ids };
}

/**
 * Put originals back into an AI reply. Tolerates the AI dropping the brackets' case or adding spaces: [ email_1 ].
 * @returns {{ text: string, restored: number, missing: string[] }}
 */
export function restore(text, mapping) {
  let restored = 0;
  const seen = new Set();
  const out = text.replace(/\[\s*([A-Za-z_]+_\d+)\s*\]/g, (whole, id) => {
    const ph = `[${id.toUpperCase()}]`;
    if (!(ph in mapping)) return whole;
    restored++; seen.add(ph);
    return mapping[ph];
  });
  return { text: out, restored, missing: Object.keys(mapping).filter((k) => !seen.has(k)) };
}
