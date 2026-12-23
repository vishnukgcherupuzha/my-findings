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
