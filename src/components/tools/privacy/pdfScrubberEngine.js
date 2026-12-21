// Detection for the PDF scrubber. Thin adapter over the Text scrubber's patterns, shaped like the shared engine
// contract (src/lib/detect/, 03-design.md). When the engine lands, replace this whole file with one line:
//   export { detect, redactText, TYPES } from "../../../lib/detect/index.js";
import { detect as scrubDetect, scrub } from "../../../lib/scrub/scrub.js";

/** @type {Record<string, { label: string, group: "personal"|"financial"|"secret"|"network", severity: "high"|"medium"|"low" }>} */
export const TYPES = {
  NAME: { label: "Name", group: "personal", severity: "medium" },
  EMAIL: { label: "Email", group: "personal", severity: "medium" },
  PHONE: { label: "Phone number", group: "personal", severity: "medium" },
  ADDRESS: { label: "Address", group: "personal", severity: "medium" },
  POSTCODE: { label: "Postcode", group: "personal", severity: "low" },
  NI: { label: "National Insurance number", group: "personal", severity: "high" },
  CARD: { label: "Card number", group: "financial", severity: "high" },
  IBAN: { label: "IBAN", group: "financial", severity: "high" },
  SORT_CODE: { label: "Sort code", group: "financial", severity: "high" },
  ACCOUNT: { label: "Account number", group: "financial", severity: "high" },
  IP: { label: "IP address", group: "network", severity: "low" },
  URL: { label: "Link with a key or token", group: "secret", severity: "high" },
  SECRET: { label: "API key or secret", group: "secret", severity: "high" },
  PRIVATE_KEY: { label: "Private key", group: "secret", severity: "high" },
};

/** @returns {{ type: string, label: string, start: number, end: number, value: string, severity: string, group: string }[]} */
export function detect(text, { custom = [] } = {}) {
  return scrubDetect(text, { custom }).map((f) => ({ ...f, ...(TYPES[f.type] || { group: "personal", severity: "medium" }), label: TYPES[f.type]?.label || f.label }));
}

/** Replace findings with numbered placeholders ([EMAIL_1]) or a fixed block that doesn't give away the length. */
export function redactText(text, findings, { style = "placeholder" } = {}) {
  if (style === "placeholder") return scrub(text, findings).text;
  let out = "", last = 0;
  for (const f of [...findings].sort((a, b) => a.start - b.start)) { out += text.slice(last, f.start) + "█████"; last = f.end; }
  return out + text.slice(last);
}
