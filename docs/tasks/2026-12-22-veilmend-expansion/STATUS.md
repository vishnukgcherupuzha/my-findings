# Status
- **Stage:** 4, code. Phase 1 merging, one tool at a time.
- **Branch:** `topic/veilmend-expansion`. Local commits only: nothing pushed, merged to main or deployed.

| Piece | State |
|---|---|
| Shared pieces, security policy, no analytics on tool pages | Done |
| A password generator | Merged |
| B encrypt a file | Merged. Release blocked: not yet tested against the official `age` program (needs the user's yes to download it) |
| C ID photo protector | Being built on `topic/veilmend-x-c` |
| D scam link checker | Merged |
| E file hash, 2FA, JWT | Merged |
| F guide and copy | Merged. Guide steps and a specimen screenshot wait for C |

## Encrypt a file: large files
Run in progress with the final code. So far 1 GB passes in Chromium and Firefox normal windows. A Chromium private window locks 1 GB but can't reopen it in the same tab; the page says it ran out of space. WebKit passed 1 GB in both window types in a separate run. Limits in the code (2047 MB on computers) are provisional until the 2 GB rows finish. Phones are untested, so capped at 200 MB.

## Checks
- After merging D: lint, type check and build pass; 949 of 950 unit tests pass. The one failure is the missing ID photo protector icon.
- `scam-link-checker`, `veilmend-policy` and `encrypt-file` specs pass in desktop, mobile, Firefox and WebKit (picture paste skipped in Firefox and WebKit).
- Compared with main, no page file or article is removed or renamed.

## Next
1. Finish the size run and confirm the limits. 2. Merge C, resolve the last `[CHECK]` lines in `src/tools.js`. 3. Full checks. 4. Two fresh reviews (security; product and SEO). 5. Four releases, each needing the user's yes.

## For the user
- Open reportfraud.police.uk and Get Safe Online's website checker by hand before release 2: both block automated reading.
- Real iPhone and Safari check before releases 1 and 3.
