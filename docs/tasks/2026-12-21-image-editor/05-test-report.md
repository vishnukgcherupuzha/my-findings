# Test report: Picmend Image Editor (Phase A + Remove BG)

| Check | Result |
|---|---|
| `npm run lint` | 0 errors |
| `npm run build` (Node 24; Node 22.13 is below Astro's minimum) | pass, 85 pages |
| Vitest (`tests/unit/image-editor.test.js` 21 new, all 220) | pass |
| Playwright `tests/image-editor.spec.js` desktop + mobile (6) | pass |
| Playwright tool-nav, tools, tool-layout, privacy-tools (176) | pass |
| Visual baselines `/tools` + `/tools/image/*` | updated (new tool card / editor page) |
| Visual: 6 mobile failures (privacy/*, qr-code) | pre-existing on clean HEAD, not caused by this change |

## Verified in a real browser (screenshots in `shots/`)
- Open JPG, auto enhance, filters, text, arrow, blur box, square crop, export JPG 1067×1067 (57 KB), reload restores 4 layers.
- Desktop 1440, tablet 1024 (floating options + layers drawer), phone 390 (bottom tool bar + sheet, no horizontal scroll), dark mode.
- **Real on-device background removal** ran end to end (ORMBG via WebGPU/WASM).
- **Network audit:** zero POST/PUT or request bodies in any flow. During AI only GETs to huggingface.co, hf CDN (model) and jsdelivr (ONNX runtime). The photo never leaves the tab.
- AI card shows before any model request (asserted: no HF/jsdelivr request until user agrees).

## Bugs found and fixed during testing
1. Crop handles invisible: icon sizing rule hit the canvas overlay SVG. Scoped to `svg.lucide`.
2. Photo slightly clipped on tablet: fit padding now matches CSS padding per breakpoint.
