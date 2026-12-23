# Real PDF download: plan and design

Approved by the user on 2026-12-23 (one plan covering stages 1 to 3). Commit and push still need separate permission.

## Part B: real PDF download (`topic/pdf-export`)

**Approach:** keep the original file and change only what was edited. Untouched pages keep their original content.

New module `src/lib/pdf/exportPdf.js`, using `pdf-lib` and the bundled qpdf. No new dependency.

1. **Keep the original.** `PdfEditor.onFile` keeps a copy of the bytes, stored once in IndexedDB under its own key so autosave stays fast, and cleared whenever the draft is cleared. Each page records its source page and turns. Each original item records its starting state.
2. **Pages.** Apply delete, move, duplicate, insert and rotate to the original document, so form fields, bookmarks and links survive. Remove fields and bookmarks that point to deleted pages.
3. **Changed text.** Find the exact text-drawing commands with PDF.js's operator list, remove them from the page content, and draw the new text. **Never cover old text with a patch**, because it would still be copyable.
4. **Fonts.** Use the PDF's own font when it has every needed character, then a matching standard font, then a sharp picture of that line (for Malayalam, for example). Tell the user when a picture was used.
5. **Added items.** Draw boxes, highlights, images (with crop) and tables with `pdf-lib`, matching `itemCss` and `tableCellCss` in `convert.js`.
6. **Clean up.** Run the result through qpdf so deleted pages and removed text are truly gone from the file.
7. **Fallbacks, always explained to the user**
   - If a page's text can't be matched safely, or a table cell grew and pushed content down, that page keeps its look but uses a picture background, as it does now.
   - A draft saved before this release has no original, so it still uses print.
   - Password-protected files are saved unlocked, and digital signatures stop being valid. Warn before both.
8. **Editor.** The main button and Ctrl/Cmd P become **Download PDF**, on phones too. Print stays in the menu. "Download & close" uses the new export.
9. **Copy.** Update the print-dialog wording in `src/tools.js`, `src/tutorials.js`, `how-to-edit-a-pdf`, `how-to-sign-a-pdf`, `free-pdf-tools-guide` and `best-free-pdf-editor`, plus the affected screenshots. Word to PDF still prints, so its text stays.

**Main risk:** step 3. I'll build it first against real sample PDFs. If matching proves unreliable, I'll stop and tell you before going further.

## Verification

**Part B**
- Unit tests on `form.pdf`, `mixed.pdf`, `long-220.pdf`, `locked.pdf`, `scanned.pdf` and `table-footer.pdf`, plus new fixtures with bookmarks and subset fonts.
- An unedited export looks the same and keeps its fields, links and bookmarks.
- After an edit, the new text can be selected and the old text is nowhere in the decompressed file. The same goes for deleted pages.
- Compare exported pages with the editor view, in desktop and phone sizes.
- Open samples in Preview and Chrome. You check one in Adobe Reader.
