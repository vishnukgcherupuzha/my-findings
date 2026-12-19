# Brief + design: full-screen workspace for Image to PDF and Compress PDF (18:02)

## Goal
After a file is added, Image to PDF and Compress PDF switch to the same full-screen workspace as PDF to HTML:
the page stops scrolling, the site sidebar shrinks to the 64px icon rail, and the tool uses the whole screen.
The left panel holds the file info, the tool's options and the main action. The right side shows the pages.
The upload screen (before a file is added) stays as it is now.

## Shared pattern (same family as PDF to HTML / editor)
```
 rail | left panel 340px                 | viewer (rest of screen)
 64px | Tools / Image to PDF             | top bar: page 1 of 3   − 100% +  Fit page  Fit width
      | <file name / 3 images>           |
      | meta: 3 pages, 2.1 MB            |      [ page ]
      | [ Download PDF ]   (lime)        |      [ page ]
      | options (segmented controls)     |      [ page ]
      | thumbnails (pages)               |
      | [ Add more / Compress another ]  |
```
- Same markup and CSS classes as PDF to HTML (`.p2h.ws`, `.side`, `.thumbs`, `.viewer`, `.vbar`), moved into a shared `workspace.css`, so all three look identical and later changes apply to all.
- Drag and drop works on the whole workspace, same "hot" state as PDF to HTML.
- Under 900px: stacks like PDF to HTML on mobile today (panel on top, viewer below).

## Image to PDF workspace
- Left: "3 images, 3 pages", Download PDF (lime), Edit in PDF editor, Page size / Orientation / Margin as segmented controls, thumbnails list (drag to reorder, move up/down, remove), "Add images" tile, "Start over" (asks with AlertModal).
- Viewer: the pages exactly as they'll appear in the PDF (page size + margin applied), scrollable, click a thumbnail to jump. Zoom and fit like PDF to HTML.

## Compress PDF workspace
- Left: file name, big "-62%" and "4.1 MB -> 1.6 MB", Download PDF (lime), level picker (4 levels, re-compresses on change, as today), notes (already optimal, password), thumbnails, "Compress another PDF".
- Viewer: pages of the compressed PDF rendered with pdf.js, so users can check quality before downloading. Toggle "Original / Compressed" in the top bar to compare.

## Out of scope
Upload screens, PDF editor, PDF to HTML behaviour (only its CSS moves to the shared file, snapshots must stay identical).

## Tests
- Existing flows keep passing (download names, password, re-compress on level change).
- New: workspace opens full screen (no page scroll, rail visible), thumbnail click scrolls viewer, reorder in Image to PDF changes page order, Original/Compressed toggle.
- PDF to HTML snapshots unchanged after the CSS move.
