# Real PDF download: test report

Commit `053355e`, tested 2026-12-23 with Node 24. **Result: fail, 4 blocking findings, back to stage 4.**
Ordinary edits work well: retyped and deleted text really left the file in every ordinary case tried. The failures are in form fields, damaged files, warnings and added pages.

## Automatic checks

| Check | Result |
|---|---|
| Lint, type check, build | Pass (0 type errors; lint shows warnings only) |
| Unit tests | 1,108 of 1,108 pass |
| Playwright, whole suite (1,304 tests) | 1,266 pass, 7 skipped, 31 fail |

- 12 of the 31 were expected screenshot changes, now refreshed (below). After that, two full runs of `visual.spec.js` gave 243 of 244 each. The one failure is the phone `/articles` picture, which comes and goes: 4 of 16 repeats failed here and 4 of 16 on origin/main. I didn't refresh it.
- The other 19 fail in the same way on origin/main: face finder in `blur-face` (4) and `passport` (8), `convert-pages` phone screenshots for heic, webp **and png** to jpg (6), and WebKit `image-editor` photo restore (1). The face finder's AI files aren't in this worktree, which probably explains those 12.

## BLOCKING

**T1. The eraser doesn't remove or hide a filled-in form field.**
1. Open `tests/fixtures/form.pdf`. The editor shows the field as an empty box, without its value.
2. Draw the eraser over the box. The editor shows it gone. Download.
3. The file shows the box again with **"Ada Lovelace"** in it. No message.

Fix: remove a field under the eraser (or its value), or at least warn. The editor should also show field values, or say that the file has them.

**T2. Damaged file: the deleted page is saved and another page is lost** (review B1, reproduced in the real editor).
Three pages, the first without `/Type`. Delete page 2 and download. The file holds page 2 ("Secret bravo page") and page 3; page 1 is gone. The only message is about a picture background.

**T3. Removed words stay elsewhere in the file and the user isn't told** (review B2, reproduced in the editor). No message in any of these:
- Erase the heading "Invoice for Margaret Holloway": the name stays in the title and bookmark. Retyping the same heading does warn.
- Delete a page: the title and keywords keep the name, and an attached file stays.
- Delete "Salary 58,250 per year": the comment "Check salary 58,250 with HR" stays. The editor doesn't show comments, so the user can't know.
- Delete a link's text: its address stays.
- When there was a message, it named comments but not the attached file with the same words.

**T4. An added blank page comes out sideways** when the file's root sets the rotation (review B4, reproduced): the new page has rotation 90.

I didn't retest review B3 (freezes) and B5 (one odd page stops the export).

## The two eraser cases

- **Picture under the eraser:** only covered. The page looks erased, but the whole picture can be taken out of the file with a free tool. No message after the download.
- **Picture text partly under the eraser:** looks right and the covered letters are gone from the searchable text, but the picture still holds **the whole line**. The message says only that text was saved as a picture and "looks the same". If the eraser covers the line completely, the picture is left out, which is right.

The site copy says the eraser covers, so I don't block on these. But text under the eraser is now really removed, so people may expect the same here. Add a message, or cut the covered part out of the picture.

## Not blocking

- Signed PDF: after Download HTML, Download PDF gives no signature warning (review N2, reproduced).
- A comment icon the editor never shows appears in the download.
- Text in a standard font can come out slightly wider than in the editor (about 3 to 5% in two cases, seen in Poppler).
- 220 pages: the count jumps to "220 of 220" because it finishes in under a second.

## What passed in the real editor (Chromium)

Checked with Poppler, and by searching the file unpacked with qpdf (the bundled copy).
- Retype, delete, bold, move, replace all (15 lines), hide a layer, undo, redo.
- Delete, copy, turn and move pages; 220 pages, one deleted, in 0.7 s.
- Box, highlight, image, table, Malayalam (searchable). A table cell that grew on to a second page.
- Reload then download, download twice, rename (file name and title).
- Password file: warning, password asked again after a reload, saved unlocked. Signed file: warning, signature removed; unchanged file is byte for byte the same.
- Eraser over ordinary text: the covered letters are gone from the text, also on a page with a picture background.
- Scan with invisible recognised text: the words are removed, but the picture still shows them, as the editor does.
- 4 exported files opened again: no doubled text.
- I viewed 14 pages next to the editor. They match, apart from the points above. Poppler showed one heading too light; Apple's renderer showed it bold, as it should be.

**WebKit and Firefox:** 17 of 17 checks pass in each: open, edit, download, reload, download, Malayalam, page turn and move, password file.

**Phone (Pixel 7 in Chromium, iPhone 14 in WebKit, both emulated):** the button (44 px high), "Wait…", progress, message and signature warning all fit, with no sideways scrolling.

## Refreshed screenshots (12, light and dark)

I viewed the light version of each; the dark ones failed on the same pages.
- Desktop: `articles` (new guide pictures), `tools-pdf-pdf-editor` (new wording).
- Mobile: `home` (guide card), `articles-free-pdf-tools-guide` (updated date and wording), `tools-pdf-pdf-editor`, `tools-pdf-add-image-to-pdf` (new wording).

The desktop editor picture also gains the "What we send and what we don't" link. That is already on main; it was too small a change to fail before.

## Not tested

Real phones, Safari itself, Microsoft Word files, a real OCR scan (I made one), Adobe Reader, two tabs at once, very large files, `wrangler dev` (no server code changed).

**Gate:** back to the coder (loop 1 of 3). After the fixes, test and review run again. Commit and push need the user's permission.

# Retest

Commit `b6587a6`, 2026-12-23, Node 24. **Result: T1 to T4 and N2 are fixed. One blocking finding is left: review C1, reproduced in the editor.**

## BLOCKING

**C1. A changed phone number stays in its link, with no message.** Page text "+44 7700 900123" with a `tel:+447700900123` link. Retype the number and download: the old number is still in the link, and no message appears.

## Automatic checks

- Lint, type check, build pass. Unit tests: 1,165 of 1,165.
- Playwright: every spec that opens the PDF editor or the privacy page, plus all of `visual.spec.js` (844 tests): 828 passed, 8 skipped, 8 failed. `convert-pages` was left out.
  - 4 were `/privacy` screenshots. The two new paragraphs about the draft explain them; I viewed the light ones and refreshed all 4 (desktop and mobile, light and dark).
  - 4 are the known `blur-face` failure, one per browser, as on main.
  - A last full visual run gave 243 of 244: the phone `/articles` picture that comes and goes, as on main.

## First findings again, on files I made myself

| | Result |
|---|---|
| T1 form fields | **Fixed.** Covered whole: gone. Covered in part: value gone, outline left, user told. Shown in two places, one erased: the other keeps its value and the user is told; both erased: gone. Also right on turned, copied and picture pages, after a reload, and with a dropdown. Undoing the eraser keeps the field |
| T2 damaged file | **Fixed.** No download; print is offered and opens. A file that lists one page twice can't be opened by the editor at all |
| T3 words left behind | **Fixed** for the first cases: erased heading, deleted page, comment, attached file, 3-letter name. A deleted link goes, address included. Comments under the eraser go |
| T4 added page | **Fixed.** Upright and full size, also when the file sets a crop |
| N2 signature warning after Download HTML | **Fixed.** An unchanged signed file still downloads byte for byte, with no warning |
| Pictures under the eraser | Still only covered, but the user is now told |

## "reopen inv2 no doubled line"

**Not a fault, on either commit.** The first version of my script measured lines without their page, so equal lines on different pages looked doubled. It flags the untouched original too (25 lines). Counted per page, there are no doubled lines in 7 exports, one of them made with `053355e`.

## Needless messages and refusals

- 16 ordinary PDFs (Chrome, LibreOffice, macOS, TeX and others), a typo fix and a deleted line in each: **32 downloads, 0 messages.**
- 135 files (fixtures, the coder's samples, 70 from macOS and its apps), renamed and downloaded: **130 of 130 that opened were saved with the right number of pages; none was refused.** 5 CUPS files didn't open: they are compressed data, not PDFs. Only the two copies of the form fixture gave a message, the one about filled-in fields.
- One message was needless: deleting `jane.doe@example.com` reported "link addresses" because another link goes to `example.org`. Not blocking.

## Main pass

- Chromium: 81 of 81 checks. WebKit and Firefox: 21 of 21 each.
- Phones (emulated Pixel 7, iPhone 14, iPhone SE): a message with three notes fits and can be dismissed. On the SE it covers most of the page. The page is 10 px too wide at 320 px, as on main.
- I viewed 8 exported pages beside the editor. They match, except that filled-in values show only in the download, which the message explains.

## Not blocking

- "Only their outline is left" also appears for comment icons, which leave nothing.
- The review's C2 to C7 were not retested here.

## Not tested

Real phones, Safari itself, Microsoft Word files, a real OCR scan, Adobe Reader, two tabs at once, very large files. B3 and B5 were retested by the reviewer only.

**Gate:** the coder fixes C1, then a short check. Commit and push need the user's permission.

# Final check

Commit `609b547`, 2026-12-23, Node 24, only what changed since `e1a4263`. **Result: everything passes except F1.**

## F1. Drawings made only of straight, level edges are left behind with no message

Erase a bar chart (4 bars) or a block-letter logo (an H with right angles only) and download. It looks erased, but the drawing is still in the file and no message appears. The site says "The editor tells you when that happens" (whiteout FAQ) and the guide says the same, which isn't true here.

This was left out on purpose, so that table lines don't cause messages, but STATUS.md names only single letters (I, L, T). It meets the hold rule there ("content silently left behind" or "an untrue claim"). **Smallest fix: wording**, for example "The editor usually tells you", in `src/tools.js` and `how-to-edit-a-pdf.mdx`. Detecting such drawings can wait. No wrong file, lost work or broken page was found.

## Results

- **Automatic checks:** lint, type check, build pass. Unit tests: 1,207 of 1,207.
- **C1:** fixed. A retyped phone number with a `tel:` link now gives the "link addresses" message. An unrelated edit in the same file gives none.
- **Eraser, user is told:** curved signature, logo, QR code, barcode, photo, colour gradient, scan (7 of 7). Erasing a text line elsewhere on the first six pages gives no message.
- **Eraser, no message, as wanted:** a cell and a whole row of a ruled table, a coloured page, a card with round corners. The text is gone from the file each time.
- **Page with a picture background:** the erased half of a photo and a whole signature are plain white in the saved picture. The rest of the photo is still there.
- **Old draft with a see-through eraser:** opens with a solid patch, and the text under it is gone from the download.
- **Eraser panel:** the new text shows and the opacity slider is gone on the computer. On phones the slider is gone too, but the text is hidden.
- **Needless messages:** 16 ordinary PDFs, each with a typo fix, a deleted line and an erased line: 48 downloads, 0 messages.
- **WebKit and Firefox:** 6 of 6 checks each.
- **Playwright** (editor, tool page and visual specs, computer and phone): 422 passed, 8 skipped, 8 failed. The 8 were `tools-pdf-pdf-editor` and `tools-pdf-whiteout-pdf` (computer and phone, light and dark). The new eraser wording explains them; I viewed the light ones and refreshed all 8. `visual.spec.js` then passed 244 of 244.
- **Time to download:** 220 pages 0.7 s. A page with about 70,000 drawn shapes 1.6 to 1.8 s, with or without the eraser.

## Later work

- Show the eraser text on phones.
- Detect straight-edged drawings under the eraser.

Not tested: as in the retest above.

**Gate:** fix F1's wording or accept it. Commit and push need the user's permission.
