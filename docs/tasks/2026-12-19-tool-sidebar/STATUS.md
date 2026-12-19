# Tool sidebar (2-col layout)
Stage: 7 Deliver phases 1+2 (awaiting commit permission). Phase 3 sidebar + 4 New PDF next. Run tests with Node 24.
Request: 2-column layout on every tool page. Left column lists the other PDF tools for switching, and new tools appear there automatically.
Context: 4 tools (pdf-editor, image-to-pdf, compress-pdf, pdf-to-html). Registry in src/tools.js (no category field yet). Each page is src/pages/tools/*.astro.
Next: user answers grill questions, then write 01-brief.md.

## Related request (17:23): PDF editor has no visible way to close the current PDF / open a new one
Finding: api.reset() already exists (PdfEditor.jsx:244) but only in the command palette ("Close and clear from this browser") and the restore banner "Start over". No toolbar button. Draft persists in IndexedDB.
Awaiting: answers to sidebar Q1-7 + editor Q8-12, and whether to merge into this task.

## Related request (17:24): no native browser UI; use shadcn-style custom components
Inventory of native usage: confirm() x4 PdfEditor, x1 admin; prompt() in PdfEditor, PdfToHtml, CompressPdf, ToolEngage; type=range in 2 topic pages; type=file (hidden pickers, OS dialog unavoidable); no <select> or date inputs today.
Stack: radix-ui already installed, no Tailwind/shadcn CLI. Plan idea: shadcn-pattern AlertDialog/Dialog/Select/Popover/Calendar on radix-ui, styled with existing CSS vars, plus a promise-based useConfirm()/usePrompt().

## Scope change (17:27): migrate whole project to Tailwind + shadcn first (no regressions)
Size: ~1550 lines plain CSS (index.css 286, pdf-editor editor.css 395 + ui.css 176, 5 topic styles.css), 25 Astro <style> blocks (5 global), 48 inline style={{}} in JSX, 22 JSX files. radix-ui present.
PDF risks: (1) Canvas positions/zoom via inline style (must stay inline; Tailwind can't do runtime values). (2) Preflight reset could alter editor text overlays, contentEditable, line-heights -> pixel diffs. (3) Print/export + PDF-to-HTML output render in iframes (srcdoc) with own CSS, unaffected by Tailwind. (4) Dark mode toggle must map to shadcn tokens.
Proposed: split into phases, each its own delivery: A Tailwind v4 + shadcn setup + tokens, B shared shell/pages, C tools, D PDF editor, E topics, then sidebar + New PDF + dialogs. Visual regression screenshots before/after per page.
