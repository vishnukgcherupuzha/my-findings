# Brief: shared shadcn-style UI components + AlertModal, then tool sidebar and editor "New PDF"

Branch: `topic/ui-components`. One commit per phase, each after user approval.
Tailwind + shadcn migration ABORTED by user (17:35): too risky for current styles.

## Goal
Build our own shadcn-style component library (copy the shadcn pattern: radix-ui primitives + our existing CSS and design tokens, no Tailwind) and use it everywhere. No native browser alert/confirm/prompt.

## Approach
- New `src/components/ui/` library, one file per component, styled with our CSS variables so the look stays identical.
- Seed it from components that already exist inside the PDF editor (`pdf-editor/ui.jsx`: Select, Slider, Switch, Segmented, Tooltip, Popover, NumberField, ColorField) by moving them out, so they can be reused.
- New: `AlertModal` (radix AlertDialog) with a promise API `await confirmModal({title, body, actions})`, plus `PromptModal` for text input. Variants: confirm, destructive, info, 3-action (e.g. Download & close / Discard / Cancel).
- Replace every confirm()/alert()/prompt(): PdfEditor (4 confirm + 1 prompt), admin (1 confirm), PdfToHtml, CompressPdf, ToolEngage (prompt).
- Lint rule bans confirm/alert/prompt.

## Then (defaults assumed, confirm or change)
- Tool sidebar (Q1-7): all tools, current highlighted, grouped by new `category` in `src/tools.js`, icon + name + tag, scrollable tabs on mobile, sticky, collapsed to icons on the PDF editor, title in right column.
- Editor "New PDF" (Q8-12): toolbar button + File menu, AlertModal with Download & close / Discard / Cancel, drop-to-replace, Cmd/Ctrl+O.

## Phases
1. Playwright + baseline screenshots of current UI (kept from Q21 as a safety net)
2. `src/components/ui/` library + AlertModal/PromptModal, replace all native dialogs, lint rule
3. Tool sidebar
4. Editor New PDF

## Acceptance
- lint, build, Playwright green. Screenshots unchanged except intentional new UI.
- No `confirm(`, `alert(`, `prompt(` in src. Dialogs keyboard accessible (Esc, focus trap), work in light and dark.
- PDF editor and converters behave exactly as before.

## Out of scope
Tailwind, shadcn CLI, redesign, deploy.
