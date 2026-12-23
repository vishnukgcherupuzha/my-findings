# Real PDF download: review

Commit `053355e`, reviewed 2026-12-23. **Result: 5 blocking findings, back to stage 4.**
"Proved" means a script ran the real `exportPdf` in Node on a small made-up PDF. "Read" means from the code only.

## BLOCKING

**B1. The wrong pages can be saved, with no error.** `src/lib/pdf/exportPdf.js:348-349, 361`, `src/lib/pdf/pageTree.js:67`
The editor numbers pages as PDF.js does, the exporter as pdf-lib does, and nobody checks that they agree. Proved, on damaged files that viewers still open:
- First page has no `/Type`: PDF.js sees 3 pages, pdf-lib 2. After deleting page 2, the file holds pages 2 and 3. **The deleted page stays and page 1 is lost.**
- The same page object listed twice: deleting the second copy also removes the first (`dead` gets a ref that is still in use).
- `failures()` (690) only counts pages when a page's text was changed, so neither case is caught.

Fix: before building, require the same page count and the same object number per page in both libraries, with no page object repeated; otherwise throw, so the editor offers print. Always check the final page count.

**B2. Removed words stay in the file and the user isn't told.** `exportPdf.js:158-202, 451-452`
The article says the editor tells you when it finds them. Each case below was proved: words still in the file, `keptWords` empty.
- Where nobody looks: **Author** and custom Info entries, **link addresses** (delete `jane.doe@example.com` and its `mailto:` link stays, and still works), **attached files** (e-invoices carry the customer's details as XML), a comment's author (`/T`), structure titles (`/T`), and `ActualText` on a page without `StructParents`.
- Removals never added to `lost`: text under the eraser, and deleted pages. By reading, also lines removed from a page that was reflowed and then turned (it has no `src`).
- Matching too strict: names of 3 letters or fewer ("Lee"), and a line with more words than the title ("Dear Jane Doe," against "Letter to Jane Doe").

Fix: collect every original line missing from the result, including deleted and erased ones. Compare word by word as well as whole lines, keep short capitalised words, and search all Info values, all XMP text, annotation strings and URIs, form names and values, and structure strings. If there are attachments, say so without searching them. When a line is deleted or its address retyped, remove the link over it, or tell the user.

**B3. Small damaged or hostile files can freeze the tab.**
- `contentStream.js:131`: a negative W, H or BPC in an inline image moves the cursor back, so parsing never ends and memory grows (confirmed by the coordinator). Fix: accept only whole numbers of 0 or more, otherwise throw `ContentError`; never let `i` go down.
- `contentEdit.js:884` `withoutText`: copies every nested form, once per path. Proved by editing a typed-on note: a 2.6 KB file took 39 s and made a 50 MB file, 6 times more per level. PDF.js never opens these forms, so the file opens normally. Fix: remember copies by ref and cap the total.
- `exportPdf.js:197` (`<rdf:li[^>]*>`): time grows with the square of the size. Proved: a 1.6 KB file (560 KB unpacked) took 19 s. The `dc:title` pattern (176) and `mappedCodes` in `contentEdit.js:327` have the same shape (read). Fix: scan with `indexOf`, or cap the length.

**B4. Added pages inherit rotation and cropping from the file.** `pageTree.js:57-61`
Proved: with `/Rotate 90` on the root page node, an added blank page comes out sideways. With a small root `/CropBox`, it is cut to that box. Continuation pages of a grown table use the same path.
Fix: set `Rotate 0` and `CropBox` = `MediaBox` on new pages.

**B5. One odd page stops the whole download, or misplaces what was added.** `contentEdit.js:609, 872-880`
- An edit in a form shared with another page parses that page too. If it can't be parsed, the error isn't an `UnsafePage`, so the export ends and offers print instead of using the picture fallback. Proved with an inline image without W.
- `stateBalance` hides parse errors and answers "balanced". Proved: on such a page an added line came out at half size, in the wrong place, with no message.
Fix: treat an unreadable page as "used elsewhere" (copy the form), wrap errors in `reader.edit` as `UnsafePage`, and have `editPage` return false when the balance is unknown.

## NIT (not blocking)

- **N1. False warning after reflow.** `exportPdf.js:452`: a line pushed to a continuation page counts as removed. Proved: the user is told it "may still be in" the title. Fix with B2.
- **N2. Signature warning can be skipped.** `PdfEditor.jsx`, `download.js:65`: Download HTML clears `dirty`, so a PDF download after it doesn't warn, though the copy says "You are warned before both" (read). `notes.signatureBroken` is never shown. Fix: decide from the document, not `dirty`, or show the note.
- **N3. Content dropped without saying what.** `exportPdf.js:636-639`: a reflowed page loses sticky notes, stamps and drawings' comments; if it is then turned, it also loses its form fields and their values (read). The message only says the background is a picture. Add that comments and form fields on that page are gone.
- **N4. Page thumbnails in document metadata.** XMP `xmp:Thumbnails` and a document-level `PieceInfo` can hold a picture of the old page and are kept (read). Remove both when any page changes.
- **N5. `verifyPageText` blind spots.** It doesn't check the exporter's own layer, added pages, picture pages, annotations, patterns or page order. B1 covers the serious part.
- **N6. Bookmarks nested about 20,000 deep** overflow the stack, most likely in `marks` (`exportPdf.js:187`). The overflow is proved; it throws, so the editor offers print. Use a loop.
- **N7. Privacy page.** `privacy.astro:24` is still true ("until you download it, open another file or clear your browser data"), but should say the original PDF is kept along with the edits. "Stored on your device" (88) lists only settings; add the PDF draft.
- **N8. An unchanged file keeps its older revisions**, byte for byte (proved). Right by design, and nothing was removed by the user. Any change drops them (proved).

## The two eraser cases

The wording is honest enough: the editor's limits and FAQ, the whiteout FAQ, the tutorial and the article all say the eraser only covers. **Not blocking.** A sentence after the download, when an eraser overlaps a picture, is still worth adding, because text under the eraser is now really removed and people may expect the same of pictures.

## Checked, no problem found

- Proved: forms shared between pages, duplicated pages (both copies or one edited), older revisions after a change, and the picture fallback when the edited page itself can't be parsed. Very deep arrays and very long numbers throw at once, and `readPage` turns that into the fallback.
- Read: the unchanged shortcut needs every page in its place, unturned, not reflowed, with no line changed, hidden, removed or added, and no new name. Names and text reach the page only as text nodes, so no HTML injection was found.
- Read: the stored original is written in the same transaction as the draft and goes when the draft goes. Another tab's save can remove it, but the next save here puts it back. If there is no room, the draft is saved without it. The password isn't stored.
- Read: double clicks share one download, and edits made during an export keep the draft. Older drafts are offered print.

## Not checked

Nothing was run in a browser: the editor's screens, IndexedDB, quota failures, two tabs, phones and `renderText` were only read. Nor were Word files, real OCR scans, Adobe Reader, screenshots, accessibility with a screen reader, lint, build or the test suite (the tester has those).

# Second review

Commit `b6587a6`, 2026-12-23. **Result: 1 blocking finding (C1), back to stage 4.** B1, B3, B4, B5 and T1 are closed; B2 is closed except for C1.

## First findings, scripts run again

| | Result |
|---|---|
| B1 wrong pages | **Closed.** Files where the two libraries see different pages, or one page twice, now stop with an error, so print is offered |
| B2 removed words | **Closed except C1.** All 10 leaks from the first review are now reported or gone; deleting the address line takes its `mailto:` link along |
| B3 freezes | **Closed.** 39 s is now 11 ms, 19 s is now 9 ms; impossible inline images are refused |
| B4 added pages | **Closed.** Not turned, full size |
| B5 one odd page | **Closed.** A shared form is copied; an unreadable page becomes a picture, with added text in the right place |
| T1 fields under the eraser | **Closed** in Node: nested, shared, radio, turned, duplicated and picture pages, calculation order, comments with replies, stamps, typed-on notes, a signed file |

## BLOCKING

**C1. A changed phone number stays in its link, and the user isn't told.** `src/lib/pdf/keptWords.js:36-46, 60-65`
Proved: "+44 7700 900123" retyped as another number. `tel:+447700900123` stays in the file and works, and `keptWords` is empty. Numbers are compared in the groups they were written in. The same happens with an IBAN written in groups on the page and in one piece in the title. A card number was only found because of how its groups join.
Fix: also compare numbers with spaces, dots, dashes, commas and brackets taken out, on both sides, and match when one contains the other from about 5 digits up. Do the same for codes that mix letters and digits.

## NIT

- **C2. Other words that are missed** (`keptWords.js:39, 64`), all proved: "950" against "Offer 950", "95,000" against "95000" (`> 5` should be `>= 5`), "O'Brien" against "obrien", "Zoë Müller" against "Zoe Muller". Fix with C1: drop accents and apostrophes, and count short numbers when only a few words were removed.
- **C3. Needless warning** (`keptWords.js:157`): deleting a line with "Word" in it reports the document details, because the Producer is "Microsoft Word 2019" (proved). Skip `Producer`, `Creator` and `xmp:CreatorTool`.
- **C4. A see-through eraser** (`exportPdf.js:66`): at 95% opacity the text beneath stays, with no message (proved). The opacity slider is offered for erasers. Add those pages to a message.
- **C5. Attached files are unpacked before their size is checked** (`keptWords.js:182-183`): a 1.4 KB file unpacked 200 MB in 1.1 s (proved). Stop unpacking at the limit, or treat several filters as unreadable.
- **C6. qpdf refuses small results with high object numbers**, such as one page kept from `long-220.pdf` (proved). The pdf-lib file is used instead; it was readable and already without the old objects. Renumbering before saving would avoid it.
- **C7. Two pages sharing one list of annotations** (damaged files): erasing a field on one page removes it from both (proved).

## Wording

- `privacy.astro`: true. The draft goes after a download unless something was edited while the file was being made; "removed when you download" is fair. Print leaves it, which the text doesn't claim otherwise.
- `src/tools.js:132` still says the file is kept "until you clear it"; it also goes after a download.
- `download.js`, pages that became a picture: "What they looked like may still show" isn't true for what was typed in a field or printed on a stamp, because the picture has no text. Say "The words in them are gone from that page."
- The other messages match the code.

## Items left as they are

- **Drawings under the eraser, no message: not blocking.** The tool page, FAQ, tutorial and article say the eraser only covers. But "The eraser only covers pictures" now suggests that drawings are cut. Say "pictures and drawings", and show it when curves lie under the eraser, since signatures and outlined text are often drawings.
- **A single lower-case word: not blocking.** "diabetes" from a longer deleted line isn't reported when it is the title (proved). The article says the editor tells you "if it finds them there", so either report uncommon words of 7 letters or more, or say it can miss some.
- **Hidden comment icons: not blocking.** The original has them and nothing was removed. A message like the one for filled-in fields would help, because people may send comments they never saw.

## Checked, and not checked

- 64 PDFs with the last page moved first, page 2 deleted where there were 3 or more, and a line removed: none refused, every other page had the right text, 0.5 s at most. The 9 warnings were all about deleted headings, and looked right.
- By reading: injection, double clicks, drafts and the stored original are unchanged by the fixes.
- Not checked: anything in a browser, including the new messages on screen, IndexedDB and phones; how results look; Word files, real OCR scans, Adobe Reader; lint, build and the test suite (tester).

# Final review

Commit `609b547`, 2026-12-23. **Result: 2 blocking findings, D1 and D2. Both are freezes on hostile files, each with a one-line fix.** Nothing blocking was found on ordinary files.

## Earlier findings, scripts run again

- **Closed:** B1 to B5, T1, C1 to C5 and C7. The retyped number is reported in its `tel:` link; the IBAN, "950", "95,000", "O'Brien", "Zoë Müller" and "diabetes" are found; the "Microsoft Word" warning is gone; see-through and rounded erasers take the text out.
- **Open, as agreed:** C6 (harmless).

## BLOCKING

**D1. A huge coordinate freezes the tab.** `src/lib/pdf/artwork.js:104-105`
Proved: a 1 KB file with a stamp that draws 8 small boxes at x = 100000000000000000000, erased in part, blocked for 10 to over 15 s and used 1.5 GB in Node. A phone's tab may well crash. At that size `i++` no longer changes `i`, so the loop only ends when memory runs out. A pattern tile does the same (14 s). Ordinary page drawings don't, as only marks near the eraser are kept.
Fix: in `path`, don't keep marks with a coordinate beyond ±1e6.

**D2. A long row of dots freezes the tab.** `src/lib/pdf/keptWords.js:101`, `dotted`
Proved: delete a line with an email address from a 1 KB file whose attached text is "a", many dots, "a". 100,000 dots took 6 s, 200,000 took 20 s; up to 5 million are allowed. `[.@]+$` starts again at every dot.
Fix: trim both ends with a small loop, not a pattern.

## Painting over page pictures: no problem found

The real `paintOver` ran in Chromium inside a real export, on a colour-coded page picture, and the PDF was rendered with Poppler. Plain, angled, turned in the editor, `/Rotate 90` in the file, reflowed with the eraser on the first page, on the continuation and across a gap, one of two copies, and a see-through eraser from an old draft: every sampled point was right, no hidden colour was left in a wiped picture, and the draft's own picture didn't change.
Older drafts: see-through, unfilled or odd fills become solid, and the editor shows them that way too.

## Claims

`src/tools.js`, `how-to-edit-a-pdf.mdx` and `how-to-redact-a-pdf-properly.mdx` match the code, **with the wording now in the working copy** ("usually tells you ... but it can miss simple shapes"). The committed "tells you when that happens" isn't true for shapes with only level edges (F1, proved here too), so commit that change.

## Later work

- **Visible letters that the font labels as spaces** stay under the eraser with no message (proved). The editor never shows such text, and it is rare. `artwork.js:181` handles this for drawn (Type 3) fonts only; do the same for all fonts. Strictly this is content left silently; I don't hold the release for it.
- `src/tutorials.js:145` and `free-pdf-tools-guide.mdx:45` still say the eraser only covers or hides. That errs on the safe side.
- A moved link text leaves its link at the old spot.
- An attached file that unpacks to 1 GB took 5 s (proved), though it is now cut off at 5 MB when read. Where the time goes wasn't looked into.
- C6, hidden comment icons, and simple shapes under the eraser.

## Not checked

The editor's screens, IndexedDB and phones (tester); Safari's and Firefox's `paintOver`; Word files, real OCR scans, Adobe Reader; lint, build and the test suite (tester). The 64 PDFs were run again: none refused, no wrong pages, no new warnings.

**Gate:** fix D1 and D2, commit the wording, rerun `final.mjs`. Then the user's permission to commit and push.

**After this review:** D1 and D2 fixed and the wording committed. `final.mjs`: `hugeStamp`, `hugeTile` and `dots` take about 30 ms each. Unit tests 1,208 of 1,208; the 64 PDFs give no refusals. Released with the user's go-ahead ("it works, finish it and push").

# Follow-up review, 2026-12-23 (uncommitted, on top of `276928d`)

**No BLOCKING findings. Both leaks are closed (proved with real exports).**

- **NIT N1, new, fix before the push** (`exportPdf.js`, `wiped`): a thin light line can appear on reflowed pages with a coloured background, where two strips meet that weren't neighbours in the picture (a repeated header and the moved text). Each strip's surroundings are now white, and PDF viewers blend that in at the edge. Proved with Poppler at 96, 144 and 192 dpi; the shared picture had no line. White pages aren't affected. Fix: `keep: strips.map((s) => [s.sy - 1, s.h + 2])`. With that the line was gone at all three sizes; half a pixel wasn't enough. It keeps up to 1 px of the hidden neighbour, too little to read. Not tried together with an eraser.
- **Deleted continuation:** no hidden colour left in the remaining page's picture.
- **Header, footer and three pages on one picture:** all 20,700 sampled points right, each page has only its own strips.
- **Form copies:** a stamp with spoken text inline, in `Properties` and in a nested form without its own resources: the name is gone, the visible layers still show, the hidden one stays hidden. By reading only: a layer entry without `/Type` (malformed file) would lose its layer.
- **Cost:** fine. Noisy full-page picture shared by 11 pages: 1.27 MB (1.30 before), export 1.1 s (0.4 s before). Measured on this Mac, not a phone.

Not checked: Safari, Firefox, phones, Adobe Reader. Tests, lint and the 64 PDFs were not rerun, as asked.

**Gate:** N1 fixed or accepted, then the user's permission to commit and push.
