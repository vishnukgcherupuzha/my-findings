# Handoff A: password-generator

**Works:** password and passphrase modes, strong result on load, copy, "Make another", strength in words and bits, light and dark, 390 and 1440 px, all four browsers.
**Doesn't / not checked:** nothing known to be broken. The real system clipboard isn't read back in tests (the copy test uses a stand-in), and the page-cache test sends the browser events itself. No screen reader was used by hand.

## Shared changes wanted
None needed. Optional: `CopyButton` has no "copied" callback, so this tool never dispatches `tool:done` (there is no file to save, and a feedback popup right after copying would get in the way).

## Facts for the page copy
- **Password:** 8 to 128 characters, default 20. Capital letters, small letters, numbers, symbols (25: `!#$%&()*+,-./:;=?@[]^_{}~`). Quotes, backslash, angle brackets, backtick and pipe are left out because sites often refuse them.
- "Skip lookalikes" leaves out `0 O o 1 l I`.
- Every kind ticked appears at least once. If one is missing the whole password is drawn again, so no pattern is added. The strength figure allows for this.
- **Passphrase:** 4 to 12 words, default 6. Between words: hyphen, space, full stop, underscore or nothing. Optional capitals and one digit after a random word.
- Words: EFF large word list, 7,776 words, Electronic Frontier Foundation, CC BY 4.0, dice numbers removed. Credit shows in passphrase mode and on the licences page. Loaded only when Passphrase is chosen (62 KB before compression).
- **Strength shown:** default password 128 bits; 6 words 77 bits; 8 mixed characters 50 bits; 4 words 51 bits. Each word adds 12.9 bits. A digit adds 5.3 to 6.9 bits. Capitals and separators add none.
- Labels are our own bands: Weak under 50, Fair 50 to 74, Strong 75 to 99, Very strong 100 and up.
- The figure only describes a result made here and left unedited. No time-to-crack claims: please keep it that way.
- Randomness is the browser's own secure generator (`crypto.getRandomValues`).
- Nothing is saved. Closing or leaving the page clears it. We can't clear the clipboard, and clipboard history or linked devices may keep a copy.

## Tests
Unit 18/18 (15 repeat runs, no flakes). Browser 5/5 in each of desktop, mobile, Firefox and WebKit; strict policy test passes. Lint, typecheck and build pass. Full unit run: 664 pass, 1 expected failure (`tool-icons`, the other six tools' icons).
The `Math.random` test covers every file under `src/lib/privacy`, `src/components/tools/privacy` and `src/pages/tools/privacy`, so it also guards the other agents' code.
