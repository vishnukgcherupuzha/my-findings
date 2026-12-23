# Real PDF download

- Stages 1 to 3: approved 2026-12-23 (design is in `02-plan.md`).
- Stage: 4, code: exporter and editor are both done. Next is stage 5, test.
- Lint, type check, unit tests, build and the two browser specs pass. Nothing committed.
- Branch: `topic/pdf-export`, worktree `.claude/worktrees/pdf-export`.
- **Gate:** test and review pass, then the user permits commit and push.

## Exporter (coder A), 2026-12-23
- `src/lib/pdf/exportPdf.js` with `pageTree.js`, `drawItems.js`, `itemLayout.js`, on top of the proof's `contentEdit.js`. It ends with `pruneObjects` and `rewritePdf`.
- Each changed page is read back from the finished file; one that fails is made again as a picture.
- Known limits: pictures under the eraser are covered, not cut, and so is text saved as a picture. Form fields always show on top of added items. A page turned after its table grew loses its form fields. Highlight comments are flattened on picture pages. In languages PDF.js can't read without extra data (some Japanese files), a picture page would miss the text the editor doesn't show either.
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
