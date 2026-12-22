# Status
- **Stage:** 5 and 6, test and review. All seven tools and the guide are merged.
- **Branch:** `topic/veilmend-expansion`. Local commits only: nothing pushed, merged to main or deployed.

| Piece | State |
|---|---|
| Shared pieces, security policy, no analytics on tool pages | Done |
| A password generator | Merged |
| B encrypt a file | Merged. Tested both ways against the official `age` program, see below |
| C ID photo protector | Merged. HEIC opens in Safari only; other browsers point to the HEIC to JPG tool |
| D scam link checker | Merged |
| E file hash, 2FA, JWT | Merged |
| F guide and copy | Merged, with steps and a specimen screenshot matching the finished tool |

## Encrypt a file: large files (final code, lock then open in the same tab)
| Browser | 1 GB normal | 1 GB private | 2047 MB normal | 2047 MB private |
|---|---|---|---|---|
| Chromium | pass | locks, can't reopen: out of space | pass | locks, can't reopen: out of space |
| Firefox | pass | pass | pass | pass |
| WebKit | pass | pass | pass | pass |

Hashes matched on every pass. The page says when the browser ran out of space and doesn't blame the password. Limit: 2047 MB on computers, 200 MB on phones (untested).

## Encrypt a file: against the official `age` program
Version 1.4.0 from its GitHub releases page, SHA-256 matched the published one. 31 of 31 checks pass.
- 8 sizes (0 bytes to 200 MB, including one byte either side of a chunk) and 3 passwords (spaces, symbols, accents, Malayalam, emoji): ours opens in `age`, theirs opens in the page's code and in our script. Contents matched every time.
- `age` refuses our file with a wrong password, a changed byte, a missing last chunk or a changed header. Our code refuses theirs with a wrong password, a changed byte or a cut.
- Files saved from the real page in Chromium, Firefox and WebKit open in `age`, and the reverse.

## Checks after merging C
- Lint, type check and build pass. 975 of 975 unit tests pass.
- `protect-id-photo`, `scam-link-checker`, `2fa-code-generator`, `veilmend-policy`, `tool-nav`: pass in desktop, mobile, Firefox and WebKit (picture paste skipped in Firefox and WebKit).
- Compared with main, no page file or article is removed or renamed.

## Fixed while merging C
- Turning or changing a page while a copy was being saved could put covers in the wrong place. Any change now cancels the save. Test added; it failed before the fix.
- A HEIC picture made the scam link checker and 2FA tool wait forever, because the policy blocks heic2any. They now open it in Safari's engine and show a message elsewhere.

## Reviews
Security: 17 findings, product: 19. All fixed except N5, which is a release step. See the fix tables in `06-review-*.md`.

## Checks after the fixes (30b3c24)
- 1,034 unit tests, lint, types and build pass. Full browser suite passes in desktop, mobile, Firefox and WebKit, except `image-editor.spec.js:18` in WebKit, which also fails on main.

## Fresh review of the fixes
`06-review-fixes.md`: nothing blocks release 1. F4, F9 and F10 are fixed. **F1 to F3 block release 2** (scam link checker). F5 and F6 also belong to release 2, F7 and F8 to release 3.

## Releases
1. Password generator, ID photo protector, guide, licences page, no analytics on tool pages, security policy: approved by the user on 22 Dec 2026.
2. Scam link checker and file hash checker: hidden. 3. Encrypt a file: hidden. 4. JWT decoder and 2FA: hidden.

To release a hidden tool: set its status to "live" in `src/tools.js`, remove the `_` from its page file (and from `_veilmend-decrypt.mjs.js` with encrypt-file), refresh the screenshots.

## For the user
- Open reportfraud.police.uk and Get Safe Online's website checker by hand before release 2: both block automated reading.
- Real iPhone and Safari check before releases 1 and 3.
