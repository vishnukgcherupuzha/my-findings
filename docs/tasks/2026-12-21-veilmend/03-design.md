# Veilmend: plan, ownership and shared contract

## Colour (two options, contrast measured with WCAG formula)
| | Dark theme accent | Light theme accent | On dark bg #14160F | On light bg #F3F0E6 | Text on accent |
|---|---|---|---|---|---|
| **A. Rose (chosen)** | `#FF8FA8` | `#B0244E` | 8.5:1 | 5.7:1 | `#2A0A12` on rose 8.5:1 |
| B. Crimson | `#F2466A` | `#A3123A` | 5.1:1 (4.5 on surface) | 6.8:1 | needs dark text, 5.5:1 |
Rose is stronger: higher contrast on every surface and further from the danger colour (`--ui-danger` #FB923C dark / #C2410C light, orange hues ~17-25°; rose ~345°). Sister accents: Linemend lime #CBF53D, Picmend sky #8FE3F5.
Tokens (src/index.css, `html[data-brand="veilmend"]`): `--vm-rose`, `--vm-rose-deep`, `--vm-rose-soft`, `--vm-on-rose`, and the shared re-maps `--lime`, `--lime-deep`, `--on-lime`, `--ui-accent`, `--accent-rgb`, `--glow`, `--sage-soft`. Accent only, never large backgrounds. Warnings/errors: icon + text, never colour alone.

## Names, slugs, URLs
| Item | Value |
|---|---|
| Brand module | `src/veilmend.js`: `VEILMEND`, `isVeilmendPath(path)`, `veilmendTitle(title)` |
| Wordmark | `src/components/VeilmendMark.astro` (props `size`), logo `src/assets/brand/veilmend-logo.svg` (120 box, 3D tile like siblings, `lm-shadow` ellipse, `#sh` gradient) |
| Hub | `/tools/privacy` (category id `privacy`, `brand: "Veilmend"`) |
| Existing | `/tools/privacy/remove-photo-metadata`, `/tools/privacy/text-scrubber` (unchanged URLs) |
| New | `/tools/privacy/pdf-scrubber`, `/tools/privacy/screenshot-scrubber`, `/tools/privacy/secret-checker`, `/tools/pdf/redact-pdf` (Linemend, cross-listed) |
| Titles | `"{phrase} · Veilmend"` via Base.astro; phrase first, e.g. "Remove Photo Metadata Free" |

## Detection engine contract (`src/lib/detect/`, owner: B)
```js
/** @typedef {"EMAIL"|"PHONE"|"NAME"|"ADDRESS"|"POSTCODE"|"CARD"|"IBAN"|"SORT_CODE"|"ACCOUNT"|"NI"|"IP"|"URL"|"SECRET"|"PRIVATE_KEY"} FindingType */
/** @typedef {{ type: FindingType, label: string, start: number, end: number, value: string,
 *   severity: "high"|"medium"|"low", group: "personal"|"financial"|"secret"|"network" }} Finding */
export function detect(text, { types, custom = [] } = {}) /* -> Finding[] sorted by start, no overlaps */;
/** @typedef {Finding & { line: number, column: number, masked: string, rule: string }} SecretFinding */
export function detectSecrets(text) /* -> SecretFinding[]; never needs to show the full value */;
export function mask(value) /* -> "sk-p…9fQ2" style, never the full secret */;
export function redactText(text, findings, { style = "placeholder" | "block" }) /* -> string */;
export const TYPES /* { [FindingType]: { label, group, severity } } */;
```
`src/lib/scrub/scrub.js` keeps its public API (`PATTERNS`, `detect`, `scrub`, `restore`) and delegates to the engine. `tests/unit/scrub.test.js` must still pass unchanged.

## PDF helpers contract
- `src/lib/pdf/textmap.js` (owner: F): `loadPdfText(bytes, { password }) -> { pages: [{ index, width, height, text, items: [{ str, start, end, rect: {x,y,w,h} /* PDF points, origin bottom-left */ }] }] }`, and `rectsFor(page, start, end) -> rect[]`.
- `src/lib/pdf/redact.js` (owner: I): `redactPdf(bytes, { redactions: [{ page, rects }], password }) -> { bytes, rasterised: number[], removed: { metadata, attachments, javascript, annotations, formFields, layers } }`. Any page with a redaction is rasterised (content removed, not covered). Whole-document cleanup always: Info + XMP metadata, embedded files, JavaScript/OpenAction, optional content (layers), annotations and form fields on redacted pages, document-level form flattened or removed.

## Ownership (every file has one owner at a time)
| Pkg | Agent | Worktree / branch | Owns |
|---|---|---|---|
| Lead | me | `my-findings-veilmend` / `topic/veilmend` | `src/tools.js`, `src/veilmend.js`, `src/layouts/Base.astro`, `src/components/Nav.astro`, `src/index.css`, `astro.config.mjs`, `package.json`/lock, sitemap/llms/robots, all route files under `src/pages/tools/**` (agents may create **their own tool's** route file only), merges |
| A Brand | coder | `veil-a` / `topic/veilmend-a` | `src/assets/brand/veilmend-logo.svg`, `src/components/VeilmendMark.astro`, `public/veilmend/*`, `src/assets/tool-icons/{pdf-scrubber,screenshot-scrubber,secret-checker,redact-pdf}.svg`, `scripts/veilmend-icons.mjs`, `src/components/tools/veilmend.css` |
| B Engine | coder | `veil-b` / `topic/veilmend-b` | `src/lib/detect/**`, `src/lib/scrub/scrub.js`, `tests/unit/detect*.test.js` |
| C Landing | coder | `veil-c` / `topic/veilmend-c` | `src/components/VeilmendHub.astro` (hub extras), category copy sent to lead |
| D Site-wide | coder | `veil-d` / `topic/veilmend-d` | `Home.jsx`, `pages/tools.astro`, `Footer.astro`, `pages/about.astro`, `ToolCard.astro`, `ToolNav.astro`, `ToolAbout.astro`, `ToolAside.astro`, `ToolEngage.astro`, `article/LinemendCallout.astro`, `pages/og/[slug].png.js`, `lib/og.js`, `lib/content.js`, `content.config.ts`, `pages/articles/index.astro`, `pages/tools/[category].astro`, `pages/llms*.js` |
| E Existing | coder | `veil-e` / `topic/veilmend-e` | `components/tools/privacy/{MetadataRemover,TextScrubber}.jsx` styling only, their route files |
| F PDF scrubber | coder | `veil-f` | `components/tools/privacy/PdfScrubber.jsx`, `src/lib/pdf/textmap.js`, its route, its tests |
| G Screenshot | coder | `veil-g` | `components/tools/privacy/ScreenshotScrubber.jsx`, `src/lib/privacy/ocr.js`, its route, its tests |
| H Secret checker | coder | `veil-h` | `components/tools/privacy/SecretChecker.jsx`, its route, its tests |
| I Redact PDF | coder | `veil-i` | `components/tools/pdf/RedactPdf.jsx`, `src/lib/pdf/redact.js`, its route, its tests |
| J SEO/content | coder | `veil-j` | new articles in `src/content/articles/`, copy for tool entries and the hub (sent to lead as tools.js text) |
| K/L/M Review | reviewer, tester | read-only on the merged branch | reports in this folder |

Agents never edit files they don't own. Entries needed in shared files go into their final report under "For the lead".
Checks per agent: `npm run lint`, `npx vitest run <own tests>`, `npm run build` (Node 24: `PATH=~/.nvm/versions/node/v24.24.0/bin:$PATH`). Commit on own branch with small commits; never push, never merge.

## Brand checklist (every place Linemend/Picmend appears today)
Base.astro title/siteName/data-brand · Nav header · ToolNav · ToolAbout/ToolAside/ToolEngage · tools hub (`pages/tools.astro`) logo headings and order · category hub (`[category].astro`) · Home feature section · articles index grouping (`lib/content.js`, `content.config.ts` product field) · LinemendCallout brand variants · OG images (`og/[slug].png.js`) · llms.txt / llms-full · site.js description · favicon + manifest (`public/<brand>/`) · install icons script · service worker scope (optional) · tool icons · About page · tests (`tests/tool-nav.spec.js`, visual).
