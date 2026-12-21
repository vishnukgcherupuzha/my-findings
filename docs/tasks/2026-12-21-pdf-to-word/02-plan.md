# Plan (DRAFT)
1. Add `docx` npm dep (MIT), lazy-loaded only on this page.
2. `src/lib/pdf/toDocx.js`: `extractPdf()` -> `docx` Document (section per page, bg ImageRun behind doc, text frames per line).
3. `src/components/tools/pdf/PdfToWord.jsx` modelled on `PdfToHtml.jsx`.
4. Page `src/pages/tools/pdf/pdf-to-word.astro`, tools.js entry.
5. Playwright test: upload fixture PDF, download docx, assert page count and text.
