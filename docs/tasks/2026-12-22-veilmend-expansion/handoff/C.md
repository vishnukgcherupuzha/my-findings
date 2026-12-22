# Agent C: protect-id-photo

## Works
Three steps, same on phone and desktop: **Cover** (suggested boxes; move, resize, draw, untick, delete), **Stamp**, **Check and save**. JPG, PNG and PDF in; JPG, PNG and PDF out. Several files or pages, 10 at most. HEIC in Safari only.

## HEIC
`heic2any` breaks under the strict policy in Chromium 161, Firefox 162 and WebKit 27.2 (Playwright builds, tested with `tests/fixtures/heic-to-jpg/photo-120x80.heic`). Its worker uses `new Function`, the policy blocks it (`EvalError`), and then **the promise never settles** (no answer after 15 s), so the page would hang. The same file converts on `/tools/image/heic-to-jpg`, which has no such policy.
- The tool never loads `heic2any`. It uses the browser's own decoder: works in WebKit, not in Chromium or Firefox. Those show a message with a link to our HEIC to JPG tool.
- Not tested on a real iPhone.
- Lead decides: keep this, or add a HEIC decoder that needs only `wasm-unsafe-eval`.
- Any other tool on a strict page that calls `decode()` from `image/core.js` with a HEIC file will hang (`readCodesFromFile` in `codes.js` does this, so scam-link-checker may be affected).

## Shared changes wanted
1. `image/core.js` or `codes.js`: don't fall back to `heic2any` on strict pages; reject instead (see above).
2. `FilePick.jsx`: a `multiple` prop. The button takes one file at a time; drag and drop, and "Other side", already take several.
3. `FilePick.jsx`: import `../../pdf/stage.css` itself. Without it the empty state has no card. My page imports it for now.
4. `/tools/privacy/licences`: the heic2any row isn't true for this tool.

## Suggestions: how good
Made-up specimens (passport, card front and back, licence), 7 variants each (flat at 900 and 1400 px; phone-style at 0, 3, -5 and 8 degrees of tilt, uneven light) in Chromium and WebKit: 126 of 126 details found, no extra boxes. **Don't quote this.** I tuned the rules on these same specimens (before the last tuning, the card-back address was missed at -5 degrees and its coded lines at 8 degrees), and they are far easier than real photos: no blur, glare, holograms, folds or perspective. No real ID was used, so real-world accuracy is unknown.
- Reads English letters only. Barcodes are found only when they can be decoded.

## Facts for the copy
- Up to 50 MB a file, 100 megapixels a picture, 10 pages. Copies are saved at up to 3000 px on the longer side.
- Stamp: "For [purpose] only, [recipient], [date]". Presets: rental application, job application, hotel check-in, account opening, or your own words (40 characters). The date is always today, as "Dec 2026" or "22 Dec 2026". Blue, red or black; strength 30 to 75%. It can't be turned off.
- Covers are solid black. No blur, no pixelate.
- Saved as `id-copy.jpg`, `id-copy.png` or `id-copy.pdf` (`id-copy-2.jpg` for page 2). The original file name is never used.
- The PDF is one flat picture per page: no text layer, title, author, program name or dates.
- Signatures aren't detected; one tap adds a box, beside the word "signature" if it was read.
- Say: a stamp discourages misuse but can't prevent it; some checks need an unmarked copy, so ask first; your own ID only.

## Specimens
`node tests/fixtures/id-specimens.mjs <folder>` draws them. Country UTO, made-up people, SPECIMEN across each. Tests make them at run time; none are in the repo.
