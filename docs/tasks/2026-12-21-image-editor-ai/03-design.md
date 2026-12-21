# Design: Picmend editor AI tools

## Facts verified before design
- MI-GAN `migan_pipeline_v2.onnx` (loaded and run locally): inputs `image` uint8 `[1,3,H,W]` RGB and `mask` uint8 `[1,1,H,W]`; output `result` uint8 `[1,3,H,W]`. Any H and W. **Mask 0 = fill this, 255 = keep.** Pre and post processing are inside the model.
- `@mediapipe/tasks-vision` (Apache-2.0): wasm is 9.6 MB, under the 25 MiB limit, so it is served from our own site, not a CDN.
- `onnxruntime-web` 1.31 and `@huggingface/transformers` 4.3.2 are installed. The ONNX wasm stays on jsDelivr as in `bg.worker.js` (27 MB, over the limit).

## Files
| File | Change |
|---|---|
| `src/lib/image/editor/ai.js` | Model facts, `fetchModel()`, `findFaces()`, `eraseArea()`, `upscale2x()` wrappers |
| `src/lib/image/editor/faces.js` | new, MediaPipe face detector (main thread, lazy import) |
| `src/lib/image/editor/erase.worker.js` | new, MI-GAN with onnxruntime-web |
| `src/lib/image/editor/upscale.worker.js` | new, Swin2SR with transformers.js |
| `src/lib/image/editor/doc.js` | `rev` field, `ops.scale(doc, k)` |
| `src/lib/image/editor/geometry.js` | `sourceMatrix(doc)`: source to turned-space matrix (same maths as `renderGeo`) |
| `src/components/tools/image-editor/ImageEditor.jsx` | revision store, per-tool `aiStart`, tools go live |
| `src/components/tools/image-editor/Canvas.jsx` | eraser brush mode and mask overlay |
| `src/components/tools/image-editor/Panels.jsx` | `FacesPanel`, `EraserPanel`, `UpscalePanel`; Blur panel button; remove `AiSoonPanel` use |
| `src/components/tools/image-editor/editor.css` | brush cursor, mask overlay, small panel styles |
| `scripts/` + `package.json` | copy MediaPipe wasm to `public/vendor/mediapipe/` at build; add `@mediapipe/tasks-vision`, `onnxruntime-web` |
| copy | `picmendVariants.js:266`, `blur-faces-in-photo.mdx` (lines 17, 104), `best-free-image-editor.mdx:122` |

## Faces
- Detect on the already rendered `geo` canvas (turned, flipped and straightened). Boxes divided by the preview scale are then already in object coordinates. No coordinate conversion needed.
- Small faces: run once on the whole image, then on a 2x2 grid of overlapping tiles when the image is larger than 1024 px, and merge boxes that overlap (IoU over 0.3).
- Each box is padded 15% and added as `{ type: "redact", mode, amount }` with the current Blur style. All in one `commit`.
- Runs on the main thread (the model takes milliseconds). Module and wasm load only on first use.
- Panel: lead text, "Find and blur faces" button, style chips, strength, result line. Running it again skips faces that already have a blur box over them.
- Limits stated in the card: small, side-on or covered faces can be missed. Always check.

## Source revisions
- `doc.rev` (number, default 0). `Workspace` holds `revs: Map<rev, { bmp, blob }>`; rev 0 is the opened photo. Everything that read `src.bmp` reads `revs.get(doc.rev).bmp`.
- New pixels: store under `rev = max + 1`, then `commit((d) => ({ ...d, rev }))`. Undo and redo move between revisions with no extra code.
- Memory: keep the opened photo and the 4 newest revisions. When one is dropped, history entries that point at it are removed from `past` and `future` (new reducer action `prune`).
- Session: save `{ blob: current revision blob, doc: { ...doc, rev: 0 } }`. On reload the edited photo is the new base.
- Cut-out mask is drawn scaled to the source already (`cutSource`), so it stays valid after erase and after upscale.

## Eraser
- Canvas: with tool `eraser`, pointer strokes are collected in turned-space coordinates into Workspace state (not the doc) and shown as a translucent sky overlay. Brush size slider. "Clear" empties it.
- Erase: draw the strokes into a source-sized mask canvas through the inverse of `sourceMatrix(doc)`. Take the mask's bounding box, pad it to 3x its size (minimum 512 px, clamped to the image), and send only that crop of image and mask to the worker. If the crop's longest side is over 1536 px it is scaled down for the model and only the masked pixels are scaled back and pasted. Pixels outside the mask are never changed.
- Worker: `onnxruntime-web`, WebGPU when available, else wasm. Model bytes come from `fetchModel()`.
- Result is a new revision. Toast: "Erased on your device. Undo brings it back."

## Upscale
- Worker: transformers.js `image-to-image` pipeline, `Xenova/swin2SR-lightweight-x2-64`. Tiles of 256 px with 16 px overlap, blended at the seams. Progress is tiles done out of total. Cancel terminates the worker.
- Limit: source longest side at most 2048 px (result at most 4096). Above that the panel says the photo is already large and the button is disabled. The panel shows the size before and after, and a time warning when there is no WebGPU.
- Result: new revision at 2x, committed together with `ops.scale(doc, 2)` (w, h, crop, every object's position, size, stroke width, font size and points).
- AI card names the upstream `caidas/swin2SR-lightweight-x2-64` Apache-2.0 licence.

## Shared
- `fetchModel(url, onProgress)`: fetch with progress, stored in the `transformers-cache` Cache Storage under its Hugging Face URL. `cachedModels()` and `deleteModel()` then cover all models unchanged.
- `aiStart(id)` becomes a lookup of per-tool runners. One `ai` state (running, progress, error) as today, plus `cancel`.
- `AI_MODELS`: status live, real repos, sizes and limits. The AI privacy page reads this and updates itself.
- Errors use the existing `ie-err` line. A failed download can be retried.

## Verification
`npm run lint`, `npm run build`, then in the browser:
- Faces: group photo, no faces, rotated plus flipped plus straightened photo, run twice.
- Eraser: small object, large area, after Remove BG, on a rotated photo (mask must land where painted).
- Upscale: small photo, photo over the limit, cancel mid-run, objects aligned after, export size is 2x.
- All: AI card and download progress on first use, undo and redo, reload restores, export matches canvas, Settings lists and deletes the models, phone layout, once with WebGPU off.
