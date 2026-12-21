// Secret checker view model. Pure, no I/O, used by the worker (and by tests).
// Guarantee: nothing this returns contains a full secret. Findings carry only a masked preview, and the display text
// has every finding swapped for its masked form, with line breaks kept so line numbers still match the original.
import { detectSecrets, mask } from "../../../lib/detect/index.js";
import { PEM_MARKER, PEM_PREVIEW, guardMask, lineStarts, position, unionOverlaps } from "./secretSafety.js";

// Fake keys only. PEM markers are built at runtime so this file never contains a key-shaped block.
const PEM = (kind) => `-----${kind} RSA PRIVATE KEY-----`;
export const SAMPLE = [
  "# .env for the demo app (fake values)",
  "APP_NAME=demo-shop",
  "AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE",
  "GITHUB_TOKEN=ghp_EXAMPLEexample0000FAKEfake1111abcdef",
  "DB_PASSWORD=\"hunter2-but-longer-and-fake\"",
  "OPENAI_API_KEY=sk-proj-FAKEexampleKEY0000notREAL1234",
  "PORT=8080",
  "",
  "// fetch(`https://api.example.com/v1/orders?api_key=FAKE0example0key0123`)",
  PEM("BEGIN"),
  "MIIEowIBAAKCAQEAfakefakefakeEXAMPLEexampleONLYnotAREALkey000000",
  "Zm9vYmFyZmFrZWtleWV4YW1wbGVvbmx5bm90cmVhbDAwMDAwMDAwMDAwMDAw",
  PEM("END"),
].join("\n");

export const MAX_BYTES = 10 * 1024 * 1024;
const CHUNK = 512 * 1024;
const OVERLAP = 16 * 1024; // longer than any key we look for (a 4096-bit PEM is about 3.3 KB)

/** True when the first bytes look like a binary file (NUL bytes or lots of control characters). */
export function looksBinary(bytes) {
  const n = Math.min(bytes.length, 8192);
  if (!n) return false;
  let odd = 0;
  for (let i = 0; i < n; i++) {
    const b = bytes[i];
    if (b === 0) return true;
    if (b < 9 || (b > 13 && b < 32 && b !== 27)) odd++;
  }
  return odd / n > 0.1;
}

/** Preview for the findings list: whatever mask() returns, but never the full value. */
export function safeMask(value) {
  const v = String(value ?? "");
  if (v.includes("\n")) { // a multi-line value: accept only the exact private key preview shape, else header marker only
    const m = mask(v);
    if (PEM_PREVIEW.test(m) && guardMask(m, v) === m) return m;
    const head = v.split("\n", 1)[0].trim();
    return PEM_MARKER.test(head) && head.startsWith("-----BEGIN ") ? `${head} … (hidden)` : "•••• (hidden)";
  }
  return guardMask(mask(v), v);
}

/**
 * What a finding looks like in the line view. Single-line values use safeMask(); multi-line ones (private keys) keep
 * only exact PEM armour lines ("-----BEGIN RSA PRIVATE KEY-----") and dot out everything else, line breaks kept.
 */
export function maskInPlace(value) {
  if (!value.includes("\n")) return safeMask(value);
  return value.split("\n").map((l) => (PEM_MARKER.test(l.trim()) ? l : l ? "•".repeat(Math.min(l.length, 12)) : l)).join("\n");
}

/**
 * Scan `text` in overlapping chunks so progress can be reported on big files.
 * @param {string} text
 * @param {(done: number, total: number) => void} [onProgress]
 * @param {(text: string) => { start: number, end: number, type: string, label: string, rule: string, severity: string }[]} [detect] the detector (tests pass a fake one)
 * @returns {{ findings: { id: number, type: string, label: string, rule: string, severity: string, line: number, column: number, endLine: number, masked: string, start: number, end: number, dStart: number, dEnd: number }[],
 *   display: string, starts: number[], lines: number }}
 *   start/end index the original text (for redaction); dStart/dEnd index `display` (for highlighting).
 */
export function scan(text, onProgress, detect = detectSecrets) {
  const raw = [];
  const total = text.length;
  // Chunks start on a line start so no match is cut at its left edge; each chunk reads OVERLAP further so a key
  // that starts near its end is still seen whole. A match belongs to the chunk it starts in.
  let from = 0;
  do {
    let to = Math.min(total, from + CHUNK);
    if (to < total) { const nl = text.indexOf("\n", to); to = nl === -1 ? total : nl + 1; }
    const chunk = text.slice(from, Math.min(total, to + OVERLAP));
    for (const f of detect(chunk)) {
      const start = from + f.start;
      if (start >= to) continue; // the next chunk owns it
      raw.push({ type: f.type, label: f.label, rule: f.rule, severity: f.severity, start, end: from + f.end });
    }
    onProgress?.(to, total);
    from = to;
  } while (from < total);
  // Whatever the detector returned: merge overlaps (also across chunks) and take values from the text itself.
  const merged = unionOverlaps(raw, text);
  const origStarts = lineStarts(text);
  let display = "", last = 0;
  const findings = merged.map((f, id) => {
    const shown = maskInPlace(f.value);
    display += text.slice(last, f.start);
    const dStart = display.length;
    display += shown;
    last = f.end;
    const p = position(origStarts, f.start);
    return { id, type: f.type, label: f.label, rule: f.rule, severity: f.severity, line: p.line, column: p.column,
      endLine: position(origStarts, Math.max(f.start, f.end - 1)).line, masked: safeMask(f.value), start: f.start, end: f.end, dStart, dEnd: dStart + shown.length };
  });
  display += text.slice(last);
  const starts = lineStarts(display);
  return { findings, display, starts, lines: starts.length };
}

/** Counts by severity. */
export function summarise(findings) {
  const c = { high: 0, medium: 0, low: 0, total: findings.length };
  for (const f of findings) c[f.severity]++;
  return c;
}

/** Name for the downloaded copy: "config.env" -> "config.redacted.env", ".env" -> ".env.redacted", pasted -> "redacted.txt". */
export function redactedName(name) {
  if (!name) return "redacted.txt";
  const dot = name.lastIndexOf(".");
  return dot > 0 ? `${name.slice(0, dot)}.redacted${name.slice(dot)}` : `${name}.redacted`;
}
