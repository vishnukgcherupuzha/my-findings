// Reads a hash someone pasted, however it was written: spaces, upper case, "sha256:" prefixes, "hash  filename" lines,
// PowerShell and certutil output. The type comes from the length. Pure functions, no worker.

export const HASH_TYPES = [
  { name: "SHA-256", hex: 64, weak: false },
  { name: "SHA-512", hex: 128, weak: false },
  { name: "SHA-1", hex: 40, weak: true },
  { name: "MD5", hex: 32, weak: true },
];
const BY_LENGTH = Object.fromEntries(HASH_TYPES.map((t) => [t.hex, t.name]));
const RANK = Object.fromEntries(HASH_TYPES.map((t, i) => [t.name, i])); // the order above, strongest useful type first
export const isWeak = (name) => HASH_TYPES.some((t) => t.name === name && t.weak);

const LABEL = /^\s*(?:sha-?(?:1|256|512)|md5)(?:\s*(?:checksum|hash|sum))?\s*[:=]?\s+|^\s*(?:sha-?(?:1|256|512)|md5)\s*[:=]\s*/i;
const OTHER = /\b(sha-?3(?:-\d+)?|keccak(?:-?\d+)?|blake[23][a-z]*(?:-?\d+)?|sha-?512\/\d+|sha-?224|sha-?384|crc-?32c?|ripemd-?\d*)\b/i;
const TOKEN = /(?<![0-9a-z])(?:[0-9a-f]{128}|[0-9a-f]{64}|[0-9a-f]{40}|[0-9a-f]{32})(?![0-9a-z])/gi;

/** Hex left after dropping a label and the separators people paste ("AB CD", "ab:cd"), or "" when other text remains. */
const squash = (s) => {
  const t = s.replace(LABEL, "").replace(/[\s:\-"'`]/g, "").replace(/^0x/i, "");
  return /^[0-9a-f]+$/i.test(t) ? t.toLowerCase() : "";
};
/** Does the line name this file, as a whole name and not the end of a longer one? */
function mentions(line, fileName) {
  if (!fileName) return false;
  const l = line.toLowerCase(), f = fileName.toLowerCase();
  for (let i = l.indexOf(f); i >= 0; i = l.indexOf(f, i + 1)) {
    const before = l[i - 1], after = l[i + f.length];
    if ((!before || /[\s*/\\(]/.test(before)) && (!after || /[\s)]/.test(after))) return true;
  }
  return false;
}

/**
 * @param {string} text what was pasted @param {string} [fileName] picks the right line from a list of hashes
 * @returns {{ state: "empty" } | { state: "bad", reason: "other"|"length"|"text", detail?: string, digits?: number }
 *   | { state: "ok", name: string, hashes: string[], listed: number, named: boolean }}
 *   hashes: every hash of that type to compare with; listed: how many hashes were pasted; named: the line names this file
 */
export function readExpected(text, fileName = "") {
  if (!text.trim()) return { state: "empty" };
  const lines = text.slice(0, 200_000).split(/\r?\n/).filter((l) => l.trim());
  let found = lines.flatMap((line) => {
    const hits = [...line.matchAll(TOKEN)].map((m) => m[0]);
    const whole = hits.length ? "" : squash(line);
    return (BY_LENGTH[whole.length] ? [whole] : hits).map((h) => ({ hex: h.toLowerCase(), name: BY_LENGTH[h.length], line, other: line.match(OTHER)?.[1] }));
  });
  if (!found.length) {
    const all = squash(lines.map((l) => l.replace(LABEL, "")).join("")); // one hash wrapped over several lines
    if (BY_LENGTH[all.length]) found = [{ hex: all, name: BY_LENGTH[all.length], line: "", other: text.match(OTHER)?.[1] }];
    else {
      const other = text.match(OTHER)?.[1] ?? { 56: "SHA-224", 96: "SHA-384" }[all.length];
      if (other) return { state: "bad", reason: "other", detail: other.toUpperCase() };
      return all.length >= 8 ? { state: "bad", reason: "length", digits: all.length } : { state: "bad", reason: "text" };
    }
  }
  const usable = found.filter((f) => !f.other);
  if (!usable.length) return { state: "bad", reason: "other", detail: found[0].other.toUpperCase() };
  const forFile = usable.filter((f) => mentions(f.line, fileName));
  const pool = forFile.length ? forFile : usable;
  const name = pool.map((f) => f.name).sort((a, b) => RANK[a] - RANK[b])[0];
  return { state: "ok", name, hashes: [...new Set(pool.filter((f) => f.name === name).map((f) => f.hex))], listed: usable.length, named: forFile.length > 0 };
}
