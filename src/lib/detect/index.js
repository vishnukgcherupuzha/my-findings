/**
 * Veilmend detection engine: finds personal details and secrets in plain text. Pure JS, no dependencies, no I/O,
 * runs the same in the browser and in Node. Nothing is sent anywhere; callers keep results in memory only.
 *
 * What it finds: emails; phone numbers (UK national, +international/E.164, 00-prefixed, North American, European
 * pairs); names (caller's custom list, plus low-severity cues: "Name: X", "Dear X", "Mr/Ms/Dr X", sign-off lines);
 * street addresses (UK/US "12 High Street", flats/units, PO boxes, German/Dutch/Nordic, French, Spanish/Italian/
 * Portuguese patterns); UK postcodes (full format check) and US ZIP codes (only after a state or "ZIP"); card
 * numbers (Luhn); IBANs (mod-97); UK NI numbers (HMRC prefix rules); UK sort codes and account numbers (with
 * context); dates of birth, NHS, passport and driving licence numbers and card expiry dates (after their label; UK
 * licence numbers also without one); IPv4/IPv6; links with tokens in the query; API keys and tokens for common providers; passwords in
 * links and database connection strings; generic `password=` / `api_key:` assignments with high-entropy values;
 * PEM, OpenSSH and PGP private key blocks.
 *
 * Limits (detection is never perfect, so every tool must show a review step and tell users to check the result):
 * - Names and addresses are pattern guesses. Names without a cue ("Sam said") are missed unless the caller passes
 *   them in `custom`; some capitalised phrases after a cue are flagged wrongly. Addresses without a street suffix
 *   or house number, and most non-UK/US postcodes, are missed.
 * - Phone formats vary a lot; unusual national formats may be missed and some number sequences may be flagged.
 * - Secrets: only known token formats and `key = value` style assignments are found. A bare random string with no
 *   prefix or label is not flagged. Low-entropy passwords ("password=summer") are skipped on purpose.
 * - Text only: content in images, or text a PDF splits oddly, needs the caller to extract it first.
 * - Uses Unicode-aware patterns but is tuned for English-language documents.
 *
 * Performance: every pattern is linear or bounded (no nested unbounded quantifiers); private key blocks are found
 * with indexOf. About 1 MB of text is scanned in well under a second.
 */
import { SECRET_RULES } from "./secrets.js";
import { PERSONAL_RULES } from "./personal.js";

/** @typedef {"EMAIL"|"PHONE"|"NAME"|"ADDRESS"|"POSTCODE"|"CARD"|"IBAN"|"SORT_CODE"|"ACCOUNT"|"NI"|"DOB"|"NHS"|"PASSPORT"|"LICENCE"|"EXPIRY"|"IP"|"URL"|"SECRET"|"PRIVATE_KEY"} FindingType */
/** @typedef {{ type: FindingType, label: string, start: number, end: number, value: string,
 *   severity: "high"|"medium"|"low", group: "personal"|"financial"|"secret"|"network", rule: string }} Finding */
/** @typedef {Finding & { line: number, column: number, masked: string, rule: string }} SecretFinding */

/** @type {Record<FindingType, { label: string, group: Finding["group"], severity: Finding["severity"] }>} */
export const TYPES = {
  EMAIL: { label: "Email", group: "personal", severity: "medium" },
  PHONE: { label: "Phone number", group: "personal", severity: "medium" },
  NAME: { label: "Name", group: "personal", severity: "low" },
  ADDRESS: { label: "Address", group: "personal", severity: "medium" },
  POSTCODE: { label: "Postcode", group: "personal", severity: "low" },
  NI: { label: "National Insurance number", group: "personal", severity: "high" },
  DOB: { label: "Date of birth", group: "personal", severity: "high" },
  NHS: { label: "NHS number", group: "personal", severity: "high" },
  PASSPORT: { label: "Passport number", group: "personal", severity: "high" },
  LICENCE: { label: "Driving licence number", group: "personal", severity: "high" },
  EXPIRY: { label: "Card expiry date", group: "financial", severity: "high" },
  CARD: { label: "Card number", group: "financial", severity: "high" },
  IBAN: { label: "IBAN", group: "financial", severity: "high" },
  SORT_CODE: { label: "Sort code", group: "financial", severity: "medium" },
  ACCOUNT: { label: "Account number", group: "financial", severity: "medium" },
  IP: { label: "IP address", group: "network", severity: "low" },
  URL: { label: "Link with a key or token", group: "secret", severity: "high" },
  SECRET: { label: "API key or secret", group: "secret", severity: "high" },
  PRIVATE_KEY: { label: "Private key", group: "secret", severity: "high" },
};

/** All rules in priority order: secrets first, then personal/financial/network. Each has a stable `id`. */
export const RULES = [...SECRET_RULES, ...PERSONAL_RULES];

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Run rules and keep the highest-priority match where matches overlap. Custom words beat every rule. */
function run(text, rules, custom = []) {
  const found = [];
  const words = [...new Set(custom.map((w) => String(w).trim().replace(/\s+/g, " ")).filter(Boolean))].sort((a, b) => b.length - a.length);
  if (words.length) {
    // A phrase still matches when wrapped across lines or spaced with non-breaking or repeated spaces.
    const alts = words.map((w) => w.split(/\s+/).map(escapeRe).join("[\\s\\u00A0\\u202F]+"));
    const re = new RegExp(`(?<![\\p{L}\\p{N}@._%+-])(?:${alts.join("|")})(?![\\p{L}\\p{N}@_-]|\\.[\\p{L}\\p{N}])`, "giu");
    for (const m of text.matchAll(re)) {
      found.push({ type: "NAME", label: "Name", start: m.index, end: m.index + m[0].length, value: m[0], severity: "medium", group: "personal", rule: "custom", prio: -1 });
    }
  }
  rules.forEach((r, prio) => {
    const t = TYPES[r.type];
    const add = (start, end) => found.push({ type: r.type, label: r.label, start, end, value: text.slice(start, end), severity: r.severity || t.severity, group: t.group, rule: r.id, prio });
    if (r.scan) { for (const s of r.scan(text)) add(s.start, s.end); return; }
    const re = new RegExp(r.re.source, r.re.flags); // own copy: shared rule objects keep no state
    for (let m; (m = re.exec(text));) {
      if (!m[0]) { re.lastIndex++; continue; }
      // A rule may report only a named group whose name starts with "v" (the first one that matched).
      const gk = m.indices?.groups && Object.keys(m.indices.groups).find((k) => k[0] === "v" && m.indices.groups[k]);
      const start = gk ? m.indices.groups[gk][0] : m.index;
      let v = gk ? m.groups[gk] : m[0];
      if (r.trim) v = v.replace(r.trim, "");
      if (r.extend) {
        v = r.extend(v, text, start, gk);
        if (start + v.length > re.lastIndex) re.lastIndex = start + v.length; // don't rescan an extended value
      }
      if (!v || (r.test && !r.test(v, text, start, m))) continue;
      add(start, start + v.length);
    }
  });
  found.sort((a, b) => a.prio - b.prio || a.start - b.start || b.end - a.end);
  // Higher priority wins. A lower-priority match that is fully covered is dropped; one that only partly overlaps
  // is merged into the union range under the higher-priority finding, so nothing is left half-redacted.
  const owner = new Int32Array(text.length); // kept index + 1, 0 = free
  const kept = [];
  for (const f of found) {
    const touched = new Set();
    let free = 0;
    for (let i = f.start; i < f.end; i++) { if (owner[i]) touched.add(owner[i] - 1); else free++; }
    if (!touched.size) { kept.push(f); owner.fill(kept.length, f.start, f.end); continue; }
    if (!free) continue;
    const ids = [...touched].sort((a, b) => a - b);
    const k = kept[ids[0]];
    for (const id of ids) { const o = kept[id]; k.start = Math.min(k.start, o.start); k.end = Math.max(k.end, o.end); if (id !== ids[0]) kept[id] = null; }
    k.start = Math.min(k.start, f.start); k.end = Math.max(k.end, f.end);
    k.value = text.slice(k.start, k.end);
    owner.fill(ids[0] + 1, k.start, k.end);
  }
  return kept.filter(Boolean).sort((a, b) => a.start - b.start).map(({ prio: _p, ...rest }) => rest);
}

/**
 * Find personal details and secrets.
 * @param {string} text
 * @param {{ types?: FindingType[] | Set<FindingType>, custom?: string[], heuristics?: boolean | FindingType[] }} [opts]
 *   types: only these types (default all). custom: words or phrases to flag as NAME, case-insensitive, whole words.
 *   heuristics: false skips the lower-precision name, address and US ZIP rules (default true); a list keeps them for those types only.
 * @returns {Finding[]} sorted by start, never overlapping
 */
export function detect(text, { types, custom = [], heuristics = true } = {}) {
  if (!text) return [];
  const only = types ? new Set(types) : null;
  const rules = RULES.filter((r) => (!only || only.has(r.type)) && (!r.heuristic || heuristics === true || (Array.isArray(heuristics) && heuristics.includes(r.type))));
  return run(text, rules, !only || only.has("NAME") ? custom : []);
}

/** Line starts for 1-based line/column lookups. */
function lineIndex(text) {
  const starts = [0];
  for (let i = text.indexOf("\n"); i !== -1; i = text.indexOf("\n", i + 1)) starts.push(i + 1);
  return (pos) => {
    let lo = 0, hi = starts.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= pos) lo = mid; else hi = mid - 1; }
    return { line: lo + 1, column: pos - starts[lo] + 1 };
  };
}

/**
 * Find secrets only (keys, tokens, passwords, private keys, links with tokens), with position and a masked preview.
 * `value` holds the full secret for redaction; show `masked` in any UI, never `value`.
 * @param {string} text
 * @returns {SecretFinding[]} sorted by start, never overlapping
 */
export function detectSecrets(text) {
  if (!text) return [];
  const at = lineIndex(text);
  return run(text, SECRET_RULES).map((f) => {
    const lc = at(f.start);
    return { ...f, ...lc, masked: f.type === "PRIVATE_KEY" ? privateKeyPreview(f.value) : mask(f.value) };
  });
}

/** Preview of a private key block: only the BEGIN label (never body text, even on the same line) and a line count. */
function privateKeyPreview(v) {
  const label = v.match(/^-----BEGIN ([A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?)-----/)?.[1];
  const lines = v.split(/\r?\n|\\n/).length;
  return `-----BEGIN ${label || "PRIVATE KEY"}----- … (${lines} line${lines === 1 ? "" : "s"} hidden)`;
}

/**
 * Masked preview of a secret: "sk-p…GHIJ". Shows at most 4 leading and 4 trailing characters and never more than a
 * third of the value; values under 12 characters are fully masked. Never returns the full value.
 * @param {string} value
 */
export function mask(value) {
  const s = String(value ?? "");
  if (!s) return "";
  if (/^-----BEGIN [A-Z0-9 ]*PRIVATE KEY/.test(s)) return privateKeyPreview(s);
  if (s.length < 12) return "•".repeat(8);
  const keep = Math.min(4, Math.floor(s.length / 6));
  return `${s.slice(0, keep)}…${s.slice(-keep)}`;
}

// Names and emails: case-insensitive, any run of whitespace counts as one space (wrapped and unwrapped share a tag).
const valueKey = (m) => `${m.type}|${/NAME|EMAIL/.test(m.type) ? m.value.toLowerCase().replace(/[\s\u00A0\u202F]+/g, " ") : m.value.replace(/[\s-]/g, "")}`;

/** Sort findings and merge any that overlap into one union range (over-redact rather than leave a part showing). */
const clean = (text, findings) => {
  const out = [];
  for (const f of [...findings].sort((a, b) => a.start - b.start || b.end - a.end)) {
    const last = out[out.length - 1];
    if (last && f.start < last.end) {
      if (f.end > last.end) { last.end = f.end; last.value = text.slice(last.start, last.end); }
    } else out.push({ ...f });
  }
  return out;
};

/**
 * Replace findings with numbered placeholders like [EMAIL_1]. The same value (case-insensitive for names and
 * emails, ignoring spaces and dashes otherwise) reuses its placeholder.
 * @param {string} text
 * @param {Pick<Finding, "type"|"start"|"end"|"value">[]} findings only the ones to hide
 * @returns {{ text: string, mapping: Record<string, string>, ids: string[] }} mapping: placeholder -> original;
 *   ids[i] is the placeholder for the i-th finding in start order
 */
export function placeholders(text, findings) {
  const mapping = {}, byValue = new Map(), counters = {}, ids = [];
  let out = "", last = 0;
  for (const m of clean(text, findings)) {
    const key = valueKey(m);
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
 * Put originals back into text that contains placeholders (e.g. an AI reply). Tolerates case changes and spaces
 * inside the brackets: [ email_1 ].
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

/**
 * Redact findings in text.
 * "placeholder": numbered tags like [EMAIL_1], the same value always gets the same tag.
 * "block": █ for every character (line breaks kept, so line numbers and layout stay the same).
 * @param {string} text
 * @param {Pick<Finding, "type"|"start"|"end"|"value">[]} findings
 * @param {{ style?: "placeholder"|"block" }} [opts]
 * @returns {string}
 */
export function redactText(text, findings, { style = "placeholder" } = {}) {
  if (style !== "block") return placeholders(text, findings).text;
  let out = "", last = 0;
  for (const f of clean(text, findings)) {
    out += text.slice(last, f.start) + text.slice(f.start, f.end).replace(/[^\r\n]/g, "█");
    last = f.end;
  }
  return out + text.slice(last);
}
