# Review: Picmend editor AI tools (stage 6)

Scope: uncommitted diff on `topic/image-editor-ai` plus new `faces.js`, `erase.worker.js`, `upscale.worker.js`, `fetch-model.js`. Code read only; browser behaviour is the tester's job.

**Verdict: 1 blocking, 3 should-fix. Back to stage 4.**

## Verified OK
- `sourceMatrix` (geometry.js:29) uses the same steps in the same order as `renderGeo` (translate, straighten rotate, cover scale, quarter turn, flip, centre). `mul` and `rotM` match canvas `setTransform` conventions. Eraser mask chain `setTransform(k,…,-cx·k,-cy·k)` then `transform(...I)` maps turned space to source, then crop, then model scale. Brush radius `hypot(I[0],I[1])` = 1/coverScale. The mask lands where it was painted.
- `ops.scale` covers x/y/w/h, `width` (draw, rect, ellipse, arrow, line stroke), `size` (text; padding, line height and shadow all come from `size`), `radius`, `pts`, and crop. Redact `amount` is relative to the box, so it is correctly left alone.
- Faces: `geo` is turned, flipped and straightened at `pScale`, so dividing by `pScale` gives turned-space object coordinates. Clamping, 2x2 tiles at 0.6 with offsets, IoU merge, and skip-covered check are correct.
- Worker protocol and errors: abort terminates the worker and drops it, the listener is removed on done or error, buffers are transferred both ways. WebGPU falls back to wasm on load and on run.
- Model cache: every stored URL contains its `AI_MODELS[].repo` (`andraniksargsyan/migan`, `Xenova/swin2SR-lightweight-x2-64`, `litert-community/MediaPipe-FaceDetector-BlazeFace-Short-Range`). `cachedModels` and `deleteModel` match.
- Privacy: no photo data goes into any fetch. New origins are huggingface.co (and its CDN redirect) plus cdn.jsdelivr.net for the ORT wasm, which was already used. The ORT version is the same as the transformers.js dependency. The only file over 8 MB in `dist/_astro` is the MediaPipe wasm, so the service worker change affects only it.
- Autosave writes the current revision blob with `rev: 0`, and `doc.w/h` match that blob after upscale. Reload is consistent. `cutSource` scales the mask to the current source.

## BLOCKING

**B1. An AI run that finishes after the photo was closed or replaced writes the old document into the new photo.** ImageEditor.jsx:209-218, 340-347, 349-364.
- Scenario: start Upscale on wasm (several minutes), then press New photo, or drop another file and choose Replace. `Workspace` unmounts but the worker keeps running. When it finishes, `addRev` calls `commit`, which dispatches `set` with `fn(docRef.current)`, the old photo's doc. That replaces the new photo's doc in the parent history: wrong w/h, the old objects appear, and autosave then stores it. Remove BG has the same path (`setSrc` adds the old mask to the new src). It was there before, but runs were short then.
- Fix: in a `useEffect` cleanup on unmount, call `stopRef.current?.abort()` and set an `alive` ref to false. In `aiStart` and `addRev`, stop before `commit`/`setSrc` when `!alive.current`. Pass the signal to `eraseArea` and `removeBackground` too, or at least check `alive` after the await.

## SHOULD-FIX

**S1. Undo or redo during a long run commits pixels from one revision onto a doc from another.** ImageEditor.jsx:333-347.
- Scenario: upscale 1 (rev 1, 2x) is done. Start upscale 2, which uses `base` = rev 1. While it runs, press Undo back to rev 0. When it finishes, `ops.scale(d, 2)` runs on the rev 0 doc (1x) but stores a 4x bitmap, so `doc.w` no longer matches the bitmap. The image is stretched into the doc size, and the bitmap is 2x bigger than `doc.w` says. For Erase, the result silently replaces whatever revision is current.
- Fix: record `const startRev = docRef.current.rev ?? 0` (and `w`) at the start. In `addRev`, if `docRef.current.rev` changed, discard the result and return "The photo changed while this ran. Try again."

**S2. Revisions that undo can no longer reach still take the "4 newest" slots and memory.** ImageEditor.jsx:213-217.
- Scenario: Erase, Undo, Erase, Undo, … Each new revision makes the previous one unreachable (a new commit clears `future`), but it stays in the Map. Up to 4 full-size bitmaps plus PNG blobs (64 MB each at 4096 px) are held for nothing, and reachable revisions get pruned sooner than needed.
- Fix: in `addRev`, keep only revisions referenced by `hist.past`, `hist.doc`, `hist.future` (plus the new one), then apply the cap of 4.

**S3. The AI privacy FAQ still says there is only one network request.** ai-privacy.astro:18: "That is the only network request". The list item at line 53 was updated but the FAQ (also in JSON-LD) was not. Hide faces also loads a 14 MB engine from this site, and all ONNX tools load the runtime wasm from cdn.jsdelivr.net.
- Fix: make it match line 53 and name jsDelivr ("the AI runtime from jsDelivr"), or drop "only".

## NIT
- N1. `licenceUrl` was added to three models in ai.js but is never read. Either use it for the licence link in Ai.jsx:36 and ai-privacy.astro:68, or remove it.
- N2. Faces size: the card says about 14 MB, but Settings shows "0.2 MB stored", and Delete removes only the tflite. The engine is in the HTTP cache and is no longer precached, so ai-privacy line 54, "starts instantly, even offline", is not guaranteed for Faces. Consider a short note.
- N3. Cancel stays visible during "Saving the result…", but aborting at that point does nothing and the upscale is still applied (ImageEditor.jsx:345). Hide Cancel once the phase is saving.
- N4. `aiStart` checks `ai.running` from a closure, so a fast double tap can start two runs. Use a ref guard (the same `stopRef` works).
- N5. `runFaces` uses the closure `geo`/`pScale`/`W`/`H` after awaiting the first-time download. A rotation during the download puts the boxes in the wrong place. A rare case. Read from refs, or re-check `geoKey` before committing.
- N6. Eraser feeds transparent source pixels (PNG with alpha) to MI-GAN as black. The filled area may darken near transparent edges. Low impact.
- N7. Accessibility: the eraser can only be used with a pointer, with no keyboard alternative. This is inherent to a brush tool. The Erase button is correctly disabled until something is painted.

## Re-review 1 (2026-12-21)

**Verdict: 0 blocking, 2 should-fix (both copy). The code findings are fixed.** WebGPU wording in the articles was excluded, as instructed.

### Earlier findings
- **B1 fixed.** The unmount cleanup sets `aliveRef` false and aborts `stopRef`. `check()` throws before every `commit`/`setSrc`, including Remove BG, which now goes through `job()` with a signal (the bg.worker protocol matches). Progress and error updates are skipped after unmount. StrictMode remounting is safe.
- **S1 fixed.** `sig()` compares rev, w and h (plus rot, flip and angle for Faces and Eraser) against the doc at start. Each runner checks after its await, and `addRev` checks again after encoding. A stale result is dropped with a toast. Undoing a non-pixel step keeps the same rev, so the result is still applied, which is correct.
- **S2 fixed.** `used` = {0, new rev, past revs, current rev}. Redo revisions are correctly left out because the commit clears them. Unreachable revisions are freed first, then the 4 newest are kept. The current rev is always kept, and `prune` keeps past and future consistent.
- **S3 fixed.** The privacy FAQ and steps list name jsDelivr and the face engine, and the offline claim now says "usually".
- **Nits:** N3 (Cancel is hidden while saving) and N4 (the `stopRef` guard) are fixed. N1 (`licenceUrl` is still never read) remains.
- **Test fixes:** the Faces small-tile pass skips boxes cut by an inner tile edge and those over 40% of the tile, then merges by IoU or containment, which is fine. Eraser and Upscale run on wasm only. The Upscale estimate formula gives about 6 minutes for 1920 × 1389, which matches the copy.

### New content
Checked against the code: the variants (blur-face, remove-object-from-photo, upscale-image), the two pages, the `tools.js` entry, and both new articles. Button labels, sizes (27 MB, 8 MB), the 2048 limit, undo, restore after reload, "only the painted area changes", the time estimate, and that added items scale with the upscale all match. Internal links point to pages that exist. The new variants have no VARIANT_SHOTS entry, so they fall back to the editor screenshot, which is acceptable.

**R1 (should-fix). The Upscale copy says cropping makes it faster or gets a photo under the limit. It doesn't.** `upscale2x` works on the whole source (`base.bmp`), and the limit and the time estimate use `doc.w/h`, not the crop.
- Affected: upscale-image-free.mdx:80, 94, 115, 122, 124, 126 and picmendVariants.js:342 ("crop or resize it first").
- Scenario: someone with a 3000 px photo crops it in the editor. The panel still says it is too large, and a crop does not shorten the run.
- Fix: say "resize it first with the [resize tool]" and remove the "crop first, it's faster" advice. Alternatively, change the code to upscale only the crop, which is a bigger change.

**R2 (should-fix). The "only download is the model" claims contradict the updated privacy page.** These are in the remove-object-from-photo-free.mdx FAQ ("The only download is the model itself, once, from Hugging Face") and the upscale-image-free.mdx FAQ ("The only download is the model itself, about 8 MB, once").
- Both tools also load the ONNX Runtime wasm from jsDelivr, unless it is already cached from Remove BG.
- Fix: "Only the AI model and its runtime are downloaded, once. Your photo is never sent anywhere."

**Nits**
- N8. upscale-image-free.mdx:84 quotes the panel as "800 × 600 px now. 1600 × 1200 px after." The panel shows "800 × 600 px now, 1600 × 1200 px after." (Panels.jsx:306).
- N9. remove-object-from-photo-free.mdx FAQ: "starts straight away and works offline". The privacy page now says "usually". Align the wording.
- N10. erase.worker.js:6 imports `onnxruntime-web/webgpu` but uses wasm only. The plain `onnxruntime-web` entry would make the worker chunk smaller.
