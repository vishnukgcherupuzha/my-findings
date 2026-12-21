# Picmend Image Editor: research and plan

Goal: a modern, fully in-browser image editor at `/tools/image/image-editor`, sibling of the Linemend PDF editor. Nothing uploaded. Reuse existing pieces: `src/lib/image/core.js`, `bg.worker.js` (transformers.js + ORT Web), `pdf-editor/ColorPicker.jsx`, icon rail, Redux store pattern, `heic2any`, `exifr`.

## Architecture

| Layer | Choice | Why |
|---|---|---|
| Document model | Our own Redux slice: `{ width, height, layers[], history }` | Same pattern as PDF editor, undo/redo via patches, autosave to IndexedDB |
| Scene / interaction | **Konva + react-konva** | React bindings, layered rendering (static vs interactive), transformer handles, touch. Fabric is the alternative if we want inline canvas text + SVG export, but we already use React everywhere |
| Pixel adjustments | **WebGL2 fragment shaders** (custom, ~1 shader per op) with Canvas2D fallback | Real-time sliders on 24 MP photos. Konva filters are CPU and too slow for full-res |
| Heavy ops | **Web Workers + OffscreenCanvas** | Export, big blurs, codecs, AI never block UI |
| Codecs | Native `canvas.toBlob` (JPEG/PNG/WebP), **jSquash** wasm (AVIF, MozJPEG, OxiPNG, JXL) lazy-loaded, `heic2any` for HEIC input | Matches Compress/Convert tools |
| AI | **ONNX Runtime Web**, WebGPU first, WASM fallback, models from HF CDN, cached | Already proven in BgRemover. Cloudflare 25 MiB asset limit means CDN-hosted wasm/models (as today) |

Layer types: raster (image bitmap + mask), text, shape, drawing (strokes), adjustment (non-destructive filter stack), group.

## Feature list (all browser-feasible)

### P1: MVP (ship first)
- Open: drag/drop, paste from clipboard, file picker, HEIC, multiple images as layers. Read EXIF (exifr), auto-orient.
- Viewport: zoom/pan (wheel, pinch, space-drag), fit, 100%, rulers optional.
- Crop with aspect presets (1:1, 4:5, 16:9, story 9:16, custom), straighten/rotate, flip.
- Resize canvas and image (reuse ResizeImage logic).
- Adjust (WebGL): exposure, brightness, contrast, highlights, shadows, whites/blacks, saturation, vibrance, temperature, tint, hue, sharpen, clarity, vignette, grain, blur.
- Filters / presets (LUT-based, 1 shader), with intensity slider.
- Text: fonts (system + Fontsource we bundle), stroke, shadow, background pill, alignment.
- Shapes, arrows, lines; freehand brush/highlighter; emoji/stickers.
- Annotate: blur / pixelate brush and rectangle (redact faces, plates).
- Layers panel: reorder, opacity, blend modes (Canvas2D `globalCompositeOperation`), lock, hide.
- Undo/redo, history panel, autosave to IndexedDB, keyboard shortcuts (reuse Palette.jsx command palette).
- Export: PNG/JPEG/WebP/AVIF, quality, size target, strip metadata toggle, copy to clipboard, Web Share API on mobile.

### P2: Pro tools
- Curves and levels (per channel), HSL per-colour, histogram (worker).
- Selections: rect, ellipse, lasso, magic wand (flood fill w/ tolerance), feather, invert; layer masks.
- Clone stamp, healing brush (classical patch fill), dodge/burn, eraser.
- Gradient tool, fill, eyedropper (native `EyeDropper` API in Chromium, canvas fallback).
- Frames, borders, rounded corners, drop shadow, background colour/gradient (social mockups).
- Collage / templates, social size presets.
- Watermark (reuse PDF watermark ideas), batch apply same edits to many images (BatchTool).
- Project file: `.picmend` (zip of JSON + layer PNGs) to reopen later.

### P3: On-device AI (lazy, opt-in download with progress, like BgRemover)
| Feature | Model | Size | Notes |
|---|---|---|---|
| Remove background | ormbg / MODNet (existing) | 13-44 MB | Already in bg.worker.js |
| Object eraser (magic eraser) | **MI-GAN** (MIT) fast, **LaMa** (Apache-2.0) HQ | ~28 MB / ~62-110 MB | Paint mask, 512px crop around hole, composite back so unmasked pixels stay byte-identical |
| Click-to-select object | SAM / SlimSAM via transformers.js | ~15-40 MB | Powers smart selection + masks |
| Upscale 2x/4x | Swin2SR or Real-ESRGAN ONNX, tiled | 5-20 MB | Tile to avoid GPU OOM |
| Face blur | MediaPipe BlazeFace | <1 MB | Auto privacy redaction |
| Auto enhance | Classical (histogram stretch + WB) | 0 | No model needed |
| OCR / copy text | Tesseract.js or PP-OCR | ~10 MB | Optional |

## Risks
- Memory: 48 MP photos = ~190 MB per RGBA layer. Cap working resolution, keep full-res only for export, use `ImageBitmap` and `close()`.
- iOS Safari: canvas area limit (~16.7 MP), no WebGPU on older versions. Downscale and fall back to WASM.
- WebGPU threaded wasm needs COOP/COEP; we already run single-thread asyncify, keep that.
- Model licences: stick to MIT/Apache (MI-GAN code MIT, check weights licence; LaMa Apache-2.0).

## Build order
1. Shell: page, icon rail, viewport, Redux document, open/export, undo. (reuse pdf-editor layout + CSS tokens)
2. Crop/rotate/resize + WebGL adjust pipeline + presets.
3. Text, shapes, draw, blur/pixelate, layers.
4. AI: move BgRemover into editor as a tool, then object eraser (MI-GAN), then SAM select, upscale.
5. P2 pro tools. SEO landing pages per feature (crop-image, add-text-to-image, blur-image, remove-object...) all deep-linking into the editor with a preselected tool, like Linemend.
6. Tests: vitest for pure pixel ops (golden images), Playwright e2e + visual baselines.
