# Picmend expansion: shared design

The task folder is `docs/tasks/2026-12-22-picmend-expansion/` (brief, plan, status, handoff/). This file holds the contract that every agent follows.

## Slugs, titles, owners
| URL `/tools/image/…` | Kind | Owner | Working title (Agent F writes the final copy) |
|---|---|---|---|
| heic-to-jpg | variant of convert-image (existing) | A | HEIC to JPG Converter, Free, No Upload |
| webp-to-jpg | variant of convert-image (existing) | A | WebP to JPG Converter, Free, No Upload |
| png-to-jpg | variant of convert-image (existing) | A | PNG to JPG, Choose the Background Colour |
| passport-photo-maker | new tool | B | Passport Photo Maker, UK, US and India sizes |
| passport-photo-size | variant → sizes reference (existing) | B | Passport Photo Sizes: UK, US and India |
| blur-face | rebuilt as its own tool (existing URL) | C | Blur Faces and Number Plates in Photos |
| image-to-text | new tool | D | Image to Text (OCR), on your device |
| watermark-image | new tool | E | Add a Watermark to Photos |
| photo-collage | new tool | E | Photo Collage Maker |
| favicon-generator | new tool | E | Favicon Generator: ICO, PNG and manifest |
| upscale-image | rebuilt as its own tool (existing URL) | E | Upscale Images 2x and 4x |

Agent F owns copy and SEO across all of these, plus the hub, home, articles and redirect checks.

## File ownership
**Only the lead edits shared files:** `src/tools.js`, `src/picmendVariants.js`, `src/layouts/*`, `src/components/Tool*.astro`, `Nav/Footer/Home`, `src/pages/tools/[category].astro`, `astro.config.mjs`, `wrangler.toml`, `worker/*`, `package.json`, `src/lib/ai/*`, `src/lib/image/core.js`, `src/lib/image/errors.js`, `src/lib/zip.js`, `src/components/tools/image/BatchTool.jsx`, `ConvertImage.jsx`, `tests/helpers.js`, `tests/fixtures.js`, `playwright.config.js`, `scripts/*`.

**Each agent owns:**
- `src/components/tools/image/<tool>/**`
- `src/lib/image/<tool>/**`
- its page file(s) `src/pages/tools/image/<slug>.astro`
- `tests/<slug>.spec.js`
- `tests/unit/<slug>.test.js`
- new fixtures under `tests/fixtures/<slug>/`
- `src/assets/tool-icons/<slug>.svg`

Changes an agent needs in shared files go into `docs/tasks/2026-12-22-picmend-expansion/handoff/<agent>.md` as exact snippets: registry entry, variant entry, assets row, deps.

## Shared interfaces (built by the lead before Phase 1)

### Self-hosted AI assets: `src/lib/ai/assets.js`
```js
export const AI_ASSETS = { [id]: { path: "/ai/…", bytes, sha256, licence, source, note } };
export const aiUrl = (id) => AI_ASSETS[id].path;     // always same-origin
export const HF_HOST = "/ai/hf/";                     // transformers.js remoteHost (mirrors {repo}/resolve/main/{file})
export const ORT_WASM_PATHS = { mjs: "/ai/ort/<version>/ort-wasm-simd-threaded.asyncify.mjs", wasm: "/ai/ort/<version>/…wasm" }; // versioned: cached immutable
```
- `/ai/*` is served by the Worker from R2 binding `AI_ASSETS`, cached as immutable. Locally it is served from `.ai-assets/` (gitignored), filled by `node scripts/fetch-ai-assets.mjs`, which downloads the pinned files and checks their sha256. The Vite dev middleware and `tests/serve.mjs` serve that folder.
- transformers.js workers: `env.remoteHost = location.origin + "/ai/hf/"`, so no request goes to huggingface.co.
- The Picmend service worker never handles `/ai/*`. Models live in Cache Storage `transformers-cache`, which the browser keeps.

### Model loader: `src/lib/ai/load.js`
```js
loadAsset(id, { onProgress?: ({phase:"download", loaded, total}) => void, signal?: AbortSignal }) → Promise<ArrayBuffer>
// Cache Storage "transformers-cache", content-length or bytes for progress, sha256 checked once, AbortError on cancel.
```
`<ModelGate id model={AI_MODELS[key]} onReady>` in `src/components/tools/image/ModelGate.jsx` shows what will download (name, size, licence, "runs on this device"), then consent, progress, cancel, and errors with retry. It reuses `AiCard` and `AiProgress` from the editor's `Ai.jsx`.

### Batch, errors and ZIP
- `BatchTool` props add `accept?: string` (defaults to `ACCEPT`) and `maxBytes?` (default 200 MB) / `maxPixels?` (default 100 MP).
- Errors come from `src/lib/image/errors.js`: `checkFile(file, {accept, maxBytes}) → string|null` and `explainDecodeError(e, file) → string`. Messages are plain: "This file is not an image we can open (…)", "This file is too big (… MB). The limit is …", "This photo looks damaged or incomplete."
- `makeZip(files)` makes names unique ("photo.jpg", "photo (2).jpg") and strips path separators.

### Converter presets (`ConvertImage`)
`preset: { format, quality, from?: string[] /* mimes the page is about, used for the hero text and accept */, fill?: "#ffffff" | "picker", metaNote?: true }`
- When the output is JPG and `fill === "picker"`, a colour control (swatches for white, black and transparent-grid-grey, plus a custom colour) is shown. The value goes to `encode({bg})`.
- A metadata line is always shown under the options: "Location, camera details and other metadata are removed. The photo is turned the right way up first."

### Page template
- New tools are entries in `ALL_TOOLS` (`category: "image"`) with a page `src/pages/tools/image/<slug>.astro` that wraps `<ToolLayout slug>`.
- Each `ToolLayout` entry can carry `limits: string[]`, rendered as "What it can't do" in `ToolAbout`/`VariantAbout`.
- OG: `/og/tool-<slug>.png` for tools and `/og/variant-<slug>.png` for variants, from `src/pages/og/[slug].png.js`.

### Tests
- Every spec imports `{ test, expect }` from `tests/fixtures.js`, whose `context` blocks `ANALYTICS`. Base.astro also skips GTM when `navigator.webdriver` is set.
- `const reqs = watchRequests(page)` then `expectNoUserDataLeaves(page, reqs, { names: string[], text?: string[] })` in `tests/helpers.js` checks every request made after load. It fails if a file name or text sample appears in a URL, header or body, if any request body is over 4 KB, or if any non-GTM request leaves the origin.
- Playwright projects: `desktop`, `mobile`, `firefox`, `webkit`. Visual screenshots run in `desktop` and `mobile` only.

## Models and libraries
| Asset | Used by | Licence | Size | Hosting |
|---|---|---|---|---|
| onnxruntime-web asyncify wasm + mjs | bg, erase, upscale | MIT | 26.9 MB | R2 `/ai/ort/` |
| ORMBG int8 / fp16 | remove-background, passport (non-official mode) | Apache-2.0 | 44 / 88 MB | R2 `/ai/hf/onnx-community/ormbg-ONNX/` |
| MODNet fp32 / fp16 | remove-background quick | Apache-2.0 | 25.9 / 13.0 MB | R2 |
| MI-GAN | editor eraser | MIT | 28 MB | R2 |
| Swin2SR lightweight x2 | editor, upscale-image | Apache-2.0 | ~8 MB | R2 |
| BlazeFace short range | editor faces, blur-face, passport | Apache-2.0 | 0.23 MB | R2 (every /ai/* is served by the Worker) |
| @mediapipe/tasks-vision wasm | faces | Apache-2.0 | 13.8 MB | bundled `_astro/` (already same-origin) |
| tesseract.js 7 + core | image-to-text, screenshot scrubber | Apache-2.0 | ~4 MB | bundled (already) |
| tessdata_fast eng / hin / mal | OCR | Apache-2.0 | ~2 MB each | `public/ocr/` |
| pdf-lib | passport print PDF | MIT | in deps | bundled |
| Number-plate detector | blur-face | permissive only, or none | ≤10 MB | R2 if adopted |

Exact bytes and sha256 values live in `src/lib/ai/assets.js` once fetched.

Total in R2: 234.6 MB in 15 files. Running `npm run ai:fetch` fills `.ai-assets/` and requires Node 24 for the build.
