# STATUS
Phase 0 done (lead): foundation on topic/veilmend (brand module, tokens, Base, Nav, placeholder logo/mark, tool entries). Contract and ownership in 03-design.md.
Phase 1+2: agents A-J starting in their own worktrees.
Open for the user: OCR dependency (tesseract.js) for the Screenshot scrubber.
Package D (site-wide, topic/veilmend-d): done. Home feature, /tools order + logo, category slot (VeilmendHub mounted), ToolNav Veilmend sections, Aside/About labels, ToolEngage pill dodges controls on privacy tools, callout brand, articles group, OG mark. Lint + build pass. Shots: shots/d-*.png.

## Update 2026-12-21 (lead)
- All packages A–J merged into topic/veilmend. Engine (B) security rounds 1–2, tools F/G/H/I security rounds fixed.
- Redact PDF: after 3 security loops, decision = flatten every page always (no vector path).
- Main (image editor AI + button fix) merged into topic/veilmend.
- User tested the preview and approved merge + deploy once content is finished; independent K/L/M review skipped at the user's choice.
- In progress: 5 agents verifying VERIFY claims and adding screenshots in the 4 new guides + remove-location-from-photos.
- Next: lint, build, unit, e2e; refresh visual baselines (pages changed on purpose; /tools/image baseline predates the Picmend hub); merge into main, push, deploy.
- Known limits: Screenshot scrubber face finding off (faces.js now on main; wire later). OCR English only. Redact PDF output is images (no selectable text).
