# Veilmend expansion: shared contract

Read this before writing code. Working on one tool? You own only the files listed for it. Everything else is shared, and only the lead edits it.

## Who owns what
Pages are `src/pages/tools/privacy/<slug>.astro`; icons `src/assets/tool-icons/<slug>.svg`; specs `tests/<slug>.spec.js` and `tests/unit/<slug>.test.js`; components `src/components/tools/privacy/<Name>.jsx` + `<slug>.css`; logic `src/lib/privacy/<folder>/`.

| Agent | Slug | Component | Logic folder | Test port |
|---|---|---|---|---|
| A | `password-generator` | `PasswordGenerator` | `passwords/` | 4431 |
| B | `encrypt-file` | `EncryptFile` | `encrypt/`, plus `scripts/veilmend-decrypt.mjs` | 4432 |
| C | `protect-id-photo` | `ProtectIdPhoto` | `id/` | 4433 |
| D | `scam-link-checker` | `ScamLinkChecker` | `links/` | 4434 |
| E | `file-hash-checker`, `2fa-code-generator`, `jwt-decoder` | `FileHashChecker`, `TotpGenerator`, `JwtDecoder` | `hash/`, `totp/`, `jwt/` | 4435 |
| F | the guide, all page copy | none | none | 4436 |

**Shared, lead only:** `src/tools.js`, `src/veilmend.js`, `VeilmendHub.astro`, `ToolNav.astro`, `ToolEngage.astro`, `ToolAbout.astro`, `LucideIcon.jsx`, `Base.astro`, `astro.config.mjs`, `package.json`, `playwright.config.js`, `scripts/veilmend-csp.mjs`, `tests/helpers.js`, `tests/serve.mjs`, `components/tools/privacy/shared/`, `lib/privacy/*.js`. Need a change there? Write it in your handoff file with the reason and work around it meanwhile.

**Handoff:** `docs/tasks/2026-12-22-veilmend-expansion/handoff/<letter>.md`: what works, what doesn't, shared changes wanted, facts for the page copy (limits, tested sizes), test results. Agent F also puts the final registry fields for all 7 tools there.

## Reuse these
| Need | Use |
|---|---|
| Open a file (button, drop, error, busy) | `privacy/shared/FilePick.jsx` `{ onFile(file, all), title, button, accept, art, error, busy, facts }` |
| Copy a private value | `privacy/shared/CopyButton.jsx` `{ value: string or () => string, label }` |
| Boxes over a picture | `privacy/shared/BoxEditor.jsx` `BoxOverlay`, `boxStep(size)`. `ScreenshotScrubber.jsx` shows how it is used |
| Random choices | `lib/privacy/random.js` `randomInt(max)`, `pick(list)`, `shuffle(list)`. Never `Math.random` |
| Hash, encrypt, decrypt a file | `lib/privacy/stream.js` `runJob({ op, file, ... }, { onProgress, signal })`. Rejects with `JobError.code`: `read`, `memory`, `failed`; or `AbortError` |
| QR codes and barcodes | `await import("lib/privacy/codes.js")`: `readCodes(imageData)`, `readCodesFromFile(file)` return `{ text, format, box }` |
| Picture decoding (incl. HEIC), saving | `lib/image/core.js` `decode`, `save`; `lib/image/errors.js` `checkFile`, `checkPixels`, `explainDecodeError` |
| Solid covers, clean export | `lib/privacy/boxes.js`, `paint.js`, `clean-export.js`, `ocr.js` |
| PDF in and out | `lib/pdf/rasterize.js`, `lib/pdf/images.js` |
| Stamp maths | `lib/image/watermark-image/watermark.js` |
| Progress and Done | `components/tools/Progress.jsx`; buttons `components/ui/Button.jsx` |

After a successful save, dispatch `tool:done` like the other tools do.

## Page rules
- Page file: copy `src/pages/tools/privacy/secret-checker.astro`. Island is `client:only="react"`. Styles use the `vmx` class and the tokens in `veilmend.css`; look at the live tools for the inked style. Light, dark, 390 px and 1440 px.
- Private fields: `spellCheck={false}`, `autoComplete="off"`, `autoCapitalize="none"`, `translate="no"`, no `name` attribute. Clear state on `pagehide`, so nothing comes back from the page cache.
- Render untrusted text only as React text. No `dangerouslySetInnerHTML`.
- No `console.*`, storage, cookies, URL parameters or fetches with user data. Errors shown to the user are written by us, never a raw exception.
- Buttons and inputs work by keyboard, have labels, and results are announced with `role="status"` or `role="alert"`.
- Copy: British English, short sentences, honest limits. Never "unhackable", "military-grade" or "100% secure".

## Security policy
`scripts/veilmend-csp.mjs` writes a strict policy for every page under `/tools/privacy/` at build time, and `tests/serve.mjs` applies it. These pages can't contact another site, run `eval` or load a remote script. If a library breaks under it, **don't loosen the policy**: report it.
Every worker script these pages can load gets its own policy, found at build time. Keep `worker` in the file name.

## Tests every tool needs
- Import `test` from `tests/fixtures.js`: it blocks analytics. Never remove that.
- `watchRequests` + `expectNoUserDataLeaves`, and `watchConsole` + `expectNothingKept(page, lines, secrets)`, using a unique marker as input and as file name.
- Main flow, bad input, huge or empty file where relevant, keyboard use.
- Your spec is already in the Firefox and WebKit list. Run it in desktop, mobile, firefox and webkit.

## Libraries added (exact versions)
| Library | Licence | Used for |
|---|---|---|
| age-encryption 0.4.0 | BSD-3-Clause | encrypt-file. No audit found for it; it builds on noble |
| @noble/hashes 2.5.1 | MIT | hashes, scrypt. v1.0.0 was audited in 2022 |
| tldts 7.6.10 | MIT, bundles the Public Suffix List (MPL-2.0) | scam-link-checker |
| zxing-wasm 3.1.9 | MIT, ZXing-C++ is Apache-2.0 | QR codes and barcodes, loaded on first use |
| EFF large word list | CC BY 4.0 | passphrases |
Credits are on `/tools/privacy/licences`.

## Threat models
**All tools.** Input reaching the network, analytics, storage, spellcheck services, page translation or session restore. Defence: the security policy, no analytics on these pages, the field rules above, leak tests. *Not covered:* a malicious browser extension, malware or someone looking at the screen.

**password-generator.** Biased or predictable output; overstated strength. Defence: `crypto.getRandomValues` with rejection sampling, distribution tests, strength worked out from how the password was made. *Not covered:* the clipboard, which other apps may read.

**encrypt-file.** Guessing a weak password; a changed, cut or reordered file; a hostile file that asks for huge work; a lost password. Defence: age v1 with scrypt 2^18, authenticated chunks, nothing released until the last chunk passes, a cap on scrypt cost, warnings before encrypting. *Not covered:* the original file still on the device; the file name and size, which age doesn't hide.

**protect-id-photo.** Details surviving under a cover, in metadata or in a PDF layer; the same number repeated in the machine-readable zone or a barcode; false confidence in suggestions; use for forgery. Defence: solid covers baked into a flattened picture, all metadata removed, the user confirms every box, no editing features. *Not covered:* someone cropping or painting out a stamp.

**scam-link-checker.** Opening the link by accident; leaking it; a false "all clear"; text that hides characters. Defence: links are plain text, no lookups, three fixed results that never say safe. *Not covered:* a hacked genuine site or a new scam domain with an ordinary name.

**file-hash-checker.** Trusting a hash from the same place as a tampered file; relying on MD5 or SHA-1. Defence: explained next to the result.

**2fa-code-generator.** The setup key being kept or shown. Defence: memory only, cleared on close, hidden by default. *Not covered:* keeping password and codes on one device weakens two-step login, which the page says.

**jwt-decoder.** Reading a decoded token as proof it is genuine; a token carrying HTML. Defence: "not verified" always visible, plain text only.
