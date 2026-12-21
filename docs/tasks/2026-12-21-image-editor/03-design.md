# Design: Picmend Image Editor

Mockup: `mockup.html` (open in a browser, fully clickable). Screenshots: `mock-desktop.png`, `mock-tablet.png`, `mock-phone.png`, `mock-ai-card.png`.

## Design direction (frontend-design skill)
- **Idea: "the light table".** A photographer's light box: the photo sits on a calm, neutral surface, all tools are quiet paper-coloured trays around it. The photo is the only saturated thing on screen.
- **Colour:** reuse site tokens so it feels like Picmend, not a new app.
  - `--paper` #F3F0E6 / dark #14160F (trays)
  - `--surface` #FFFDF8 (panels)
  - Canvas well: neutral grey #2A2C27 with a faint checkerboard only where pixels are transparent, so colours are judged fairly (not tinted by cream).
  - Picmend sky #3FA7C9 / #8FE3F5 = active tool + primary action (Linemend uses lime, Picmend uses sky).
  - AI violet is NOT used. AI uses the same sky plus a small "chip" icon (a phone with a spark), so AI reads as "a tool on your device", not magic.
- **Type:** Inter Variable (site font) for UI. Numbers in sliders use tabular figures. No all-caps labels.
- **Motion:** only in response to actions (panel slide, before/after wipe). One deliberate moment: on open, the photo eases from the drop point to fit.

## Layout
```
Desktop >= 1200px
+------+----------------------------------------------+-----------+
| Top: Picmend  file name    undo redo  zoom  compare | Export ▸  |
+------+----------------------------------------------+-----------+
| Rail | Tool panel  |                                | Layers    |
| icons| (Adjust:    |         CANVAS WELL            | (thumbs,  |
|  72px| sliders,    |       photo, handles           | opacity,  |
|      | presets)    |                                |  blend)   |
|      |  280px      |   [ - 100% + ] [before/after]  |  280px    |
+------+-------------+--------------------------------+-----------+
```
- **Left = what you do** (icon rail + the chosen tool's options). **Centre = photo.** **Right = what you have** (layers, history, and context properties of the selected layer).
- Tablet 768-1199px: rail stays; tool panel becomes a floating card over the canvas edge; right panel is a slide-over opened from a "Layers" button.
- Phone < 768px (Snapseed / iOS Photos pattern, thumb-first):
```
+---------------------------+
| ✕   name       ↶ ↷  Save |
|                           |
|         PHOTO             |
|      (pinch/zoom)         |
|                           |
| [ tool options sheet    ] |  <- one slider at a time, big
| ○ Crop ○ Adjust ○ Erase ▸ |  <- scrollable tool tabs, bottom
+---------------------------+
```
  Swipe left/right on the slider row to switch parameter. Press-and-hold the photo = before. Layers in a bottom sheet.

## Ease of use rules
1. Empty state = one big drop zone + "Paste" + 3 sample photos. No empty editor.
2. Every tool has a one-tap **Auto** where possible (Auto enhance, Auto straighten, Auto crop to subject).
3. Sliders: double-click / double-tap resets; drag on the label to scrub; arrow keys nudge.
4. Non-destructive by default: Apply/Cancel at the bottom of every tool panel; everything undoable.
5. Export defaults to the original format and size, shows final size before saving.
6. Touch targets 44px; hover-only affordances get a visible counterpart on touch.

## AI transparency UI
- AI tools sit in their own rail group headed "On-device AI" with a chip icon.
- **First use: `AiInfoCard`** (modal on desktop, bottom sheet on phone), before any download:
  - What it does, in one line.
  - "Runs on your device. Your photo is never uploaded."
  - Model: name, maker, licence (link), source (Hugging Face link).
  - Download: "28 MB, once. Stored in your browser so next time is instant."
  - Runs on: "Your graphics chip (WebGPU)" or "Your processor (slower)".
  - Limits: honest one-liner.
  - Buttons: **Download and use** / Not now. Checkbox: "Don't ask again for this tool".
- While working: inline progress (download MB / processing step) + Cancel.
- After: result added as a new layer named e.g. "Erased (AI)", so it is visible and reversible.
- Settings > "AI models on this device": list, size, delete each, delete all.
- Static page `/tools/image/ai-privacy` explaining the same in plain words, linked from every card.

## Architecture
```mermaid
flowchart LR
  UI[React panels] --> Store[Redux doc/layers/history]
  Store --> Stage[react-konva stage]
  Stage --> GL[WebGL2 adjust + LUT]
  UI --> AI[aiRuntime.js]
  AI --> W1[eraser.worker MI-GAN]
  AI --> W2[segment.worker SlimSAM]
  AI --> W3[bg.worker existing]
  AI --> Cache[(Cache Storage: models)]
  Store --> IDB[(IndexedDB autosave)]
  Stage --> Export[export.worker OffscreenCanvas + codecs]
```
No backend, no D1, no API changes.

## Accessibility
All tools reachable by keyboard (rail = roving tabindex, `?` shows shortcuts), sliders are native `input[type=range]` with labels and value text, canvas has a text description of layers, colour never the only signal, respects `prefers-reduced-motion` and dark/light theme.
