// Text scrubber: finds personal info in text, swaps it for numbered placeholders like [EMAIL_1], and swaps it back.
// Pure functions, no I/O. The mapping only ever lives in the caller's memory.
// The patterns live in the shared detection engine (src/lib/detect); this module keeps the scrubber's original API
// and scope: no name or ZIP guesses, only the caller's own words count as names.
import { detect as detectAll, placeholders, restore, RULES, TYPES } from "../detect/index.js";

const SCRUB_TYPES = ["SECRET", "PRIVATE_KEY", "URL", "EMAIL", "IBAN", "CARD", "NI", "DOB", "NHS", "PASSPORT", "LICENCE", "EXPIRY", "SORT_CODE", "ACCOUNT", "PHONE", "IP", "POSTCODE", "ADDRESS"];
const GUESSES = ["ADDRESS"]; // the only lower-precision rules the scrubber uses

/** Pattern list used by the scrubber, in priority order: when two matches overlap, the earlier one wins. */
export const PATTERNS = RULES.filter((r) => SCRUB_TYPES.includes(r.type) && (!r.heuristic || GUESSES.includes(r.type)));

/**
 * Find personal info. Returns non-overlapping matches sorted by position.
 * @param {string} text
 * @param {{ custom?: string[] }} [opts] custom words or phrases (names, company names) to hide, matched case-insensitively
 * @returns {{ type: string, label: string, start: number, end: number, value: string }[]}
 */
export function detect(text, { custom = [] } = {}) {
  return detectAll(text, { custom, types: [...SCRUB_TYPES, "NAME"], heuristics: GUESSES })
    // Keep the scrubber's original shape and its single "API key or secret" label.
    .map(({ type, label, start, end, value }) => ({ type, label: type === "SECRET" ? TYPES.SECRET.label : label, start, end, value }));
}

/**
 * Replace matches with placeholders. The same value (case-insensitive for names/emails) reuses its placeholder.
 * @param {string} text
 * @param {ReturnType<typeof detect>} matches only the ones the user wants hidden
 * @returns {{ text: string, mapping: Record<string, string>, ids: string[] }} mapping is placeholder -> original; ids[i] is the placeholder for matches[i]
 */
export const scrub = placeholders;

/** Put originals back into an AI reply. Tolerates the AI dropping the brackets' case or adding spaces: [ email_1 ]. */
export { restore };
