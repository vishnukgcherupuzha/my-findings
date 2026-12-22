# Review of the fixes: Veilmend expansion
Commit `ecc5508`, `git diff e55952e..HEAD`, 22 December 2026. Reviewer wrote none of this code. "Proven" means a script or browser showed it.

**Result: 3 BLOCKING, all in the scam link checker (release 2). 7 NIT. Nothing blocks release 1, but fix F4 first: it is a mistake made by one of the fixes.**

## Findings
| Id | Level | Release | Where | What goes wrong | Suggested fix |
|---|---|---|---|---|---|
| F1 | BLOCKING | 2 | `src/lib/privacy/links/check.js`, `checkLink`, the `same ... continue` line, and `nameOthers` | A link wrapped twice by the same service hides where it goes. `https://eur01.safelinks.protection.outlook.com/?url=<the same service, coded, holding https://evil-shop.test/login>` gives "No warning signs found" and names only outlook.com. Same for `l.facebook.com` inside itself or inside `facebook.com/flx/warn/`, and Slack. Mail passed between two Outlook organisations can look like this. The inner result is dropped as "same site", with its own next step. Proven in the page in 3 browsers. Also in the old code. | Skip a same-site step only when it has no `next` and no other addresses of its own. |
| F2 | BLOCKING | 2 | `src/lib/privacy/links/extract.js`, `SCHEME` (the check on the character before) | A link straight after a full stop, digit or non-Latin letter isn't seen. `Pay at https://www.gov.uk/pay now.https://royalmail-fee.test/x` gives "No warning signs found", 1 link checked, only gov.uk named. Alone, `Pay the fee now.https://...` gives "There's no web link in that text". Same for `1234https://`, `按这里https://`, `Нажмитеhttps://`. Proven in the page in 3 browsers. Also in the old code. | For `http://` and `https://`, accept any character in front. |
| F3 | BLOCKING | 2 | `check.js`, `addressIn`, the `.html/.php/.aspx/.jsp` exclusion | It is tested against the whole value, not only a bare file name. `google.com/url?q=evil-shop.top/login` warns; `.../login.php` and `.../index.html` give "No warning signs found" and aren't named. Same for `translate.google.com/translate?u=evil-shop.top/a.php` and `l.facebook.com/l.php?u=evil-shop.top/x.html`. Proven in the checker. Whether each service opens an address without `https://` is reasoned, not tested. | Exclude only values with no `/` before the ending, such as `index.html`. |
| F4 | NIT, fix before release 1 | 1 | `src/pages/llms-full.txt.js`, `prose`, last pattern | It removes real article text. The pattern starts at `<Steps>` and runs to the next `/>`. At least 46 lines are gone: 27 in free-pdf-tools-guide, 14 in how-to-compress-a-pdf, 5 in how-to-edit-a-pdf. The article pages are fine. Proven. | Use `/^<[A-Z]\w*\b(?:(?!>$)[^])*?\/>$/gm`. On all current articles it removes no steps or headings. |
| F5 | NIT | 2 | `check.js`, `REDIRECT_NAMES`, `fromPart`; `brands.js:72` | False alarms, see below. Worst: Amazon's own sign-in link "Sends you on to openid.net"; a Google search for `asp.net` "Sends you on to asp.net"; `outlook.office365.com` is "Not an address we know for Microsoft". | Ignore `openid.*` names and `q` on `/search`. Add `office365.com`. Reword for share links. |
| F6 | NIT | 2 | `check.js`, `extract.js` | Not noticed: `evil--shop-top.translate.goog` (Google's copy of another site), `?q=user@evil-shop.top/login`, `?q=192.0.2.7/login`, and `paypal@evil-shop.top/login` in a message. All give no warning. | Read them, or list them as known limits. |
| F7 | NIT | 3 | `src/lib/privacy/encrypt/model.js`, `easyToGuess` | Strips everything after the first word, so good passwords are refused as "Too easy to guess": `dragon 84719 20563 99172 44107`, `hello Привет-дорогой-друг`, `monkey മലയാളം സുഹൃത്ത് 77`. | Strip at most about 6 trailing characters, and never letters of other scripts. |
| F8 | NIT | 3 | same | Let through as "Allowed, but short": `12345678a`, `abcd1234`, `1q2w3e4r`, `aa123456`, `mypassword`. `passwordpassword1` gets "Good length". | Test the word part for repeats and runs too, and add these to the list. |
| F9 | NIT | 1, 2, 3 | `tests/veilmend-policy.spec.js:28,34` | Two tests need encrypt-file and at least 4 workers. Both fail in the release 1 build. The site itself is fine. | Use a page that is live, and check for the workers that exist. |
| F10 | NIT | 1 to 4 | `src/pages/tools/privacy/licences.astro` | Tesseract, PDF.js and ZXing-C++ are Apache-2.0, which asks for a copy of the licence. The page only names it. Reasoned. | Print the Apache licence once. |

## Link checker: false alarms and speed
- **73 genuine link shapes, 15 warned, all "Some".** The old code warned on 14 of the same 73. The new one is Amazon's sign-in link with a return address.
- 6 are plainly wrong: 2 Google searches for a site name, 2 Amazon sign-ins, an Outlook booking page and `?page=home.page`.
- 8 are real onward links to sites not on the list: Facebook, LinkedIn, WhatsApp and Twitter (2) shares, an Awin shop link, a web archive page, and Google to bbc.co.uk. The last is `forms.gle`, a short link by design.
- Newsletters, maps, meeting links, most sign-in returns and single Outlook wrapping gave no false warning.
- **Speed:** 32 hostile pastes of up to 50,000 characters. Slowest 0.4 seconds, no crash.
- 6,528 combinations of wrappers, codings and address forms: every full `https://` destination was named or warned about, except F1.

## Release 1 simulation
Five tools set to "coming-soon", their pages and the script page given the `_` prefix. Build, lint, types and 1,034 unit tests pass.
- No dead internal links or anchors. No leftover pages, share pictures, sitemap or llms entries for the five tools. The only trace is the hidden JWT link inside the secret checker's script, which is switched off.
- Licences page lists only what is used: word list, zxing, Tesseract, PDF.js, pdf-lib.
- Every live privacy page and worker has its policy.
- **Must change for release 1:** the five statuses, the six `_` prefixes (this closes N5) and F4. F9 if the browser tests are part of the release check. Set the "updated" dates to the release day.
- Skip the spec files for the five hidden tools until their release.

## Original findings confirmed
| Findings | How checked |
|---|---|
| L1, L3, L4 | Own links in the checker. Fixed as reported, but F1 to F3 remain in the same area |
| L2 | App links with addresses inside: shown whole, always warned |
| E1, E3 | Script run through a link; stopped with INT, TERM and HUP on a 150 MB file: no part file left |
| E2 | exFAT disk image: saves, never overwrites, keeps a file that appears during the work, cleans up when the disk is full |
| E4, E5, E7, E8 | 3 browsers: password, file and file name gone in the same step as `pagehide`. Wording and `off` read in code |
| E6 | Works for the reported examples. See F7, F8 |
| C1, C2 | Workers have `.v2` names and policies; policy tests pass in 3 browsers. `pdf.worker.min.Chp_EU9d.js` has no `.v2`, but only holds the worker's address |
| J1, H1 | Run on the reported characters and BLAKE2s256 line |
| D1, N2, N3 | Built pages, full and release 1 |
| B1 | Hidden in the release 1 build, shown in the full one |
| B2, N7 | Focus lands on the heading (text box in the JWT tool) in 3 browsers; ID tool by its browser tests |
| B3, N13 | Built pages: the hub loads Tag Manager, the 13 pages under it don't |
| B5, N1 | Built pages and code. Both pairs link both ways |
| N4 | The code is gone from the file, but see F4 |
| N6, N8 to N12, N14 | Read in code only |

**Checks:** lint, types, build and 1,034 unit tests pass. All browser specs except `visual` were run in Chromium, Firefox and WebKit. Failures: the face finder tests (2 files), because its model files aren't in this worktree; `image-editor.spec.js:18` in WebKit, already known; one PDF editor scroll test failed once in Chromium and passed on a second run. No page contacted another site or stored anything typed in the four tools I probed.

## Not checked
- B4: what the feedback Worker does. Its files are off limits here.
- Blur faces and passport photo face finding, until the model files are present.
- Screenshot comparison tests, the mobile project, a screen reader, real phones, real Safari and the real Back-button cache.
- Live Cloudflare headers, and whether it adds its analytics script to these pages.
- Whether Google, Facebook or Google Translate really follow the addresses in F3 and F6. No live links were opened.
- `STATUS.md` wasn't updated: this review was limited to one file.

## Gate
F1 to F3 go back to the coder before release 2. Release 1 can go to the user once F4 and the release 1 changes are done.
