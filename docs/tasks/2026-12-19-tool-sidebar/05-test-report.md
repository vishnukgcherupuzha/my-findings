# Test report (phases 1 + 2)
Node 24 required (`.nvmrc`). Run: `npm run test:e2e`.

| Check | Result |
|---|---|
| `npm run lint` | pass, 0 errors (8 warnings, 2 new: only-export-components on Button/AlertModal helpers) |
| `npm run build` | pass, 33 pages |
| Visual baselines, 43 pages x light/dark x desktop/mobile (86) | pass, pixel-identical to pre-change baselines |
| Tool flows: image-to-pdf, compress, pdf-to-html, editor | pass |
| Password PDF in compress, pdf-to-html, editor (wrong then right) | pass via new PromptModal |
| Modal: Esc cancels, focus in field, Enter submits, inline wrong-password error | pass |
| Editor Close and clear: Cancel keeps doc, confirm returns to upload | pass |
| No native dialog fired in any modal test (dialog listener throws) | pass |
| Repeat x2 for flakiness | pass |
| `grep confirm( alert( prompt(` in src | none, `no-alert` lint rule = error |
Not automated: admin Remove subscriber (needs login + local API). Checked by build + code review.

# Test report (phase 3: tool sidebar)
| Check | Result |
|---|---|
| lint / build | pass, 0 errors |
| Full Playwright suite | 106 passed |
| Visual: 70 non-tool snapshots | unchanged |
| Visual: 16 tool-page snapshots | intentionally updated (sidebar), reviewed desktop + mobile |
| Sidebar: all tools listed once, current marked aria-current, link switches tool (4 pages) | pass |
| toolGroups() covers every tool | pass |
| Editor open + PDF to HTML workspace: sidebar becomes 64px icon rail, hidden on mobile | checked by screenshot |

# Test report (phase 4: editor New PDF)
| Check | Result |
|---|---|
| lint / build | pass |
| Full suite | 114 passed, editor spec stable x2 |
| Toolbar "New PDF" and Ctrl/Cmd+O open the file picker | pass |
| Dirty doc + new file: modal Cancel / Discard / Download & close, Cancel keeps doc | pass |
| Discard opens the new PDF (incl. password flow) | pass |
| Clean doc: no confirm, opens directly | pass |
| Visual baselines (no visible change on upload stage) | unchanged |
Not automated: "Download & close" (opens the browser print dialog). Code path reuses existing printHtml + api.exported.
