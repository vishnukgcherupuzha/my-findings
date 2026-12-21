// Screenshot scrubber: thin adapter from the text scrubber's `detect` to the shared Finding shape (03-design.md).
// TODO(lead): when package B's engine lands, replace the body with `export { detect } from "../detect/index.js";`
// and drop GROUPS. Callers only rely on the Finding shape, so nothing else changes.
import { detect as scrubDetect } from "../scrub/scrub.js";

/** type -> [group, severity] */
const GROUPS = {
  SECRET: ["secret", "high"], PRIVATE_KEY: ["secret", "high"], URL: ["secret", "high"],
  CARD: ["financial", "high"], IBAN: ["financial", "high"], SORT_CODE: ["financial", "medium"], ACCOUNT: ["financial", "high"],
  NI: ["personal", "high"], EMAIL: ["personal", "medium"], PHONE: ["personal", "medium"], NAME: ["personal", "medium"],
  ADDRESS: ["personal", "medium"], POSTCODE: ["personal", "low"], IP: ["network", "low"],
};

/**
 * @param {string} text
 * @param {{ custom?: string[] }} [opts]
 * @returns {{ type: string, label: string, start: number, end: number, value: string, severity: "high"|"medium"|"low", group: string }[]}
 */
export function detect(text, { custom = [] } = {}) {
  return scrubDetect(text, { custom }).map((f) => {
    const [group, severity] = GROUPS[f.type] || ["personal", "medium"];
    return { ...f, group, severity };
  });
}
