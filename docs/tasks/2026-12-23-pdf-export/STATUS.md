# Real PDF download

- Stages 1 to 3: approved 2026-12-23 (design is in `02-plan.md`).
- Stage: 4, loop 2 of 3: second review (C1 to C5, C7) and the eraser findings are fixed. Next is stage 5 again, then review.
- Lint, type check, unit tests, build and the two browser specs pass. The fixes are not committed.
- Branch: `topic/pdf-export-fixes`, worktree `.claude/worktrees/pdf-export-fixes`, on top of `b6587a6`.
- **Gate:** test and review pass, then the user permits commit and push.

## Exporter (coder A), 2026-12-23
- `src/lib/pdf/exportPdf.js` with `pageTree.js`, `drawItems.js`, `itemLayout.js`, on top of the proof's `contentEdit.js`. It ends with `pruneObjects` and `rewritePdf`.
- Each changed page is read back from the finished file; one that fails is made again as a picture.
- Known limits: pictures and drawings under the eraser are covered, not cut, and so is text saved as a picture. Form fields always show on top of added items. A page turned after its table grew loses its form fields. Highlight comments are flattened on picture pages. In languages PDF.js can't read without extra data (some Japanese files), a picture page would miss the text the editor doesn't show either.
- Not tested: Microsoft Word files, a real OCR scan, Adobe Reader.

## Editor and copy (coder B), 2026-12-23
- Done: original kept with the draft, page model fields, Download PDF button and shortcut, Print in the menu, warnings and notes, `renderText`, site wording, screenshots, tests. Checked against the real exporter.
- Open: `convert-pages.spec.js` mobile screenshots fail, and fail the same way at HEAD.

## Review (stage 6), 2026-12-23
- 5 blocking findings, B1 to B5 in `06-review.md`. Next: back to stage 4, then test and review again.

## Test (stage 5), 2026-12-23
- Fail: 4 blocking findings, T1 to T4 in `05-test-report.md`. T1 (eraser over a form field) is new; T2 to T4 match B1, B2 and B4.
- Lint, type check, unit tests and build pass. The 19 other Playwright failures are the same on origin/main. 12 screenshots refreshed, not committed.
- Next: coder fixes T1 and B1 to B5 (loop 1 of 3), then test and review again.
## Fixes after test and review (coder A), 2026-12-23
- Fixed: B1 to B5, T1 to T4, N1 to N4, N6, N7, and a message when the eraser covers part of a picture. Tests: `tests/unit/export-pdf-safety.test.js`, plus two in `tests/pdf-download.spec.js`.
- Left as it is: comment icons the editor doesn't show still appear in the download; standard-font text 3 to 5% wider in Poppler; N5; drawings (not pictures) under the eraser are covered without a message.

## Second review, 2026-12-23
- One blocking finding left, C1 in `06-review.md` (a changed phone number stays in its link, with no message). Next: coder fixes C1, then a short check.

## Retest (stage 5), 2026-12-23
- T1 to T4 and N2 fixed in the real editor. C1 reproduced there and still blocks. No needless messages in 32 simple edits; none of 130 files refused. 4 `/privacy` screenshots refreshed, not committed. Details: "Retest" in `05-test-report.md`.
- Left as it is: comment icons the editor doesn't show still appear in the download; standard-font text 3 to 5% wider in Poppler; N5.

## Fixes after the second review (coder A), 2026-12-23
- Fixed: C1 to C5, C7, address matching, message wording, site copy. Drawings under the eraser are now reported (`artwork.js`), and the picture of a picture page is wiped.
- Left: C6. One straight-lined outlined letter (I, L, T) by itself under the eraser gives no message.
- Known: a partly erased stamp or button with a picture is reported as covered, not cut.
