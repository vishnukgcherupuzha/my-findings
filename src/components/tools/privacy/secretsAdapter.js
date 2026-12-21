// TEMPORARY adapter (package H). Implements the detectSecrets / mask / redactText contract from
// docs/tasks/2026-12-21-veilmend/03-design.md on top of the existing SECRET pattern in src/lib/scrub/scrub.js,
// until the shared engine in src/lib/detect/ lands. Switching is one line: replace this whole file with
//   export { detectSecrets, mask, redactText } from "../../../lib/detect/index.js";
// Pure functions, no I/O.
import { PATTERNS } from "../../../lib/scrub/scrub.js";

const SECRET = PATTERNS.find((p) => p.type === "SECRET");
const TOKEN_URL = PATTERNS.find((p) => p.type === "URL");

/** Rule name and severity for a SECRET match, by its prefix. Live credentials are high, test or limited ones lower. */
const RULES = [
  [/^sk-ant-/, "Anthropic API key", "high"],
  [/^sk-/, "OpenAI API key", "high"],
  [/^(?:ghp|gho|ghu|ghs|ghr)_|^github_pat_/, "GitHub token", "high"],
  [/^AKIA/, "AWS access key ID", "high"],
  [/^ASIA/, "AWS temporary access key ID", "medium"],
  [/^AIza/, "Google API key", "medium"],
  [/^xox[bpas]-/, "Slack token", "high"],
  [/^xoxr-/, "Slack refresh token", "high"],
  [/^(?:sk|rk)_live_/, "Stripe live secret key", "high"],
  [/^(?:sk|rk)_test_/, "Stripe test secret key", "medium"],
  [/^pk_/, "Stripe publishable key", "low"],
  [/^glpat-/, "GitLab personal access token", "high"],
  [/^eyJ/, "JSON Web Token", "medium"],
];
const ruleOf = (v) => RULES.find(([re]) => re.test(v)) || [null, "API key or token", "medium"];

const PEM = /-----BEGIN ((?:RSA |EC |DSA |OPENSSH |ENCRYPTED |PGP )?PRIVATE KEY(?: BLOCK)?)-----[\s\S]*?-----END \1-----/g;
// NAME=value / name: "value" where the name says it holds a secret. Only the value is flagged.
const ASSIGN = /(?<![\w-])([A-Za-z_][\w.-]*?(?:secret|token|passw(?:or)?d|pwd|api[_-]?key|apikey|access[_-]?key|private[_-]?key|client[_-]?secret|auth)[\w.-]*)["']?\s*[:=]\s*(["']?)([^\s"'`,;]{8,})\2/gi;
const PLACEHOLDER_VALUE = /^(?:<[^>]*>|\$\{[^}]*\}|\$[A-Z_]+|x{4,}|\*{4,}|(?:your|my|change|example|placeholder|redacted|dummy|todo)[\w-]*|process\.env\.\w+|os\.environ.*|null|undefined|true|false|none)$/i;

/** @returns {number[]} index where each line starts */
export function lineStarts(text) {
  const out = [0];
  for (let i = text.indexOf("\n"); i !== -1; i = text.indexOf("\n", i + 1)) out.push(i + 1);
  return out;
}
/** 1-based line and column of `index`, by binary search over lineStarts. */
export function position(starts, index) {
  let lo = 0, hi = starts.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= index) lo = mid; else hi = mid - 1; }
  return { line: lo + 1, column: index - starts[lo] + 1 };
}

/**
 * Short preview that never contains the full secret: "sk-p…9fQ2". Shorter values show less; multi-line values
 * (private keys) show only their header line.
 */
export function mask(value) {
  const v = String(value ?? "");
  if (v.includes("\n")) {
    const head = v.split("\n", 1)[0].trim();
    return /^-----BEGIN /.test(head) ? `${head} … (hidden)` : "•••• (hidden)";
  }
  const keep = v.length >= 24 ? 4 : v.length >= 14 ? 2 : 0;
  return keep ? `${v.slice(0, keep)}…${v.slice(-keep)}` : "••••";
}

/**
 * Find keys, tokens and private keys.
 * @param {string} text
 * @returns {{ type: "SECRET"|"PRIVATE_KEY", label: string, rule: string, severity: "high"|"medium"|"low", group: "secret",
 *   start: number, end: number, value: string, line: number, column: number, masked: string }[]} sorted, no overlaps
 */
export function detectSecrets(text) {
  const found = [];
  const add = (type, rule, severity, start, value, prio) =>
    found.push({ type, label: type === "PRIVATE_KEY" ? "Private key" : "API key or secret", rule, severity, group: "secret", start, end: start + value.length, value, prio });
  for (const m of text.matchAll(PEM)) {
    const kind = m[1].replace(/PRIVATE KEY(?: BLOCK)?$/, "").trim();
    add("PRIVATE_KEY", kind ? `${kind[0]}${kind.slice(1).toLowerCase()} private key`.replace(/^Rsa|^Ec|^Dsa|^Openssh|^Pgp/, (s) => s.toUpperCase()).replace("OPENSSH", "OpenSSH") : "Private key",
      kind === "ENCRYPTED" ? "medium" : "high", m.index, m[0], 0);
  }
  for (const m of text.matchAll(SECRET.re)) { const [, rule, sev] = ruleOf(m[0]); add("SECRET", rule, sev, m.index, m[0], 1); }
  for (const m of text.matchAll(TOKEN_URL.re)) {
    const v = m[0].replace(/[.,;:!?]+$/, "");
    if (TOKEN_URL.test(v)) add("SECRET", "Link with a key or token", "medium", m.index, v, 2);
  }
  for (const m of text.matchAll(ASSIGN)) {
    const v = m[3];
    if (PLACEHOLDER_VALUE.test(v) || /^\d+$/.test(v)) continue;
    const name = m[1].toLowerCase();
    add("SECRET", /passw|pwd/.test(name) ? "Password in config" : "Secret in config", /passw|pwd|secret|private/.test(name) ? "high" : "medium", m.index + m[0].lastIndexOf(v), v, 3);
  }
  found.sort((a, b) => a.prio - b.prio || a.start - b.start);
  const kept = [];
  for (const f of found) if (!kept.some((k) => f.start < k.end && k.start < f.end)) kept.push(f);
  const starts = lineStarts(text);
  return kept.sort((a, b) => a.start - b.start).map(({ prio: _p, ...f }) => ({ ...f, ...position(starts, f.start), masked: mask(f.value) }));
}

/**
 * Replace findings in `text`. "placeholder" gives [REDACTED_SECRET]; "block" gives █ of the same length (newlines kept).
 * Only `start` and `end` of each finding are used.
 */
export function redactText(text, findings, { style = "placeholder" } = {}) {
  let out = "", last = 0;
  for (const f of [...findings].sort((a, b) => a.start - b.start)) {
    if (f.start < last) continue;
    out += text.slice(last, f.start) + (style === "block" ? text.slice(f.start, f.end).replace(/[^\n]/g, "█") : `[REDACTED_${f.type || "SECRET"}]`);
    last = f.end;
  }
  return out + text.slice(last);
}
