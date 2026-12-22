// Passport photo presets: the one place the maker, its checks and the sizes reference page read rules from.
// Every number comes from the official page in `source`, read on `lastChecked` (see
// docs/tasks/2026-12-22-picmend-expansion/handoff/B-passport-rules.md). `quotes` holds the exact sentences the
// numbers come from; tests/unit/passport.test.js fails if a number is not in a quote. A rule the official page
// does not state is null, and the UI says "not published". Never fill a null with a common value.
//
// `background[].name` is the official wording. `background[].hex` is NOT published: it is our sample of that
// colour, used only to measure how far the photo's background is from it.

/**
 * @typedef {{ name: string, hex: string }} Bg
 * @typedef {{ id: string, country: string, label: string, short: string, kind: "print" | "digital",
 *   widthMm: number | null, heightMm: number | null, widthIn?: number, heightIn?: number,
 *   widthPx: number | null, heightPx: number | null, crop: boolean,
 *   head: { minMm: number, maxMm: number } | null, facePct: { min: number, max: number } | null,
 *   background: Bg[], backgroundText: string, minPx: { w: number, h: number } | null,
 *   fileSize: { minKB: number | null, maxMB: number | null } | null, formats: string | null,
 *   scope: string | null, notes: string[], quotes: string[], source: { title: string, url: string },
 *   moreSources?: { title: string, url: string }[], lastChecked: string }} Preset
 */

const WHITE = { name: "white", hex: "#ffffff" };

/** @type {Preset[]} */
export const PRESETS = [
  {
    id: "uk-print", country: "UK", label: "UK passport, printed photo", short: "UK print", kind: "print",
    widthMm: 35, heightMm: 45, widthPx: null, heightPx: null, crop: true,
    head: { minMm: 29, maxMm: 34 }, facePct: null,
    background: [{ name: "cream", hex: "#f2ead3" }, { name: "light grey", hex: "#d4d4d2" }],
    backgroundText: "plain cream or light grey",
    minPx: null, fileSize: null, formats: null,
    scope: "For paper applications. GOV.UK says a printed photo must not be cut down from a larger picture, so a home photo cropped here may be refused; a photo booth or shop is safer. Applying online? Use the UK online preset instead.",
    notes: [
      "Taken in the last month.",
      "No glasses unless you have to wear them, and never sunglasses or tinted glasses.",
      "Plain expression, mouth closed, eyes open.",
      "No head covering unless it is for religious or medical reasons.",
      "Not a cut-down version of a larger picture.",
    ],
    quotes: [
      "measure 45 millimetres (mm) high by 35mm wide (the standard size used in photo booths in the UK)",
      "The image of you - from the crown of your head to your chin - must be between 29mm and 34mm high.",
      "be taken against a plain cream or light grey background",
    ],
    source: { title: "GOV.UK: Photos for passports, photo requirements", url: "https://www.gov.uk/photos-for-passports/photo-requirements" },
    lastChecked: "2026-12-22",
  },
  {
    id: "uk-digital", country: "UK", label: "UK passport, digital photo (online application)", short: "UK online", kind: "digital",
    widthMm: null, heightMm: null, widthPx: null, heightPx: null, crop: false,
    head: null, facePct: null,
    background: [{ name: "light-coloured", hex: "#eeeeee" }],
    backgroundText: "plain light-coloured",
    minPx: { w: 600, h: 750 }, fileSize: { minKB: 50, maxMB: 10 }, formats: null,
    scope: "For online applications. GOV.UK crops the photo itself, so this preset keeps the whole photo.",
    notes: [
      "Do not crop it: GOV.UK crops the photo for you.",
      "Include your head, shoulders and upper body.",
      "In colour and unaltered, with no red eye.",
    ],
    quotes: [
      "at least 600 pixels wide and 750 pixels tall",
      "at least 50KB and no more than 10MB",
      "be taken against a plain light-coloured background",
      "Do not crop your photo - it will be done for you.",
    ],
    source: { title: "GOV.UK: Photos for passports", url: "https://www.gov.uk/photos-for-passports" },
    lastChecked: "2026-12-22",
  },
  {
    id: "us-print", country: "US", label: "US passport, printed photo", short: "US print", kind: "print",
    widthMm: 51, heightMm: 51, widthIn: 2, heightIn: 2, widthPx: null, heightPx: null, crop: true,
    head: { minMm: 25, maxMm: 35 }, facePct: null,
    background: [WHITE, { name: "off-white", hex: "#f3f1e8" }],
    backgroundText: "white or off-white, with no shadows, texture, objects or lines",
    minPx: null, fileSize: null, formats: null,
    scope: "For paper forms (DS-11, or DS-82 by mail).",
    notes: [
      "One colour photo taken in the last 6 months.",
      "Take off glasses, sunglasses and tinted glasses.",
      "Neutral expression or a smile, eyes open, mouth closed.",
      "Unedited, with no filters. Printed on matte or glossy photo paper.",
    ],
    quotes: [
      "The correct printed size of a passport photo is 2 x 2 inches (51 x 51 mm).",
      "The size of your head in the printed photo must be between 1 -1 3/8 inches (25 - 35 mm) from the bottom of the chin to the top of the head.",
      "Background must be white or off-white, free of shadows, and plain without texture, objects, or lines.",
    ],
    source: { title: "U.S. Department of State: Passport photos", url: "https://travel.state.gov/en/passports/apply/help/photos.html" },
    lastChecked: "2026-12-22",
  },
  {
    id: "india-online", country: "India", label: "Indian passport, online upload (applications made abroad)", short: "India online (abroad)", kind: "digital",
    widthMm: null, heightMm: null, widthPx: 630, heightPx: 810, crop: true,
    head: null, facePct: { min: 80, max: 85 },
    background: [WHITE],
    backgroundText: "white",
    minPx: null, fileSize: { minKB: null, maxMB: null }, formats: null,
    scope: "For applications made abroad through an Indian embassy or consulate. Applicants at a Passport Seva Kendra in India are photographed at the counter.",
    notes: [
      "Head and top of the shoulders, with the face taking up 80 to 85% of the photo. We measure this as top of hair to chin against the photo's height.",
      "Head centred and not tilted.",
      "In colour and unaltered by software. Glasses off, mouth closed, natural expression.",
    ],
    quotes: [
      "Close up of the head and top of the shoulders such that the face takes up 80-85% of the photograph.",
      "The photograph should be in color and dimensions should be 630*810 Pixels.",
      "Background of the photograph should be White.",
    ],
    source: { title: "Consulate General of India, New York: passport photograph guidelines (PDF)", url: "https://www.indiainnewyork.gov.in/pdf/marquee/Guidelines-for-ICAO-Compliant-Photographs-for-Passport-Application-26Nov2025.pdf" },
    lastChecked: "2026-12-22",
  },
  {
    id: "india-print", country: "India", label: "Indian passport, printed photo", short: "India print", kind: "print",
    widthMm: 35, heightMm: 45, widthPx: null, heightPx: null, crop: true,
    head: null, facePct: null,
    background: [WHITE],
    backgroundText: "plain white (wear dark clothes)",
    minPx: null, fileSize: null, formats: null,
    scope: "Only where a paper photo is asked for (some collection centres, and diplomatic or official passports). Not needed at a Passport Seva Kendra: the photo is taken there.",
    notes: [
      "Full face from the front, head centred, both ears visible.",
      "Printed on good photo paper, not a computer print.",
      "Natural expression, eyes open, no dark or coloured glasses.",
      "Head height in millimetres is not published.",
    ],
    quotes: [
      "Paste your recent passport size photograph (4.5 cm length x 3.5 cm width) in colour",
      "Background of the photograph should be plain white, and the dress should be in dark colour",
      "Photograph is NOT REQUIRED for applications submitted at Passport Seva Kendra (PSK), Post Office Passport Seva Kendra (POPSK).",
    ],
    source: { title: "Passport Seva: application form instruction booklet (PDF)", url: "https://www.passportindia.gov.in/AppOnlineProject/pdf/ApplicationformInstructionBooklet-V3.0.pdf" },
    moreSources: [{ title: "Passport Seva: application form FAQ", url: "https://www.passportindia.gov.in/psp/FaqApplicationForm" }],
    lastChecked: "2026-12-22",
  },
];

export const getPreset = (/** @type {string} */ id) => PRESETS.find((p) => p.id === id) ?? PRESETS[0];

/** Print resolution for every printed preset and sheet. 300 dpi is what photo labs and home printers expect. */
export const DPI = 300;
