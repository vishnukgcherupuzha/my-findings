# Proof: removing and replacing text inside a PDF

**Result: pass.** 13,915 line edits on 57 PDFs. 13,785 handled, 130 refused as unsafe, 0 wrong.

"Wrong" means any of: the wrong text was removed, old text was left, or something else moved, without the page being reported unsafe.

## Results

Five random seeds, up to 8 pages per file and 10 save-and-check rounds per page, 1 to 3 lines per round. Lines came from the editor's real `extractPdf`, run in Chromium.

| Producer (files) | Pages | Lines tried | Handled | Unsafe | Wrong | New words drawn in the PDF's own font |
|---|---|---|---|---|---|---|
| Chrome print to PDF (5) | 19 | 1,763 | 1,752 | 11 | 0 | 530 of 841 |
| LibreOffice Writer, Calc, Impress (7) | 9 | 592 | 592 | 0 | 0 | 165 of 277 |
| macOS Quartz: CoreText, cupsfilter, Preview (7) | 15 | 1,365 | 1,365 | 0 | 0 | 462 of 639 |
| TeX, dvipdfm (1) | 8 | 707 | 707 | 0 | 0 | 196 of 329 |
| Ghostscript 6 (3) | 24 | 2,080 | 2,080 | 0 | 0 | 93 of 1,004 |
| Adobe InDesign (1) | 8 | 713 | 713 | 0 | 0 | 214 of 354 |
| Apple licences in 8 languages (8) | 56 | 5,044 | 5,044 | 0 | 0 | 1,101 of 2,419 |
| Repo fixtures, pdf-lib (8) | 21 | 450 | 450 | 0 | 0 | 212 of 212 |
| Hand-written edge cases (17) | 18 | 1,201 | 1,082 | 119 | 0 | 493 of 510 |

- `scanned.pdf` and the Japanese licence have no text layer, so they had nothing to try. `locked.pdf` was unlocked with qpdf first.
- The TeX, Ghostscript, InDesign, licence and older Preview files ship with macOS or an installed app. Nothing was downloaded and no personal files were used.
- **Coverage:** on the 40 ordinary files, 7,526 of 7,528 lines could be taken out safely. The other 2 are gradient headings.
- **No change:** 57 files opened, saved and cleaned with no edits. 333 pages rendered identically; page count, bookmarks, fields and annotations matched.
- **In Chromium:** extraction, edit, save and check also ran in the browser on 8 files. All passed, at 7 to 60 ms per page.

## What each round checked

1. Rendered before and after with two renderers (Poppler and PDF.js). Pixels outside the changed lines must match, apart from faint edge smoothing.
2. The new text is read back by Poppler, which shares no code with the module.
3. The old text is gone from its place, and its character codes are gone from every stream in the file.
4. Every character that wasn't edited is still there, in the same position.

To test the checks, I broke the module in five ways. Each was caught, but some only by the files that use that feature: spacing faults showed up only in the two hand-written files that keep text after the edit on the same line.

## Bugs this found, now fixed and tested

- Adding to the end of a line could drop the last new letter ("approved" became "approvea").
- Longer text could vanish behind the edge of a column or table cell. This is now reported as `clipped`.
- Changing one word removed bold from the rest of the line. Unchanged words are now kept exactly as they were.
- Some fonts don't say which character a code means. Those codes are no longer used for new text.

Some flags along the way were faults in the test script, not the module. I looked at each one before changing the script. The last two seeds (777 and 888) were first run after the module was final; one flag there was also a script fault.

## Reported unsafe

| Case | How common (estimate) |
|---|---|
| Invisible text over a scan (OCR) | Common in scanned files. The visible words are part of the picture, so no text edit can work |
| Same text drawn twice in exactly the same place | Rare (fake bold) |
| Gradient or masked headings | Rare, mostly designed web pages |
| Text used as a clipping shape | Rare |
| Screen-reader text that covers more than the edited line | Uncommon |
| Vertical Japanese or Chinese text | Rare outside those languages |
| Broken or unusual page content | Rare |

One unsafe line makes that call refuse and change nothing, so the caller can use the picture fallback or leave that line out.

## Limits to plan for

- **The PDF's own font covers only part of what people type.** It drew 60% of small word edits and 42% of edits that typed a new last word. PDFs usually carry only the letters they use. The matching-font step will therefore be used often, not rarely.
- Malayalam, Arabic, Hebrew, Hindi and similar scripts always need the picture step for new text.
- Old words can remain **outside the page content**: bookmarks, the document title, comments and attached files. The full export must check these.
- The gap left on a line can hint at how long the old text was. This is not a redaction tool, and the copy should not suggest it is.
- **Not tested:** files saved by Microsoft Word, real OCR scans, and viewing in Adobe Reader. None were available here.

## Recommendation

Go on with the full export, with two additions:

1. Run `verifyPageText` on every edited page after saving, and use the picture fallback if it fails.
2. Before release, try a few Word files and one OCR scan, and open samples in Adobe Reader.
