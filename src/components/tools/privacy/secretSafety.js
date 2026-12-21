// Secret checker safety guarantees, applied whatever detector produced the findings (temporary adapter or the
// shared engine): overlapping findings become one finding covering their union (over-redact rather than leak a
// tail), and previews never contain the full value. Pure functions.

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

/** Exact PEM armour line, e.g. "-----BEGIN RSA PRIVATE KEY-----". Anything else on the line is key material. */
export const PEM_MARKER = /^-----(?:BEGIN|END) [A-Z0-9 ]+-----$/;
const SEV_RANK = { high: 3, medium: 2, low: 1 };

/**
 * Merge findings that overlap (or touch) into their union. The merged finding keeps the most severe metadata,
 * PRIVATE_KEY over SECRET, and gets `value` = text.slice(start, end) when `text` is given.
 * @template {{ start: number, end: number, severity?: string, type?: string }} F
 * @param {F[]} findings
 * @param {string} [text]
 * @returns {F[]} sorted by start, no overlaps
 */
export function unionOverlaps(findings, text) {
  const sorted = findings.filter((f) => f.end > f.start).sort((a, b) => a.start - b.start || b.end - a.end);
  const out = [];
  for (const f of sorted) {
    const last = out[out.length - 1];
    if (last && f.start < last.end) {
      const winner = (f.type === "PRIVATE_KEY" && last.type !== "PRIVATE_KEY") || (SEV_RANK[f.severity] || 0) > (SEV_RANK[last.severity] || 0) ? f : last;
      const merged = { ...winner, start: last.start, end: Math.max(last.end, f.end) };
      if (text != null) merged.value = text.slice(merged.start, merged.end);
      out[out.length - 1] = merged;
    } else out.push(text != null ? { ...f, value: text.slice(f.start, f.end) } : { ...f });
  }
  return out;
}

/** A detector's private key preview we accept as is: "-----BEGIN RSA PRIVATE KEY----- … (27 lines hidden)". */
export const PEM_PREVIEW = /^-----BEGIN [A-Z0-9 ]+----- … \(\d+ lines? hidden\)$/;

/** Use `masked` only if it really hides `value`: never the whole value, never a whole line of a multi-line value. */
export function guardMask(masked, value) {
  const m = String(masked ?? ""), v = String(value ?? "");
  if (!v) return m || "••••";
  const pieces = v.includes("\n") ? v.split("\n").map((l) => l.trim()).filter((l) => l.length >= 4 && !PEM_MARKER.test(l)) : [v];
  return !m || pieces.some((p) => m.includes(p)) ? "••••" : m;
}
