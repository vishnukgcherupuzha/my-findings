# Review (phases 1 + 2)
No BLOCKING findings.
- NIT: tests/__screenshots__ is ~30 MB in git. Acceptable for now, could move to Git LFS later.
- NIT: ToolEngage copy fallback lazy-imports React only on clipboard failure, so no cost on normal pages.
- OK: `ui.jsx`/`numGesture.js` re-export shims keep all editor imports unchanged. CSS moved with identical rules and import order (visual tests confirm).
- OK: editor open-new-PDF confirm now skipped on password retry (previously re-asked after a wrong password).
- OK: modal z-index 100/101 above editor palette (50) and share bar (30). Radix focus trap and Esc.
- OK: security, password value never logged or stored, input `autocomplete=current-password`.

# Review (phase 3)
No BLOCKING findings.
- OK: 4 tool pages lost ~60 lines of duplicated shell markup/CSS into ToolLayout. Per-page crumbs and subtitles kept as before.
- OK: Sidebar is static HTML (crawlable links), no JS except scrolling the active mobile pill into view.
- NIT: tag chip shows "New" from tag "New · Beta". Fine while every tool shares the tag.

# Review (phase 4)
No BLOCKING findings.
- OK: confirm uses `dirty` (edits not in a downloaded file) instead of undo history, so a just-downloaded doc no longer asks.
- OK: one path for picker, shortcut, palette and drag and drop (all go through onFile -> confirmLeave).
- NIT: Ctrl/Cmd+O overrides the browser's "Open file", intentional and only while the editor is open.

# Review follow-up (user, 17:53)
Done: removed "More free tools" from ToolAbout (sidebar has the same crawlable links), hid the "New" chip when every tool shares the same tag, hid the duplicate "Tools / PDF" crumb on desktop (sidebar label says it). Mobile keeps the crumb.
Suggested, not done: align About/FAQ and share/feedback cards with the tool column; landscape image thumbnails sit lower than the 3:4 "Add images" tile; floating Share/Feedback pill overlaps content at the bottom right.
