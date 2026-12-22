# Veilmend expansion: 7 new security tools and 1 guide

## Context
Veilmend has 5 live tools for cleaning things before sharing. This adds passwords, file encryption, an ID photo protector (flagship), a scam link checker, file hashes, 2FA codes and a JWT decoder. The promise stays the same: free, no sign up, nothing leaves the device. This time the promise is enforced by a security policy and proved by tests.

**Repo state:** `main` is clean and in sync, and the Picmend and inked UI work is merged. 15 old worktrees remain (`.claude/worktrees/*`, `../veil-a` to `../veil-j`). Five are Picmend ones; four of those hold uncommitted leftovers that look superseded by main. I won't touch any of them. Nothing unfinished blocks this work.

**What approving this plan covers**
- The brief, plan and design stages of AGENTS.md together, as with the Picmend expansion.
- Building the shared pieces, then starting the agents without a second stop.
- Local commits on `topic/veilmend-*` branches. **No push, merge to main or deploy** without a separate yes each time.

## Decisions made
| Topic | Decision |
|---|---|
| Encryption | age v1 format, passphrase mode, `age-encryption` (BSD-3-Clause). Replaces AES-GCM and Argon2id/PBKDF2 from the brief |
| Analytics | No GTM on any `/tools/privacy/<tool>` page, new or existing. Hub, guides and Linemend's Redact PDF keep it |
| Licences | Exceptions: Public Suffix List (MPL-2.0) and libheif inside `heic2any` (LGPL), unmodified and credited |
| Passphrases | A mode of the password generator, no separate page: it would compete for the same search |
| Barcodes and QR | One reader for three tools: `zxing-wasm` (MIT, 0.96 MB wasm), self-hosted, loaded on first use |

## Phase 0: lead builds first (branch `topic/veilmend-expansion`)
1. **Docs:** `docs/veilmend-expansion.md` (reuse, interfaces, ownership, slugs, titles, licences, threat models) and `docs/tasks/2026-12-22-veilmend-expansion/` (brief, plan, design, STATUS, handoff/).
2. **No third parties:** in `Base.astro`, skip GTM on Veilmend tool pages. In `ToolEngage.astro`, skip Turnstile there and send the path instead of the full URL with feedback (first check that feedback still works without Turnstile).
3. **Security policy:** a build step beside `toolRedirects` in `astro.config.mjs` hashes each page's inline scripts and writes a CSP per tool page into `dist/_headers`.
   - Proposed: `default-src 'none'; script-src 'self' 'wasm-unsafe-eval' <hashes>; worker-src 'self' blob:; connect-src 'self'; img-src 'self' blob: data:; font-src 'self'; style-src 'self' 'unsafe-inline'; manifest-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`
   - Workers follow their own response headers, so new worker files get a matching rule.
   - `tests/serve.mjs` must apply `_headers`, so tests run under the real policy.
4. **Shared code**

| New shared piece | Built from |
|---|---|
| `components/tools/privacy/shared/BoxEditor.jsx` | Extracted from `ScreenshotScrubber.jsx` (draw, move, resize, keyboard). Its existing tests must still pass |
| `shared/FilePick.jsx`, `shared/CopyButton.jsx` | `pdf/useFileDrop.js`, `UploadArt`, `Progress`, `ui/Button` |
| `lib/privacy/random.js` | New: `randomInt` with rejection sampling, `pick`, `shuffle` |
| `lib/privacy/stream.js` + `veil-crypto.worker.js` | New: chunked file reading with progress and cancel; hash, encrypt, decrypt |
| `lib/privacy/codes.js` | New: `zxing-wasm` wrapper returning text, type and position |
| `tests/helpers.js` | Extend `expectNoUserDataLeaves` with a storage, cookie, URL, title and console check |

5. **Registry shape:** hub groups in `VeilmendHub.astro` and sections in `ToolNav.astro` regrouped for 12 tools; pinned dependencies; `src/pages/tools/privacy/licences.astro` for credits.

## Phase 1: six agents in parallel
Each has its own worktree, branch `topic/veilmend-x-<a–f>`, test port and `handoff/<X>.md`. Each owns only its component folder, `src/lib/privacy/<tool>/`, page, icon and tests. Only the lead edits shared files.

| Agent | URL under `/tools/privacy/` | Working title | Key build points |
|---|---|---|---|
| A | `password-generator` | Password and Passphrase Generator | EFF large list (7,776 words, CC BY). Strength from real entropy, no crack times |
| B | `encrypt-file` | Encrypt a File with a Password | See below |
| C | `protect-id-photo` | Add a Watermark to Your ID Before Sending | See below |
| D | `scam-link-checker` | Scam Link Checker | `tldts` (MIT, bundles the suffix list), Unicode confusables data, local brand list. Links shown as text only |
| E | `file-hash-checker` | File Hash Checker: SHA-256 and MD5 | `@noble/hashes`, streamed in the worker; switch to `hash-wasm` if too slow |
| E | `2fa-code-generator` | 2FA Code Generator (TOTP) | Web Crypto HMAC, RFC 6238 vectors, cleared on page close |
| E | `jwt-decoder` | JWT Decoder | Plain text only, "not verified" always visible, linked both ways with secret-checker |
| F | copy, plus `/articles/send-copy-of-id-safely` | How to Send a Copy of Your ID More Safely | Search research first, final copy once tools work. Checks for overlap with existing pages, including `watermark-image` and `protect-pdf` |

**B, file encryption**
- scrypt work factor 2^18 (age's default), never below OWASP's 2^17. Opening a file caps the factor so a hostile file can't freeze the page.
- The download appears only after the final chunk is authenticated. No partial output and no browser storage. One message covers both wrong password and damaged file.
- Test 100 MB, 1 GB and 2 GB in Chromium, Firefox and WebKit. Publish the largest size that passes in each and enforce it.
- Page explains the format, opening files with the `age` app, and a small Node decrypt script. Tests open our files with the real `age` CLI and the reverse.

**C, ID photo protector**
- Stamp tiling from `watermark-image/watermark.js`; HEIC from `image/core.js`; PDF in through `pdf/rasterize.js`, out through `pdf/images.js`; text through `privacy/ocr.js`.
- Suggests boxes for document number, machine-readable zone, barcodes, QR codes and address. **Signatures can't be found reliably**, so the tool asks the user to place that box.
- Solid cover only, baked into pixels. Export goes through `render` and `cleanExport`. Tests check the PDF has no text layer and no metadata.
- Offers only stamp and cover: no free text placement, cloning, cropping or colour matching.
- Specimens are drawn by a script with made-up data and "SPECIMEN" across them.

## Threat models (full version in the doc)
| Tool | Main risks | Defence |
|---|---|---|
| All | Input reaches network, analytics, storage, browser spellcheck, translation or session restore | CSP, no GTM, spellcheck and autocomplete off, `translate="no"`, leak tests |
| Passwords | Biased or weak randomness | Rejection sampling, distribution tests, lint check banning `Math.random` |
| Encrypt | Tampering, cut files, weak or lost password | age's authenticated chunks, all-or-nothing output, warnings, link to the generator |
| ID | Hidden data survives, false confidence, forging | Flattened pixels, "check it yourself" copy, no editing features |
| Links | Accidental visit, false "all clear" | Never an `<a>`, no fetch, fixed three-result wording |
| 2FA, JWT | Secret kept or run as HTML | Memory only, React text nodes, hostile-token tests |
| Hash | Trusting a hash from the same bad source | Explained beside the result |

## Phase 2: merge, review, release
1. Merge one agent at a time. After each: lint, typecheck, unit tests, build and browser tests.
2. Two fresh reviewers in parallel (security; product and SEO), covering the lists in the brief. Fix and re-test, at most 3 loops, then I come back to you.
3. Four releases, each needing your yes:
   1. password generator, ID protector, guide, plus the no-GTM and CSP change
   2. scam link checker, file hash checker
   3. file encryption, only with zero open security findings
   4. JWT decoder, 2FA codes
4. Unreleased tools stay at `coming-soon` with the page file prefixed `_`, so Astro doesn't publish them. Pushing `main` deploys by itself, so `npm run deploy` is not run.

## Verification
- `npm run lint`, `typecheck`, `test`, `build` (Node 24), then `npm run test:e2e` with every new spec added to `CROSS_BROWSER`. Analytics stays blocked in every run, including Lighthouse.
- Each tool: a unique marker is typed or used as a file name, then must be absent from requests, storage, cookies, URL, title and console. CSP violations fail the test.
- Known answers: RFC 6238, NIST hash vectors, age test files, plus flipped, cut and reordered encrypted files.
- Link checker: a set of known tricks and genuine brand links, with false positives and misses reported.
- Existing Veilmend tools re-tested under the CSP; existing URLs compared before and after.
- Light and dark, 390 px and 1440 px, keyboard, and an automated accessibility check.

## Risks
- `heic2any` may need `unsafe-eval`. If so, HEIC decoding gets isolated or the tool asks for a JPG; the page policy is not loosened.
- scrypt at 2^18 needs about 256 MB of memory. If phones fail, use 2^17, still at OWASP's minimum.
- Playwright's WebKit isn't real Safari. iPhone checks and Safari size limits need a quick test on your phone before releases 1 and 3.
- `age-encryption` is a young package (0.4.0) with no audit I could find. It is pinned, and the security reviewer checks how we use it.

**Critical files:** `src/tools.js`, `src/layouts/Base.astro`, `astro.config.mjs`, `src/components/{ToolEngage,ToolNav,VeilmendHub}.astro`, `src/components/tools/privacy/ScreenshotScrubber.jsx`, `tests/{serve.mjs,helpers.js}`, `playwright.config.js`, `package.json`, `src/pages/privacy.astro` (say these tools load no analytics).
