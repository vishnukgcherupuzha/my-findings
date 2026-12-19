# Plan

## Key design choice
One imperative API usable from React AND plain Astro `<script>` code (admin, ToolEngage):
`confirmModal(opts) -> Promise<actionId|null>` and `promptModal(opts) -> Promise<string|null>`.
It lazily mounts a single React root (`<ModalHost/>`) on `document.body` and renders radix `AlertDialog` / `Dialog`. No provider needed in callers.

## Steps
### Phase 1: safety net (Playwright)
1. `npm i -D @playwright/test`, `playwright.config.js` (webServer `astro dev`, chromium, desktop + mobile).
2. `tests/visual.spec.js`: every route from the sitemap list (home, articles, tools, each tool, about, topics), light + dark.
3. `tests/tools.spec.js`: upload fixture PDF/image to each tool, assert output appears / download fires. Fixtures in `tests/fixtures/` (small PDF, password PDF, PNG).
4. Capture baselines on current code. Script `npm run test:e2e`.

### Phase 2: component library + no native dialogs
5. `src/components/ui/` : move `pdf-editor/ui.jsx` + `ui.css` pieces (Select, Slider, Switch, Segmented, Tooltip, NumberField, ColorField) to `ui/*.jsx` + `ui/ui.css`. `pdf-editor/ui.jsx` re-exports from there so editor imports are unchanged. Pixel-identical (same CSS).
6. Add `ui/Button.jsx` (variants primary lime / secondary / ghost / destructive, matching existing buttons), `ui/AlertModal.jsx`, `ui/PromptModal.jsx`, `ui/modal.js` (imperative API), `ui/modal.css` (site tokens, overlay blur, light/dark, reduced-motion).
7. Replace call sites:
   - PdfEditor.jsx:60, :72, :244, :385 -> `await confirmModal` (244/385 destructive).
   - PdfEditor.jsx:81, CompressPdf.jsx:39, PdfToHtml.jsx:27 -> shared `askPdfPassword(retry)` built on `promptModal({type:"password"})`. Cancel keeps current behaviour.
   - admin/index.astro:107 -> confirmModal (destructive).
   - ToolEngage.astro:99 -> promptModal read-only with Copy button.
8. `.oxlintrc.json`: `no-alert: error`.
9. Playwright tests for modals: open, Esc cancels, Enter confirms, focus returns, password retry flow.

### Phase 3: tool sidebar
10. `category` field in `src/tools.js` (all "PDF" now). `ToolLayout.astro` with `<ToolNav>` (grouped, current highlighted, sticky, mobile scroll tabs, icons-only on editor). Move the 4 tool pages onto it.

### Phase 4: editor New PDF
11. Toolbar "New PDF" button + File menu item + Cmd/Ctrl+O. If dirty: AlertModal with Download & close / Discard / Cancel. Drop PDF onto open editor -> same modal.

## Risks
- Moving ui.jsx breaks editor imports -> re-export shim, visual diff on editor.
- Modal z-index vs editor panels/Feedback bar -> modal layer above all, tested.
- Imperative React root inside Astro scripts -> React already bundled, admin page checked in test.
- Flaky screenshots (fonts, animations) -> wait for fonts, disable animations, small threshold.

## Rollback
Each phase is one commit. `git revert` that commit.
