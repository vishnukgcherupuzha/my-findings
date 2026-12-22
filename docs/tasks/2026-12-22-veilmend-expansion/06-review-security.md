# Security review: Veilmend expansion
Reviewed `git diff main...HEAD` at `e55952e`, 22 December 2026. "Proven" means a script or browser probe showed it; "reasoned" means read from the code only.

**Result: 2 blocking findings, both in the scam link checker. encrypt-file has no break in its encryption, but 8 small open findings (E1 to E8), so it doesn't meet its own "none open" rule yet.**

## Findings
| Id | Level | Tool | Where | What goes wrong | Suggested fix | Evidence |
|---|---|---|---|---|---|---|
| L1 | BLOCKING | scam-link-checker | `src/lib/privacy/links/check.js:157-163` | `hiddenTarget` returns the first link it finds inside an address. If that one is on the same site, it is ignored and the rest are never read. `https://www.google.com/url?sa=https://www.google.com&q=https://evil-shop.top/login` gives "No warning signs found", site google.com, "On our list for Google". Without the decoy `sa=` it correctly says "It then sends you on to evil-shop.top". One extra parameter defeats the check. | Collect every target (with a cap), check each, show the worst. Add this link to the unit set. | Proven in the page |
| L2 | BLOCKING | scam-link-checker | `src/lib/privacy/links/extract.js:43` (`SCHEME`), `linksIn` | Links that open an app lose their opening part. `itms-services://?action=download-manifest&url=https://evil-shop.top/a.plist` (installs an iPhone app) and `ms-word:ofe\|u\|https://evil-shop.top/a.docx` give "No warning signs found", and "Full address, as text" shows only the inner https part. That label is false, and the risky part is dropped without a word. Same for `search-ms:`, `view-source:` and `steam:`; `intent://` says there is no link at all. | Treat any other `name:` scheme as its own kind: show it whole, with a strong sign such as "Opens an app, not a website". | Proven (first two in the page, others in Node) |
| L3 | NIT | scam-link-checker | `check.js:155-168` | Other wrapped destinations aren't noticed: `google.com/amp/s/evil-shop.top/login` and Bing's `/ck/a?...&u=a1<base64>` both give "No warning signs found". | Read `/amp/s/` paths and the `a1` prefix, or list these as known limits. | Proven |
| L4 | NIT | scam-link-checker | `extract.js`, `linksIn` | Two links joined by a comma are read as one: `https://bbc.co.uk,https://evil-shop.top/x` gives site "co.uk,https" and no warning. The second link isn't checked. | Split where a new `http(s)://` follows a comma or semicolon; flag odd characters in a site name. | Proven |
| E1 | NIT | encrypt-file | `scripts/veilmend-decrypt.mjs:105` | Run through a path containing a symlink, the script does nothing, prints nothing and exits 0. `/tmp/...` on a Mac is one. Someone relying on it to recover a file sees no error. | Compare real paths (`realpathSync`) on both sides. | Proven |
| E2 | NIT | encrypt-file | `veilmend-decrypt.mjs:78` | `link()` isn't supported on exFAT, the usual format for USB sticks. The whole file decrypts, then it fails with "ENOTSUP: operation not supported on socket" and the result is deleted. | Fall back to an exclusive copy or a checked rename, and write our own message. | Proven on an exFAT disk image |
| E3 | NIT | encrypt-file | `veilmend-decrypt.mjs:67` | Ctrl+C leaves an unlocked `.part` file (21 MB of a 400 MB test). The next run then fails with a raw "EEXIST" message. The header comment says output appears only after every check. | Remove the part file on SIGINT and SIGTERM, use a unique name, explain a leftover one. | Proven |
| E4 | NIT | encrypt-file | `EncryptFile.jsx:36` | Leaving the page doesn't clear it at once. Right after `pagehide` both password fields still held the password, in all three browsers; it was gone within 200 ms. A page frozen for the Back button could keep it. The other new tools except protect-id-photo use `flushSync`. | Wrap the clear in `flushSync`. Same for `reset` in `ProtectIdPhoto.jsx`. | Clearing delay proven with a simulated event; real Back-button cache not tested |
| E5 | NIT | encrypt-file | `src/components/ToolEngage.astro:209` | After a download, the "Done" box keeps the real file name, and it stays after `pagehide`. It is escaped, so it isn't an injection. | Clear the box on `pagehide`, or don't show the name on privacy pages. | Proven |
| E6 | NIT | encrypt-file | `encrypt/model.js`, `passwordAdvice` | Length is the only test. `password` is accepted ("Allowed, but short"); `aaaaaaaaaaaaaaaa` and `1234567890123456` get "Good length". | Refuse a short list of common passwords, repeats and runs. | Proven |
| E7 | NIT | encrypt-file | `EncryptFile.jsx:121` | "Four or more random words work well", but the generator rates four words 51 bits, "Fair", and names a locked file only from 75 bits (six words). | Say six words here too. | Proven |
| E8 | NIT | encrypt-file | `EncryptFile.jsx:116,124` | `autoComplete="new-password"` breaks the page rule (`off`). A browser may offer to save the password and sync it to an account. | Use `off`, or keep it on purpose and say so. | Reasoned |
| C1 | NIT | all strict pages | `public/_headers:2`, `scripts/veilmend-csp.mjs` | Worker files are cached for a year as `immutable`. The text reader and PDF.js workers are unchanged package files, so their names should match the live site's. Returning visitors could keep copies saved without the policy. Tests always start with an empty cache. The page policy still applies. | Give these workers a new file name in this release. | File contents matched to the packages; caching effect reasoned |
| C2 | NIT | tests | `tests/serve.mjs` | `/tools/privacy/encrypt-file.html` is served with no policy. Cloudflare's default is to redirect it to the clean address, so production should be fine, but no test covers it. | Redirect `.html` in the test server; check the live address after release. | Test server proven; Cloudflare reasoned |
| J1 | NIT | jwt-decoder | `jwt/decode.js:20` | Some invisible characters aren't written out: U+061C (changes reading direction), U+00AD and the U+E0000 tag characters. | Reuse the wider list in `links/extract.js`. | Proven |
| H1 | NIT | file-hash-checker | `hash/compare.js:15` | `BLAKE2s256 (x.iso) = <64 hex>` is taken for SHA-256, so a good file gets "No match. Don't open it". | Allow digits after the BLAKE name. | Parsing proven |
| D1 | NIT | licences | `licences.astro:10` | age-encryption's BSD licence asks for its copyright notice and terms to go with the built code. The page has only the name and a link, and the noble curves, post-quantum and scure packages in the bundle aren't listed. Not a security issue. | Print the notices, as already done for Unicode. | Proven for the page |

## Checked and found sound
- **Randomness:** rejection sampling is correct; 870,000 draws showed no bias. No `Math.random` near security use. Password counts matched a brute-force count. The word list has 7,776 unique words and none starts another, so the strength figures hold.
- **Encryption:** scrypt 2^18; new salt, file key and nonce each time; header covered by its own check.
  - Swapped, repeated, dropped, cut, extended and spliced files all failed in both our page code and the Node script. So did every cut through the header and three bit flips at each of its bytes.
  - Nothing was handed over on any failure, and damage was never reported as a memory problem. Files of 0 bytes to 3 chunks opened correctly in both.
  - A work factor of 21 is refused before any work starts.
- **ID photo protector:** eight attempts to break the save fix all produced no file: turn once, turn four times, untick, remove a page, start over, leave, change the stamp, add a file (Chromium, save held open).
  - Every covered pixel was pure black in PNG copies of three specimens, turned and unturned, in Chromium and WebKit.
  - A PDF with a title, author, attachment, form field and invisible text came out with none of them.
- **Injection:** hostile file names, links, tokens and setup links stayed as text in all three browsers. No dialogs, no clickable checked links, no requests to other sites.
- **Policy:** all 13 pages under `/tools/privacy/` and all 5 worker files have a rule. Requests to other sites, frames, inline scripts and `eval` were blocked in all three browsers. No tag manager in any of these pages. The longest header line is well under Cloudflare's limit.
- **2FA:** all 18 RFC 6238 test values match. **JWT:** "Not verified" is always shown, and nothing says valid.
- **Slowness:** 19 hostile inputs of up to about 50,000 characters each took under 40 ms in the link checker.
- **Dependencies:** the four new packages are pinned, with integrity hashes and no install scripts. An offline `npm audit` found nothing.
- The 336 unit tests for these tools pass.

## Not checked
- The official `age` program (out of scope, still open).
- `worker/feedback.js` and `worker/lib.js` (blocked by the local hook), so what the server keeps from the feedback form.
- The live site: real Cloudflare headers and redirects, and anything Cloudflare adds to pages, such as its analytics script, which this policy would block.
- Real Safari, iPhones and Android phones, including memory use when opening a file with work factor 20.
- The real Back-button cache, and whether Firefox's session restore saves text boxes to disk.
- Files of 1 GB and over, and HEIC photos: I relied on the notes in STATUS.md.
- Rotated-EXIF photos in the ID tool: read in code only. Timing attacks on the save were run in Chromium only.
- The five older tools beyond their policy and headers. None of them clears itself on `pagehide`.

## Gate
Blocking findings L1 and L2 go back to the coder. Release 3 (encrypt-file) also needs E1 to E8 closed, or accepted by the user, plus the `age` check.

## Fix status (added by the lead, loop 1)
All 17 findings are fixed. Not yet looked at again by a reviewer who didn't write the fixes.

| Id | What changed | Checked by |
|---|---|---|
| L1 | Every address inside a link is checked (up to 12, 200 parts) and the worst is shown. More than that gets its own warning | Unit tests |
| L2 | App links are shown whole. Installers and Office links are strong, other apps "some" | Unit tests |
| L3, L4 | Google page copies and Bing's coded links are read. Links joined by a comma are split | Unit tests |
| E1, E3 | Script compares real paths. Stopping removes the unfinished copy, which has a unique name | Unit tests that run the script |
| E2 | Falls back to claiming the name, then moving the file | By hand on an exFAT disk image |
| E4, E5 | Password, file and file name are cleared in the same step as leaving. Same in the ID tool | Browser test (encrypt-file) |
| E6, E7, E8 | Common, repeated and run passwords refused. Advice says six words. Password saving is off | Unit tests (E6) |
| C1, C2 | Worker files have new names. Test server redirects `.html` | Browser tests |
| J1, H1 | More invisible characters written out. BLAKE hashes with a size are recognised | Unit tests |
| D1 | Notices for the eight new packages printed on the licences page | Build fails if one is missing |

### Loop 1, extra findings on the L1, L2 and L4 fixes (automated commit review)
| Gap | Fix |
|---|---|
| Links nested past the depth limit were passed over | Anything not read now raises "Too many addresses packed inside" |
| Only the first address in an app link was checked | App links and web links share one step that checks them all |
| A comma before `https:@` split one link into two harmless ones | Splits only before a full `https://` |
| Also found while testing: long padding, semicolons, many layers of coding, broken codes | A last sweep of the decoded text. Unit tests for each |

The page now names every step of a link, not only the first. An address that follows a space (a shared message) counts only if it has warning signs itself.

### Loops 2 and 3 on the link checker (automated commit review)
Six more ways to confuse the checker, all from reading an address differently from a browser: partly decoded addresses, padding, missing slashes, tabs and control characters, invisible characters, addresses with no name. The browser's own URL parser now decides, on values cleaned as browsers clean them, at every stage of decoding. Every address found is named, even if a more worrying one is shown. A fuzz test compares the checker with that parser: 300,000 scrambled links over three seeds, none missed. 6,000 run in every unit test.
