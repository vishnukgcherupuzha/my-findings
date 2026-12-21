# Plan: Picmend Image Editor

## Phase A: Core (MVP)
1. Page `src/pages/tools/image/image-editor.astro`, component `src/components/tools/image-editor/ImageEditor.jsx` (client:only react).
2. Store `image-editor/state/` (Redux Toolkit slice: doc, layers, selection, tool, history; redux-persist to IndexedDB like pdf-editor).
3. Render: `react-konva` stage (layers, transformer, touch gestures). Adjustments via a small WebGL2 pipeline `src/lib/image/gl/` (one uber-shader + 3D LUT for presets), Canvas2D fallback.
4. Tools: Crop/rotate/flip/straighten, Resize, Adjust, Filters, Text, Draw, Shapes/arrows, Redact (blur/pixelate), Layers, Export (reuse `src/lib/image/core.js`).
5. Undo/redo, shortcuts, command palette (reuse Palette pattern), paste/drag-drop, HEIC.

## Phase B: On-device AI (all in `src/lib/image/ai/*.worker.js`, shared `aiRuntime.js`)
| Tool | Model | Download | Licence |
|---|---|---|---|
| Remove background | ormbg / MODNet (existing) | 44 / 25 MB | Apache-2.0 |
| Magic eraser | MI-GAN `andraniksargsyan/migan` | 28 MB | MIT |
| Smart select | SlimSAM `Xenova/slimsam-77-uniform` (quantized) | 14 MB | Apache-2.0 |
| Upscale 2x | Swin2SR lightweight (q4f16) | 4 MB | Apache-2.0* |
| Auto face blur | MediaPipe BlazeFace | <1 MB | Apache-2.0 |
| Auto enhance | none (classical maths) | 0 | n/a |
*verify licence before ship. LaMa (208 MB) rejected: too big for phones.
Plus `AiInfoCard`, `AiChip`, model cache manager, `/tools/image/ai-privacy` page.

## Phase C: Pro
Curves/levels/HSL, histogram, selections + masks, clone/heal, gradient, eyedropper, frames/borders, templates/collage, batch, `.picmend` project file.

## Files touched
New: above folders, `src/assets/tool-icons/image-editor.svg`, tests. Edited: `src/tools.js`, Picmend nav/hub, `package.json` (+konva, react-konva).

## Risks
Memory on iOS (16.7 MP canvas cap: work on a downscaled proxy, export full res in tiles). WebGPU missing: WASM fallback, slower, we say so. Bundle size: lazy-load every tool and every worker.

## Tests
Vitest: pure pixel ops, history reducer, crop maths. Playwright: open/edit/export flow at 3 viewports, visual baselines, network log asserts no image upload, AI card shows before download.

## Rollback
Self-contained route; remove page + tools.js entry.
