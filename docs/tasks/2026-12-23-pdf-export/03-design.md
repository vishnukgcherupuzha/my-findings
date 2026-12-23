# Real PDF download: design

The proof passed (04-proof.md), so the approved plan continues. Two coders work in this worktree at the same time. Each edits only their own files.

## Page model (editor owns it, exporter reads it)
- `doc.srcId`: key of the original bytes. Missing on image hand-offs and on drafts saved before this release.
- `page.src = { index, rot, items }`: page number in the original (0-based), clockwise degrees turned since opening (0, 90, 180, 270), and the item list exactly as `extractPdf` returned it (same object references, so it costs little). Added blank pages have no `src`.
- `doc.renamed`: true once the user has changed the name. The exporter then writes `model.title` as the PDF title too (Info and XMP). Otherwise the original title stays.
- `item.oid`: the item's id when the file was opened. Kept by `duplicatePage`, `rotatePage` and reflow. Dropped by `duplicate` (a copy is a new item).
- An original item is unchanged when its `oid` is in `src.items`, it isn't `hidden`, and its drawn properties match the original after turning it by `src.rot`. Missing or hidden means removed.

## Exporter: `src/lib/pdf/exportPdf.js` (coder A)
`exportPdf({ model, source, password, renderText, onProgress }) -> { bytes, notes }`
- `model` is the editor document, `source` a Uint8Array of the original (or null: build from the model alone).
- `notes`: `{ pictureText: n, picturePages: [n], keptWords: [], unlocked: bool, signatureBroken: bool }`, page numbers 1-based as in the result. `keptWords` lists where removed words may still be: "bookmarks", "title", "comments", "form fields".
- `renderText(item) -> { png, x, y, w, h } | null`: px from the item's corner, before it is turned or stretched. Invisible letters are laid over the picture, so its text can still be selected and searched.
- An unchanged file comes back byte for byte (its signature stays valid), unless it had a password.
- Letters under the eraser are taken out of the page. Pictures under it are only covered.
- Optional: `convertImage(src) -> PNG bytes`; `pdfjs` and `wasmUrl` are only needed outside the browser.
- `inspectSource(bytes, password) -> { encrypted, signed }` lets the editor warn before saving.
- Throws only if no correct file can be made. Never returns a file that failed `verifyPageText`: such pages use the picture fallback.

## Editor and copy (coder B)
Keeping the original, the page model fields, the button, menu, shortcuts, messages, "Download & close", and all site wording.

## Privacy
- The original is stored only while there is a draft, and goes when the draft goes.
- Removed text must not survive in page content, bookmarks, title, comments or attachments that the edit made stale. Where the old words remain somewhere the editor doesn't edit (bookmark titles, document title, comments), tell the user instead of silently changing it.

## Notes from coder B for the exporter (2026-12-23)
- `renderText(item) -> Promise<{ png: Uint8Array, x, y, w, h } | null>`. The picture holds only the letters and underline, in the item's colour, on a transparent canvas. `x, y, w, h` are page px in the item's own frame: from its top-left corner, **before** `rotate(angle) scaleX(sx)`, so the exporter applies the same transform as `itemCss`. The exporter also draws `item.bg` and applies `opacity`. Null means nothing to draw.
- `onProgress(done, total)`: pages finished and pages in the result.
- `inspectSource` and `exportPdf` throw an error with `code: "wrong-password"` when the password is missing or wrong. The password is never stored, so after a reload the editor asks for it again.
- **A page with a `bg` but no `src` uses its `bg` (and `slices`) as a picture background.** That is a continuation page, or a page that was reflowed and then turned (the turn bakes the slices into `bg`, so the original page content no longer fits). A page with neither is blank.
- A page that has `src` but whose `slices` moved or stretched also needs the picture background: some slice has `fill`, or `sy !== y`, or the slices no longer cover the whole page.
- An `oid` can appear on a page whose `src.items` doesn't have it (text pushed on to a continuation page). Treat it as added there and removed from its first page.
- With no `source`, the editor only calls `exportPdf` when no page has a `bg` (Image to PDF hand-offs).
- `notes.keptWords` (`"bookmarks" | "title" | "comments" | "form fields"`) is shown as a sentence; "title" is worded as "hidden title details".
- Autosave cost of `page.src.items`: no measurable cost while lines are unedited, because IndexedDB keeps shared references, also after a reload. Worst case, every one of 11,000 lines edited on 220 pages: 15 ms becomes 20 ms per save.
- Print never clears the draft, on any device, because the browser doesn't say whether anything was saved.
