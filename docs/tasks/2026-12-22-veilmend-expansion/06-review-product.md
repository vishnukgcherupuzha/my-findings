# Review: product, accessibility and SEO
Commit `e55952e`, `git diff main...HEAD`, reviewed 22 Dec 2026. Paths are relative to the repo root. "R1" to "R4" are the four planned releases.

**Result: 5 BLOCKING, 14 NIT.** B1 to B4 matter for release 1, B5 for release 3. B4 may turn out to be nothing once one production setting is checked.

## Findings

| Id | Level | Page | File:line | What's wrong | Suggested fix |
|---|---|---|---|---|---|
| B1 | BLOCKING (R1 to R3) | secret-checker | `src/components/tools/privacy/SecretChecker.jsx:188` | Dead link. When a JWT is found, the live page links to `/tools/privacy/jwt-decoder`, which isn't released until R4. In a simulated R1 build the link is in the script and the page doesn't exist. | Show the line only when `jwt-decoder` is live in `TOOLS`, as the guide does for `encrypt-file`. |
| B2 | BLOCKING (R1) | protect-id-photo | `src/components/tools/privacy/ProtectIdPhoto.jsx:196` | Moving focus to the new step's heading never works. `go()` focuses the old heading, which is then removed, so focus falls to `<body>` on every step change in Chromium, Firefox and WebKit. A screen reader isn't told the step changed, including on "Check it, then save". Sighted mouse users aren't affected. | Focus the heading in an effect that runs after `step` changes. Do the same when a file opens and after a box is deleted (both also end on `<body>`). |
| B3 | BLOCKING (R1) | privacy policy | `src/pages/privacy.astro:55` | "The Veilmend privacy tools don't load Google Analytics" links to `/tools/privacy`, and that page does load Google Tag Manager. True of the tool pages, false of the page it links to. | "The Veilmend tool pages don't load... The page that lists them does." Or drop analytics from the hub too. |
| B4 | BLOCKING until checked (R1) | feedback form on every Veilmend tool, including the 5 live ones | `src/components/ToolEngage.astro:26`, `worker/feedback.js:22`, `worker/lib.js:9` | These pages no longer send a Turnstile token (the posted body has `"cf-turnstile-response":null`), but the Worker requires one for any written message when `TURNSTILE_SECRET` is set. If it is set in production, every message from these pages fails with "Couldn't send". The plan said to check this first; no result is recorded. | Check whether the secret is set. If so, let the Worker accept Veilmend slugs without a token, with its other spam checks and a rate limit. |
| B5 | BLOCKING (R3) | encrypt-file | `src/tools.js:783`, `src/components/tools/privacy/EncryptFile.jsx:140` | The FAQ says "There is also a small script on this page". It isn't on the first screen, the lock screen or the "Your file is locked" screen. It appears only after choosing a `.age` file. Someone locking a file, who needs to save the script before the site is ever offline, never sees it. | Link the script and the format on the "Your file is locked" screen, and in static text near the FAQ. |
| N1 | NIT, but a brief requirement is missed | encrypt-file, protect-pdf, watermark-image, protect-id-photo | `src/tools.js:1375` (`relatedTools`), `:555`, `:748`, `:1250` | Related links across brands never show: same-category tools fill all 4 places first. In the built HTML there are 0 links between encrypt-file and protect-pdf, and 0 between protect-id-photo and watermark-image, in either direction. FAQs name the other tool with no link. The only link to Protect PDF appears after choosing a `.pdf`. | Let hand-picked `related` tools come first whatever their category. |
| N2 | NIT | licences | `src/pages/tools/privacy/licences.astro` | Orphan page: in the sitemap, but no page links to it. | Link it from the hub and the tool pages' footer area. |
| N3 | NIT (R1, R2) | licences | `src/pages/tools/privacy/licences.astro:9` | Under "What we use" it lists code for unreleased tools (age, tldts, Public Suffix List, Unicode data). It also lists heic2any while saying Veilmend doesn't load it. | Show each row only when its tool is live. Drop the heic2any row. |
| N4 | NIT (R1, R2) | `/llms-full.txt` | `src/content/articles/send-copy-of-id-safely.mdx:154`, `src/pages/llms-full.txt.js` | The file prints the raw `{hasEncrypt && <p>...}` code, so it names and links to encrypt-file before release. | Strip or evaluate JSX blocks in `llms-full.txt.js`. |
| N5 | NIT (R1, R2) | `/tools/privacy/veilmend-decrypt.mjs` | `src/pages/tools/privacy/veilmend-decrypt.mjs.js` | The decrypt script is published before its tool. Harmless. | Give it the `_` prefix until R3, like the page. |
| N6 | NIT | protect-id-photo | `src/components/tools/privacy/protect-id-photo.css:8` | Step numbers fail contrast because of `opacity: .7`: 3.35:1 when not current, 4.19:1 when current (4.5:1 needed). | Remove the opacity. |
| N7 | NIT | encrypt-file, file-hash-checker, jwt-decoder | `EncryptFile.jsx:49`, `FileHashChecker.jsx:141`, `JwtDecoder.jsx:107` | After choosing a file, or "Try an example" in the JWT tool, focus falls to `<body>` and the new screen isn't announced. In Chromium, Tab still reaches the password field next. | Focus the new heading, as the scam checker does. |
| N8 | NIT | 2fa-code-generator, 390 px | `src/components/tools/privacy/2fa-code-generator.css:19` | The Hash menu is cut to "SHA-2" plus half a character when SHA-256 is chosen. | Give Hash a wider column on phones, or put it on its own row. |
| N9 | NIT | encrypt-file | `EncryptFile.jsx`, submit button | "Lock this file" stays disabled with no reason when only the tick is missing. | Say what is left to do, or keep the button on and explain when pressed. |
| N10 | NIT | encrypt-file | `src/tools.js:771` | "Private windows in Chrome... may refuse files near 1 GB". The project's own test found something different: the file locks, but won't open again in that window. | "may lock a file near 1 GB but not have room to open it again". |
| N11 | NIT | all new tools except 2FA | `src/components/ToolAside.astro` (`slice(0, 4)`), `src/tools.js` (`featureList`) | The schema lists a fifth feature the page doesn't show. The ID tool's hidden one is useful: "Saved copy has no location, camera or other hidden data". | Show all five, or put only the visible ones in the schema. Older tools have the same mismatch. |
| N12 | NIT | privacy policy | `src/pages/privacy.astro:9` | Still says "Last updated 21 Dec 2026", though this change adds the Google Analytics paragraph. | Update the date on release day. |
| N13 | NIT | hub | `src/components/VeilmendHub.astro:95` | "The tool pages load no analytics" sits below cards for Blur faces, Redact PDF and Protect PDF, which do load it. | "Veilmend's own tool pages load no analytics". |
| N14 | NIT | several | `EncryptFile.jsx`, `ProtectIdPhoto.jsx`, `JwtDecoder.jsx`, `ScamLinkChecker.jsx:33` | Small items. "Use another file", "Start over" and "Try an example" are 17 to 19 px tall on desktop (24 px is the guideline). "These links go to official sites" also covers Citizens Advice and Stop Scams UK, which aren't government sites. | Add padding. Say "trusted UK organisations". |

## Checked and good
- **Tools used for real** in Chromium, Firefox and WebKit at 1440 and 390 px in light, plus dark at 390 px: normal use, wrong input, empty files, wrong types. Apart from the findings above, results were right and errors were plain. Dark at 1440 px was Chromium only for most tools, and first-load only for the ID tool.
- **ID tool:** covers and stamp are baked into the saved JPG, with no EXIF. A 3-page PDF had no fonts, title, author or dates. A 51 MB file and a 220-page PDF were refused clearly. Saving needs every page looked at and a tick. The limits on stamps and unmarked copies are on the page.
- **Encrypt:** lock, download, reopen, wrong password. The decrypt script opened all 10 locked files made in the three browsers and refused a wrong password. The lost-password warning comes before locking; the "test it first" warning comes after.
- **Scam checker:** only the three allowed results, "This does not mean the link is safe." always with the last one, no green tick. 17 more links (genuine and tricks) gave sensible results.
- **Layout:** no sideways page scroll at 1440, 390 or 320 px. No other contrast failures, unnamed controls, skipped headings or repeated ids in the states tested. Focus outlines are visible, and boxes on the ID picture work by keyboard.
- **SEO:** unique titles, descriptions and H1s on the new pages. Canonicals, sitemap entries, breadcrumbs and OG images are all present, and the OG images render. FAQ schema matches the visible text. No ratings or reviews. No dead internal links or anchors in the built pages. No page file removed or renamed against `main`.
- **Overlap:** each page has its own search intent. The password-protect-a-PDF and encrypt-a-file pages are worded apart, and so are ID watermark and photo watermark.
- **Speed (gzipped, before use):** 81 to 131 KB of script per new tool, 210 KB for the scam checker because of its domain list. OCR, barcode reader and word list load on use. Layout shift was 0.009 or less on a slowed connection.
- **Third parties:** the new tool pages made requests only to their own site.
- **UK facts, against the official pages:** DVLA code 21 days; right to work copies kept 2 years; right to rent 1 year; Report Fraud date and number; Cifas £30 for two years; bank refunds £85,000, 13 months, £100; 7726; HMRC 60599. All match.
- **HEIC:** no Veilmend tool hangs any more; each gives an answer.

## Could not check
- **axe and Lighthouse:** neither is installed in this project, so accessibility and speed were checked with my own scripts and by eye. No screen reader was used.
- **Production settings:** whether `TURNSTILE_SECRET` is set (B4), and whether Cloudflare adds its own analytics script to these pages. One command reading the Worker files and docs was refused by a privacy guard and I didn't retry it, so B4 rests on the lines an earlier search showed.
- **Large encrypted files:** the 1 GB and 2 GB results come from STATUS.md and weren't repeated. Nor was the 1 GB hash.
- **Home Office claim** that a scan or live video alone isn't enough: the cited employer's guide link opens a landing page, and I didn't open the full guide.
- **159 call cost, and Report Fraud's own site:** not confirmed.
- **R2 and R3 builds:** only R1 was built. R2 and R3 were judged from the code. The simulated build has since been deleted.
- **Reading a real QR code** in the scam checker and 2FA tool: I tested only pictures with no code. The barcode reader did work in the ID tool.
- **Clipboard contents** after pressing Copy, pasting pictures, and drawing boxes by touch.

## Gate
The user must see no blocking findings before delivery. B1 to B5 go back to the coder, starting with a yes or no on the Turnstile secret for B4.

## Fix status (added by the lead, loop 1)
Not yet looked at again by a reviewer who didn't write the fixes.

| Id | What changed |
|---|---|
| B1 | The secret checker links to the JWT decoder only when that tool is live |
| B2 | Focus moves to each new step's heading. After a box is deleted it goes to that row's Box button. Browser test |
| B3, N12, N13 | Privacy page and hub now say only Veilmend's own tool pages skip Google Analytics, and that the hub loads it |
| B4 | No change needed: no live page uses Turnstile today, so these pages behave as before. A note in `ToolEngage.astro` says what to do before turning it on. The server side is still unread |
| B5 | The script is linked on the first, "locked" and open screens. FAQ reworded. Browser test |
| N1 | Hand-picked related tools come first on every tool page. Encrypt and Protect PDF, and ID and Watermark image, now link both ways |
| N2, N3 | Licences page linked from the hub and tool pages. It lists only what live tools use. HEIC code has its own section |
| N4 | Imports, one-line expressions and component tags removed from `/llms-full.txt` |
| N5 | To do at release: the script page gets the `_` prefix with its tool |
| N6, N8, N14 | Contrast, menu width, taller text buttons, wording of the advice line |
| N7 | Focus moves on encrypt-file, file-hash-checker and jwt-decoder |
| N9, N10, N11 | Lock button says what is left to do. Private window limit corrected. All five points shown |
