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
