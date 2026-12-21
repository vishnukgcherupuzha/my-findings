# Brief: Linemend PDF to Word (v1, basic) - DRAFT, awaiting confirmation

## Goal
Convert a PDF to a .docx entirely in the browser (no upload), looking like the original, same idea as the Python pdf2docx + fix.py prototype in `pdf2word/`.

## v1 scope (basic)
- New tool page `/tools/pdf/pdf-to-word` (+ entry in `src/tools.js`, status "live", tag "New · Beta").
- Flow: drop PDF -> progress -> download `<name>.docx`. Same 50 MB limit and password handling as PDF to HTML.
- Output, one Word page per PDF page (same page size, zero margins):
  - page graphics (images, boxes, lines) = full-page picture behind text (reuse `extractPdf` text-free background),
  - every text line = editable text placed at its exact position (floating text box), with font name, size, colour.
- Text-based PDFs only. Scanned pages come out as picture-only, with a warning.

## Out of scope for v1 (later iterations)
Reflowed paragraphs, real Word tables, OCR, embedding fonts, editable-structure mode.

## Acceptance
- SLiP workbook converts to 14 pages, no blank pages, text selectable/editable in Word and LibreOffice, visually matches PDF.
- `npm run lint`, `npm run build` pass, Playwright test for the page.
