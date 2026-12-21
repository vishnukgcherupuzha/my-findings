# Design (DRAFT)
- Units: model px (96dpi) -> twips x15, EMU x9525.
- Per page: `sections[]` with `page.size` = page w/h, margins 0. First paragraph holds bg `ImageRun` floating, behindDocument, at 0,0.
- Each text item -> Paragraph with `frame` (absolute position x,y, width = tw+slack, anchored to page) and a TextRun (font = PDF family name stripped of subset prefix, size half-points, colour hex).
- Download via `Packer.toBlob`. Lessons from fix.py baked in: no trailing paragraphs (no blank pages), no page-number lines spilling.
