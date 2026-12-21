# Test report
- `npm run lint`: 0 errors (no new warnings in new files). `npm run build`: passes (Node 24).
- `tests/pdf-to-word.spec.js` (desktop + mobile): pass. Checks .docx download, text present, one section per page.
- Regression: tools.spec.js, password.spec.js pass.
- Real document: SLiP workbook (14 pp) -> 14-page .docx, 2.7 MB, about 3 s in the browser. Rendered in LibreOffice and compared with the PDF: layout, fonts, colours, tables and images match. Text is editable.
- Bug found and fixed: text frames anchor to the next normal paragraph, so each page's text showed up on the next page. Fixed by putting the background paragraph last in each section.
- Known v1 limits: rotated text is skipped; a few overlapping runs (e.g. "22/10/2026" on page 1); "Course Work" and "Section D" headings start off-page in the source PDF itself; not yet checked in MS Word.
- Done modal now says 'has been downloaded', shows file name and where to find it (per browser/OS).

## Iteration 2 (user: "breaks the format in Word")
- Root cause: text lines were in Word paragraph *frames*, which Word repositions/reflows when they overlap.
- Fix: each line is now a floating DrawingML text box (wrap none, anchored to page, zero insets, no line/fill). Word cannot move these.
- Fonts: Helvetica/Times/Courier mapped to Arial/Times New Roman/Courier New; runs without a font name inherit the neighbouring run's font (fixed "22/10/2026"); width scaling only when the font is really installed.
- FreeText annotations (typed-on text, e.g. "testing" on p6) are now included as editable text (also improves PDF to HTML/editor).
- SLiP: all 14 pages compared side by side with the PDF at 70 dpi: matching. Tests: 16 + reflow pass, build passes.
- Iteration 3: text now plain paragraphs (indent + tab stops + exact spacing), no shapes/frames. PDF editor gets 'Download as Word' (top bar, Export panel, command palette); user edits flattened into background, all text editable.

## Iteration 4: real Word tables
- New `src/lib/pdf/tables.js`: finds ruling lines in the text-free background, builds grids (merged cells, per-side borders and colours), ignores single boxes and page frames. Unit tests in `tests/unit/tables.test.js` (4 pass).
- toDocx: detected grids become real Word tables (fixed layout, exact column widths, row heights at least the PDF height, cell text in cells). Their lines are erased from the background, so Word draws the borders and they move with edits. Text beside a table stays in the background.
- Symbol/Wingdings bullets mapped to Unicode; bullets join their line; cell text condensed to fit when a substitute font is wider.
- SLiP: 10 tables / 54 cells detected, 14 pages. Known: on p13 the 2nd line of one cell touches the row border.
