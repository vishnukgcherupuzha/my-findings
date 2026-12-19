# Design

## 1. Architecture
```mermaid
flowchart LR
  subgraph callers
    PE[PdfEditor.jsx] --> M
    CP[CompressPdf.jsx] --> PW
    PH[PdfToHtml.jsx] --> PW
    PE --> PW
    AD[admin/index.astro script] --> M
    TE[ToolEngage.astro script] --> M
  end
  PW[askPdfPassword(retry)] --> M
  M[ui/modal.js<br/>confirmModal / promptModal / copyModal] -->|lazy createRoot once| H[ModalHost.jsx]
  H --> AM[AlertModal.jsx<br/>radix AlertDialog]
  H --> PM[PromptModal.jsx<br/>radix Dialog]
  AM & PM --> B[Button.jsx]
```
- `modal.js` keeps a queue. Each call pushes `{kind, opts, resolve}`. ModalHost shows the head of the queue, resolves on close. One modal visible at a time.
- Root mounted into `<div id="ui-modal-root">` appended to body on first call. React is dynamically imported, so pages without modals pay nothing.

## 2. Component library `src/components/ui/`
| File | Contents |
|---|---|
| `Button.jsx` | `variant`: primary (lime), solid (dark), outline, ghost, destructive. `size`: md 40px, sm 34px. `asChild` not needed. |
| `AlertModal.jsx` | title, description, `actions: [{id, label, variant}]`, default focus on the safe action |
| `PromptModal.jsx` | title, description, label, `type` text/password, `defaultValue`, `readOnly` + copy button, error text |
| `ModalHost.jsx`, `modal.js` | imperative API |
| `Select, Slider, Switch, Segmented, Tooltip, NumberField, ColorField` | moved from `pdf-editor/ui.jsx`, unchanged code |
| `ui.css` | moved from `pdf-editor/ui.css` + new `.ui-btn`, `.ui-modal*` |
| `index.js` | barrel export |
`pdf-editor/ui.jsx` becomes `export * from "../../ui/index.js"`. `pdf-editor/ui.css` imports `../../ui/ui.css`.

## 3. API
```js
confirmModal({ title, description, actions?, tone? })   // -> Promise<string|null>  (null = Esc / overlay / Cancel)
  // default actions: [{id:"cancel",label:"Cancel"},{id:"ok",label:"OK",variant:"primary"}]
  // tone:"destructive" -> confirm button destructive
promptModal({ title, description, label, type, defaultValue, confirmLabel, error }) // -> Promise<string|null>
copyModal({ title, value })                               // read-only field + Copy button
askPdfPassword(retry)                                     // wraps promptModal(type:"password"), retry shows "Wrong password"
```

## 4. Call-site mapping
| Where | Now | New |
|---|---|---|
| PdfEditor:60 images over dirty doc | confirm | confirmModal "Replace this document?" Cancel / Open images |
| PdfEditor:72 open new PDF | confirm | confirmModal Cancel / Open new PDF (Phase 4 upgrades to 3-action) |
| PdfEditor:244 close and clear | confirm | destructive "Close this PDF?" Cancel / Close and clear |
| PdfEditor:385 restore banner Start over | confirm | destructive "Start over?" Cancel / Start over |
| PdfEditor:81, Compress:39, PdfToHtml:27 | prompt | askPdfPassword |
| admin:107 | confirm | destructive "Remove subscriber?" |
| ToolEngage:99 copy fallback | prompt | copyModal |

## 5. Modal UI
- Overlay: `position:fixed; inset:0; z-index:100` (above editor palette 50 and FAB 30), `rgba(20,22,15,.35)` + `blur(2px)` (same as editor palette scrim).
- Card: `var(--surface)`, `1px var(--hairline)`, radius 20px, `var(--shadow)`, width `min(440px, calc(100vw - 32px))`, padding 24px.
- Title: Inter 700 20px, `-0.02em`, `var(--ink)`. Description: 14.5px/1.55 `var(--ink-2)`.
- Actions: right aligned row, gap 8px, stacked full width under 480px. Primary = lime pill like `.btn.primary`, destructive = `#C2410C` text on `color-mix` tint (dark: `#FB923C`).
- Input: same as `.ui-select` (34px... use 40px in modal), radius 10px, accent focus ring.
- Motion: fade 120ms overlay, card scale .96 -> 1 160ms, none under `prefers-reduced-motion`.
- A11y: radix focus trap, Esc = cancel, Enter submits prompt, focus returns to trigger, `aria-describedby` on description.

## 6. Tool sidebar (phase 3)
- `src/tools.js`: add `category: "PDF"` to each tool and export `TOOL_GROUPS` (ordered list of categories).
- `src/layouts/ToolLayout.astro` (props `slug`, `title`, `sub`, `wide?`) wraps `Base`. Grid `248px 1fr`, gap 32px, max-width 1320px. Replaces duplicated `<main class="tool">` markup in the 4 pages.
- `ToolNav.astro` (static, no JS): group label (`.label` mono style like "TOOLS / PDF"), links with lucide icon 18px + name + tag chip. Active: `var(--sage-soft)` bg + `aria-current="page"`. Sticky `top: 96px`.
- Under 900px: horizontal scroll row of pill links above the tool, active scrolled into view.
- PDF editor (`wide`): 64px icon rail with tooltips, editor keeps max width.
- Title and description move into the right column.

## 7. Editor New PDF (phase 4)
- Toolbar: `FilePlus` icon button left of share, tooltip "New PDF (Ctrl/Cmd+O)". Also command palette entry "New PDF".
- Flow: not dirty -> open picker. Dirty -> confirmModal actions Cancel / Discard / Download & close(primary). Download & close runs existing save-as-PDF, then reset, then picker.
- Drop PDF on open editor -> same modal, then load the dropped file.

## 8. Tests
`tests/modal.spec.js`: editor Start over (cancel + confirm), password PDF retry in all 3 tools, admin skipped if needs auth (unit-level render instead). Visual snapshots of modal light/dark.
