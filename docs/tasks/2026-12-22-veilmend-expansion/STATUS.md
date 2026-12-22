# Status
- **Stage:** 5 and 6, test and review. All seven tools and the guide are merged.
- **Branch:** `topic/veilmend-expansion`. Local commits only: nothing pushed, merged to main or deployed.

| Piece | State |
|---|---|
| Shared pieces, security policy, no analytics on tool pages | Done |
| A password generator | Merged |
| B encrypt a file | Merged. Release blocked: not yet tested against the official `age` program (needs the user's yes to download it) |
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

## Checks after merging C
- Lint, type check and build pass. 975 of 975 unit tests pass.
- `protect-id-photo`, `scam-link-checker`, `2fa-code-generator`, `veilmend-policy`, `tool-nav`: pass in desktop, mobile, Firefox and WebKit (picture paste skipped in Firefox and WebKit).
- Compared with main, no page file or article is removed or renamed.

## Fixed while merging C
- Turning or changing a page while a copy was being saved could put covers in the wrong place. Any change now cancels the save. Test added; it failed before the fix.
- A HEIC picture made the scam link checker and 2FA tool wait forever, because the policy blocks heic2any. They now open it in Safari's engine and show a message elsewhere.

## Next
1. Full browser suite. 2. Two fresh reviews (security; product and SEO), fixes, re-test. 3. Four releases, each needing the user's yes.

## For the user
- Open reportfraud.police.uk and Get Safe Online's website checker by hand before release 2: both block automated reading.
- Real iPhone and Safari check before releases 1 and 3.
