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
