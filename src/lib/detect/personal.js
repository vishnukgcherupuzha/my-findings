// Personal, financial and network rules, in priority order (after the secret rules).
// `heuristic: true` marks lower-precision rules (name cues, street addresses, US ZIP); detect() skips them with
// { heuristics: false }, or keeps only some types with a list. The Text scrubber keeps addresses only.
import { luhn, ibanOk } from "./validators.js";

// ---- Names -------------------------------------------------------------------------------------------------
// One capitalised word ("Jane", "McDonald", "O'Brien", "Ana-María"), then up to two more, with optional initials.
const WORD = "\\p{Lu}(?:\\p{Ll}|['’]\\p{Lu})[\\p{L}'’-]{0,30}";
const NAME = `${WORD}(?:[ \\t]+(?:\\p{Lu}\\.[ \\t]+)?${WORD}){0,2}`;
// Capitalised words that follow the same cues but are not names.
const NOT_NAMES = new Set(("Sir Sirs Madam Madame Mr Mrs Ms Miss Mx Dr Prof Team All Everyone Everybody There Customer Customers "
  + "Colleague Colleagues Friend Friends Folks Guys World Valued Hiring Manager Support Admin Recruiter Member Members Parent Parents "
  + "Student Students Applicant Applicants Reader Readers Partner Partners User Users Client Clients Patient Patients Doctor Staff "
  + "Committee Board Council Department Services Service Sales Accounts Account Billing Customer Human Resources Thanks Thank Regards "
  + "Best Cheers The This That These Those Our Your My His Her Their We You They It Unknown Name Not Applicable None Yes No Today "
  + "Tomorrow Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April May June July August "
  + "September October November December Subject Re Fwd Morning Afternoon Evening Again").split(" "));
const realName = (v) => !v.split(/[ \t]+/).some((w) => NOT_NAMES.has(w.replace(/\.$/, "")));
const ci = (w) => `(?:${w}|${w.toUpperCase()}|${w[0].toLowerCase()}${w.slice(1)})`;
const LABELS = ["Name", "Full name", "First name", "Last name", "Surname", "Forename", "Customer", "Client", "Patient", "Employee",
  "Contact", "Attn", "Attention", "Signed", "Signature", "Account holder", "Account name", "Cardholder", "Card holder", "Applicant",
  "Tenant", "Landlord", "Beneficiary", "Payee", "From", "To", "Cc", "Recipient", "Sender", "Author", "Witness", "Guarantor",
  "Next of kin", "Emergency contact", "Passenger", "Guest", "Student", "Candidate"].map((l) => ci(l).replace(/ /g, "[ \\t]"));
const SIGN_OFFS = "(?:Best regards|Kind regards|Warm regards|Regards|Many thanks|Thanks|Thank you|Best wishes|Best|Cheers|Sincerely|Yours sincerely|Yours faithfully|Yours truly|Respectfully|All the best)";

// ---- Addresses ---------------------------------------------------------------------------------------------
const STREET = "Street|St|Road|Rd|Avenue|Ave|Lane|Ln|Drive|Dr|Close|Cl|Court|Ct|Crescent|Cres|Place|Pl|Square|Sq|Terrace|Gardens|Gdns|Grove|Gr|Way|Walk|Hill|Row|Mews|Park|Parade|Boulevard|Blvd|Highway|Hwy|Parkway|Pkwy|Circle|Cir|Wharf|Green|View|Rise|Vale|Broadway";
// Words in a street name. A full stop usually ends the sentence, so only these may carry one: initials ("J.F."), short titles,
// a leading "St." or "Dr.", and "St." before another name ("Upper St. Martin's Lane") unless a new sentence clearly starts.
const STARTS = "The|This|That|These|Those|There|My|Our|Your|His|Her|Their|Its?|In|On|At|If|We|You|He|She|They|I|Please|And|But|When";
const AWORD = "(?:(?:\\p{Lu}\\.){1,4}|(?:Jr|Sr|Gen|Rev|Wm|Ste|Mt|Ft|Col|Capt|Sgt|Lt)\\."
  + `|St\\.(?=[ \\t]+(?!(?:${STARTS})\\b)\\p{Lu}[\\p{L}'’-]*[ \\t]+\\p{Lu})|\\p{Lu}[\\p{L}'’-]{0,30})`;
const ALEAD = "(?:(?:St|Dr|Mt|Ft)\\.[ \\t]+)?";
const UNIT = "(?:Flat|Apartment|Apt|Unit|Suite|Ste|Room)\\.?[ \\t]*\\d{1,4}[A-Za-z]?";
const US_STATES = "AL|AK|AZ|AR|CA|CO|CT|DE|DC|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|PR";

// ---- Labelled details ----------------------------------------------------------------------------------------
// Dates, NHS and passport numbers look like ordinary numbers, so they only count right after their label.
// AFTER is what may stand between the two: "number", "(DD/MM/YYYY)", "is", ":" and one line break. All bounded.
const GAP = "[ \\t]{0,3}";
const AFTER = `(?:${GAP}(?:number|num|no\\.?|#))?(?:${GAP}\\([^()\\n]{1,20}\\))?(?:${GAP}(?:is|was|on))?${GAP}[:=–-]?${GAP}(?:\\r?\\n${GAP})?`;
const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]{0,6}\\.?";
const DAY = "\\d{1,2}(?:st|nd|rd|th)?";
const DATE = `(?:\\d{4}[/.-]\\d{1,2}[/.-]\\d{1,2}|\\d{1,2} ?[/. -] ?\\d{1,2} ?[/. -] ?(?:\\d{4}|\\d{2})|${DAY}[ /-](?:of )?${MONTH},?[ /-](?:\\d{4}|\\d{2})|${MONTH} ${DAY},? \\d{4})(?!\\d)`;
const digits = (v) => v.replace(/\D/g, "").length;

/** Rules in priority order. */
export const PERSONAL_RULES = [
  { id: "email", type: "EMAIL", label: "Email", re: /(?<![\w.%+-])[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}(?![\w-])/g },
  { id: "dob", type: "DOB", label: "Date of birth", re: new RegExp(`(?<![\\p{L}\\d])(?:d\\.?o\\.?b\\.?|date of birth|birth ?date|born)${AFTER}(?<v>${DATE})`, "dgiu") },
  { id: "nhs", type: "NHS", label: "NHS number", re: new RegExp(`\\bNHS${AFTER}(?<v>\\d{3}[ -]?\\d{3}[ -]?\\d{4})(?!\\d)`, "dgi") },
  {
    id: "passport", type: "PASSPORT", label: "Passport number",
    re: new RegExp(`\\bpassport${AFTER}(?<v>[A-Z0-9]{6,9}|\\d{2,3}(?: \\d{2,4}){2,3})(?![A-Z0-9])`, "dgi"),
    test: (v) => digits(v) >= 6,
  },
  // UK format, clear enough without a label: 5 of the surname, birth date (month + 50 for women), initials, check characters.
  { id: "uk-licence", type: "LICENCE", label: "Driving licence number", re: /\b[A-Z9]{5} ?\d[0156]\d[0-3]\d\d ?[A-Z9]{2} ?[A-Z0-9][A-Z]{2}(?: ?\d{2})?\b/g },
  {
    id: "licence", type: "LICENCE", label: "Driving licence number",
    re: new RegExp(`\\b(?:(?:driving|driver['’]?s?) (?:licen[cs]e|permit)|licen[cs]e (?=no\\b|number|#))${AFTER}(?<v>[A-Z0-9][A-Z0-9-]{3,18}[A-Z0-9])(?![A-Z0-9])`, "dgi"),
    test: (v) => digits(v) >= 4,
  },
  {
    // Month and year only: a full date after "expires" is rarely a card.
    id: "card-expiry", type: "EXPIRY", label: "Card expiry date",
    re: new RegExp(`\\b(?:expir(?:y|es|ed|ation)|exp\\.?|valid (?:to|thru|through|until|till))(?: date)?${AFTER}(?<v>(?:0?[1-9]|1[0-2]) ?[/-] ?(?:20\\d{2}|\\d{2}))(?![\\d/-])`, "dgi"),
  },
  { id: "iban", type: "IBAN", label: "IBAN", re: /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,4})?\b/g, test: ibanOk },
  {
    id: "card", type: "CARD", label: "Card number",
    re: /(?<![\d-])\d(?:[ -]?\d){12,18}(?![\d-])/g,
    test: (m) => { const d = m.replace(/\D/g, ""); return d.length >= 13 && d.length <= 19 && !/^(\d)\1+$/.test(d) && luhn(d); },
  },
  {
    // HMRC rules: first letter not D F I Q U V, second not D F I O Q U V, prefixes BG GB KN NK NT TN ZZ never issued,
    // suffix A-D. So the often-quoted example "QQ 12 34 56 C" is (correctly) not matched.
    id: "uk-ni", type: "NI", label: "National Insurance number",
    re: /\b(?!BG|GB|KN|NK|NT|TN|ZZ)[A-CEGHJ-PR-TW-Z][A-CEGHJ-NPR-TW-Z] ?\d{2} ?\d{2} ?\d{2} ?[A-D]\b/gi,
  },
  {
    id: "uk-sort-code", type: "SORT_CODE", label: "Sort code",
    re: /(?<![\d-])\d{2}([- ])\d{2}\1\d{2}(?![\d-])/g,
    // Dashes are clear enough. With spaces, only when "sort code" is nearby.
    test: (m, text, i) => m.includes("-") || /sort\s*code/i.test(text.slice(Math.max(0, i - 30), i)),
  },
  {
    id: "uk-account", type: "ACCOUNT", label: "Account number",
    re: /(?<!\d)\d{8}(?!\d)/g,
    // An 8-digit number on its own is too common, so only near "account"/"acc"/"a/c" or a sort code.
    test: (m, text, i) => /(?:account|acc(?:t|ount)?\.?|a\/c)(?:\s*(?:no\.?|number|#))?\s*:?\s*$/i.test(text.slice(Math.max(0, i - 30), i))
      || /\d{2}-\d{2}-\d{2}[\s,;/]*$/.test(text.slice(Math.max(0, i - 15), i)),
  },
  {
    // +international (E.164 with separators), UK national 0..., (0xx) and US (xxx) forms.
    id: "phone", type: "PHONE", label: "Phone number",
    re: /(?<![\w+])(?:\+\d{1,3}[\s.-]?(?:\(0\)[\s.-]?)?(?:\(\d{1,4}\)[\s.-]?)?\d{1,4}(?:[\s.-]?\d{2,4}){1,4}|0\d{2,4}[\s-]?\d{3,4}[\s-]?\d{3,4}|\(0\d{2,4}\)\s?\d{3,4}[\s-]?\d{3,4}|\(\d{3}\)\s?\d{3}[\s.-]\d{4})(?![\w-])/g,
    test: (m) => {
      const d = m.replace(/\D/g, "");
      if (m.startsWith("+")) return d.length >= 8 && d.length <= 15;
      if (m.startsWith("(") && !m.startsWith("(0")) return d.length === 10;
      return d.length === 10 || d.length === 11; // UK national: 0 + 9 or 10 digits
    },
  },
  // International call prefix: 00 44 7700 900123.
  { id: "phone-00", type: "PHONE", label: "Phone number", re: /(?<![\w+.-])00[ .-]?[1-9]\d{0,2}(?:[ .-]?\d{2,4}){2,5}(?![\w.-])/g, test: (m) => { const n = m.replace(/\D/g, "").length; return n >= 10 && n <= 17; } },
  // North American 415-555-2671 / 415.555.2671 (same separator twice).
  { id: "phone-nanp", type: "PHONE", label: "Phone number", re: /(?<![\w+.-])(?:1[ .-])?[2-9]\d{2}([.-])[2-9]\d{2}\1\d{4}(?![\w.-])/g },
  // European pairs: 01 42 68 53 00, 06.12.34.56.78.
  { id: "phone-pairs", type: "PHONE", label: "Phone number", re: /(?<![\w+.-])0[1-9]([ .-]?)\d{2}(?:\1\d{2}){3}(?![\w.-])/g },
  {
    id: "ip", type: "IP", label: "IP address",
    re: /(?<![\w.:])(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?![\w.]*\d)|(?<![\w:])(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}(?![\w:])|(?<![\w:])(?:[0-9a-f]{1,4}:){1,6}:(?:[0-9a-f]{1,4}(?::[0-9a-f]{1,4}){0,5})?(?![\w:])/gi,
    test: (m) => !m.includes(":") || /[0-9a-f]{1,4}:.*[0-9a-f]/i.test(m) && m.split(":").length >= 3,
  },
  {
    id: "uk-postcode", type: "POSTCODE", label: "UK postcode",
    re: /\b(?:GIR ?0AA|[A-PR-UWYZ](?:\d[A-HJKPSTUW\d]?|[A-HK-Y]\d[ABEHMNPRV-Y\d]?) ?\d[ABD-HJLNP-UW-Z]{2})\b/g,
  },
  // ---- heuristic rules (medium/low confidence) ----
  {
    id: "us-zip", type: "POSTCODE", label: "ZIP code", severity: "low", heuristic: true,
    // Only with context: after a state abbreviation that follows a comma or a town name, or after "ZIP".
    re: new RegExp(`(?:(?<=[,\\p{Ll}][ \\t]{0,2})(?:${US_STATES})[ \\t]+|\\b(?:ZIP|Zip|zip)(?:[ \\t]?[Cc]ode)?[ \\t]*:?[ \\t]*)(?<v>\\d{5}(?:-\\d{4})?)(?![\\d-])`, "dgu"),
  },
  {
    id: "street-address", type: "ADDRESS", label: "Street address", heuristic: true,
    // 12 High Street, Flat 3, 10 Downing Street, 1600 Pennsylvania Avenue NW, 12A-14 Mill Lane
    re: new RegExp(`(?<![\\p{L}\\d])(?:${UNIT},?[ \\t]+)?\\d{1,5}[A-Za-z]?(?:-\\d{1,5}[A-Za-z]?)?,?[ \\t]+${ALEAD}(?:${AWORD}[ \\t]+){1,4}(?:${STREET})\\b(?:\\.?[ \\t]+(?:NE|NW|SE|SW|N|S|E|W)\\b)?`, "gu"),
  },
  { id: "unit", type: "ADDRESS", label: "Flat or unit", heuristic: true, re: /\b(?:Flat|Apartment|Apt\.?)[ \t]*\d{1,4}[A-Za-z]?\b/g },
  { id: "po-box", type: "ADDRESS", label: "PO box", heuristic: true, re: /\bP\.?[ \t]?O\.?[ \t]+Box[ \t]+\d{1,6}\b/gi },
  {
    // Hauptstraße 5, Kirchweg 12a, Keizersgracht 123, Berliner Straße 7
    id: "street-address-eu", type: "ADDRESS", label: "Street address", heuristic: true,
    re: /(?<!\p{L})(?:\p{Lu}[\p{L}-]{0,30}(?:straße|strasse|str\.|weg|gasse|platz|allee|straat|laan|gracht|plein|vej|gatan|vägen|veien)|\p{Lu}[\p{L}-]{0,30}[ \t]+(?:Straße|Strasse|Str\.|Weg|Platz|Allee|Gasse))[ \t]+\d{1,4}[a-z]?\b/gu,
  },
  {
    // 12 rue de la Paix, 5 bis avenue Victor Hugo
    id: "street-address-fr", type: "ADDRESS", label: "Street address", heuristic: true,
    re: /(?<![\p{L}\d])\d{1,4}(?:[ \t]?(?:bis|ter))?,?[ \t]+(?:rue|avenue|boulevard|bd|chemin|allée|impasse|quai|place|Rue|Avenue|Boulevard|Chemin|Allée|Impasse|Quai|Place)[ \t]+(?:(?:de|du|des|la|le|l['’]|d['’])[ \t]*){0,3}\p{Lu}[\p{L}'’-]{1,30}(?:[ \t]+(?:(?:de|du|des|la|le)[ \t]+)?\p{Lu}[\p{L}'’-]{1,30}){0,3}/gu,
  },
  {
    // Calle Mayor 5, Via Roma 10, Rua Augusta 274
    id: "street-address-south", type: "ADDRESS", label: "Street address", heuristic: true,
    re: /(?<!\p{L})(?:Calle|Carrer|Avenida|Avda\.|Plaza|Paseo|Via|Viale|Piazza|Corso|Largo|Rua|Travessa)[ \t]+(?:(?:de|del|della|delle|dei|di|da|do|dos|das|la|las|los)[ \t]+){0,2}\p{Lu}[\p{L}'’-]{1,30}(?:[ \t]+\p{Lu}[\p{L}'’-]{1,30}){0,3},?[ \t]+(?:n\.?º?[ \t]*)?\d{1,4}[a-zA-Z]?\b/gu,
  },
  {
    id: "name-title", type: "NAME", label: "Name", heuristic: true,
    re: new RegExp(`(?<!\\p{L})(?:Mr|Mrs|Ms|Miss|Mx|Dr|Prof|Sir|Dame|Lady|Lord)\\.?[ \\t]+(?<v>${NAME})`, "dgu"),
    test: realName,
  },
  {
    id: "name-greeting", type: "NAME", label: "Name", heuristic: true,
    re: new RegExp(`(?<!\\p{L})(?:Dear|Hi|Hello|Hey)[ \\t]+(?<v>${NAME})(?=[ \\t]*(?:[,!:]|\\r?\\n|$))`, "dgu"),
    test: realName,
  },
  {
    id: "name-label", type: "NAME", label: "Name", heuristic: true,
    re: new RegExp(`(?<![\\p{L}\\d])(?:${LABELS.join("|")})[ \\t]*:[ \\t]*(?<v>${NAME})`, "dgu"),
    test: realName,
  },
  {
    id: "name-signature", type: "NAME", label: "Name", heuristic: true,
    re: new RegExp(`(?<!\\p{L})${SIGN_OFFS}[ \\t]*[,!.]?[ \\t]*\\r?\\n[ \\t]*(?<v>${NAME})[ \\t]*(?=\\r?\\n|$)`, "dgu"),
    test: realName,
  },
];
