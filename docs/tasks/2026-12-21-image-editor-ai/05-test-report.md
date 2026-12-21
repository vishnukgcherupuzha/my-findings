# 05 Test report: editor AI tools (Faces, Eraser, Upscale)

Date 2026-12-21. Branch `topic/image-editor-ai` (uncommitted tree). Node 24.24.
Browser: Playwright Chromium 1260 headless, against `astro dev` (:4321) and the production build with `wrangler dev` (:8799).
Headless has no WebGPU by default, so the wasm path is what was mostly tested. WebGPU was then turned on with `--enable-unsafe-webgpu` (Apple Metal adapter).
Test photos: Apollo 11 crew (3 faces) and Solvay 1927 (29 small faces), both public domain from Wikimedia Commons. The rest were drawn on a canvas.

**Result: FAIL, back to stage 4** (F1, and confirm F2).

## Checks
| # | Check | Result | Evidence |
|---|---|---|---|
| - | `npm run lint` | Pass | exit 0, warnings only (none new block) |
| - | `npm run build` | Pass | 115 pages, picmend SW 104 files |
| 1a | Faces: 3-person photo, one tap | Pass | 3 blur boxes in ~0.5 s, "3 faces hidden" |
| 1b | Faces: one undo step | Pass | one Undo goes from 3 objects to 0, Undo then disabled; Redo restores 3 |
| 1c | Faces: run twice | Pass | "Every face found is already hidden.", still 3 objects |
| 1d | Faces: no faces | Pass | "No faces found. Draw a box instead." |
| 1e | Faces: rotate 90° + flip | Pass | boxes on all 3 faces (`shots/faces-rot.jpg`) |
| 1f | Faces: boxes are normal redact objects | Pass | listed as "Blur" layers, keyboard nudge + Delete work |
| 1g | Faces: from the Blur panel | Pass | "Hide faces automatically" button runs it |
| 1h | Faces: group photo with small faces | **Fail** | Solvay 1927, 1920 px, 29 faces about 40 px each: **0 found** (`shots/faces-solvay.jpg`). See F1 |
| 2a | Eraser fills only the painted area | Pass | 600×400 test image, 80 px red square: 6400 red px before, 0 after. Changed pixels only inside the painted box plus brush radius (230-349, 133-240) |
| 2b | Eraser on rotated + flipped photo | Pass | red 6400 to 0, changes only around the square in turned space |
| 2c | Eraser undo / redo | Pass | Undo is pixel-identical to the original, Redo is identical to the erased result |
| 2d | Eraser with Remove BG (both orders) | Pass | erase on cut-out works, transparency kept (70409 transparent px before and after). Undo erase keeps the cut-out |
| 2e | Eraser by touch on phone | Pass | CDP touch stroke, Erase enabled, toast shown (`shots/phone-eraser-done.jpg`) |
| 3a | Upscale 300×200 (cropped to square) | Pass | export 200×200 becomes 400×400, doc 300×200 becomes 600×400, 2 parts, 13.8 s wasm including the 7.7 MB download |
| 3b | Objects and crop stay aligned | Pass | text, arrow and blur box at 2x positions. 2x-resampled before vs after: mean tile difference 2.3/255 |
| 3c | Progress and Cancel mid-run | Pass | "Upscaling: 1 of 20 parts", Cancel shows "Stopped. Your photo was not changed.", size unchanged, nothing added to history, a new run works |
| 3d | Over 2048 px | Pass | 2400×1600: "This photo is already large…", no button |
| 3e | Upscale undo / redo | Pass | Undo is pixel-identical to the pre-upscale export |
| 4a | AI cards (model, licence, size) | Pass | Faces: BlazeFace short range, Apache-2.0, about 14 MB. Eraser: MI-GAN, MIT, 27 MB. Upscale: Swin2SR lightweight, Apache-2.0, 8 MB. Each card says it runs on the processor when there is no WebGPU |
| 4b | Settings lists and deletes the models | Pass | after use: MI-GAN 27 MB, Swin2SR 8 MB, BlazeFace 0.2 MB stored. Delete sets each to "Not downloaded", and the HF entries leave the cache |
| 5 | Reload restores the edited pixels | Pass | after erase and after upscale, the export after reload is identical to the one before. Undo history is not kept after reload (as designed) |
| 6 | No "coming soon" for these tools | Pass | grep of src and the rendered editor, ai-privacy and both articles: none. Only Smart select (out of scope) still says Coming soon |
| 7a | Works without WebGPU | Pass | all of the above ran on wasm |
| 7b | Phone 390×844 | Pass | Faces, Eraser and Upscale panels and cards readable, buttons reachable (`shots/phone-upscale.jpg`) |
| 7c | With WebGPU | **Suspect** | see F2 |
| - | Console errors | Pass | none from the new code. Dev-only noise: `/tools/image/sw.js` 404 (only exists in the build) and Vite "Outdated Optimize Dep" 504 reloads. ORT prints node-assignment warnings on WebGPU |

## Failures
**F1. Faces misses small faces in group photos (blocking).**
To reproduce: open `Solvay_conference_1927.jpg` (Commons, 1920×1389), go to Faces, press Find and blur faces. You get "No faces found" for 29 visible faces.
Cause: `src/lib/image/editor/faces.js:38-47`. It runs on the whole image and then on a 2x2 grid of tiles that are each 60% of the image. Faces of about 40 px are then about 5 px at the short-range model's 128 px input.
I ran the same `detectFaces` on fixed-size tiles: 512 px tiles found 0, 384 px tiles found 24 (raw, with duplicates from overlap), 256 px tiles found 33. Suggested fix: add a pass of overlapping tiles of about 256-384 px, merged with the existing IoU step. It costs milliseconds per tile.
Also check that `runFaces` (`ImageEditor.jsx`, `findFaces(geo, …)`) passes a canvas at full resolution, not a downscaled preview.

**F2. The WebGPU path is very slow (confirm in real Chrome before shipping).**
Test setup: headless Chromium with `--enable-unsafe-webgpu` (Apple metal-3 adapter) and the production build.
- Eraser on a 600×400 photo: 66 s and 60 s (two runs). The wasm path takes 0.7 s.
- Upscale on 600×400: the first of 6 parts took about 6 min (wasm takes about 6 s per part), and I stopped it at 8 min.
- For comparison, the existing Remove BG took 53 s on WebGPU against 21 s on wasm in the same setup. So this environment is about 2.5x slow, but the new models are 60-85x slower.
Most desktop Chrome users have WebGPU, so they would take this path, and the card says "Usually a few seconds".
Files: `erase.worker.js:18,34` and `upscale.worker.js:15,36-39`. Possible fixes: measure in headed Chrome; if it is still slow, use wasm for these two models, or time-box the WebGPU run and fall back to wasm.

## Minor (non-blocking)
- M1. When Upscale loads its model from the cache, the progress line still says "Downloading the model once: 7.7 of 7.7 MB". transformers.js sends progress events for cached files too (`upscale.worker.js:18`).
- M2. After Upscale, thin arrows get a smaller head relative to their length, because the head has a 12 px minimum (`render.js:180`, `Math.max(o.width * 3.2, 12)`).
- M3. The Upscale panel shows the full photo size ("600 × 400 now") while the header shows the crop (400 × 400). This is correct but can confuse.
- M4. Settings (the model list and Delete) cannot be reached on phones because `.ie-more` is hidden (`editor.css:386`). This was already so before this change.

Not tested: a straightened (free angle) photo for Faces, and Safari or Firefox.

## Retest 1 (fix loop 1), 2026-12-21
Run against `astro dev` on :4321, headless Chromium with `--enable-unsafe-webgpu`, so WebGPU was present and the wasm-only change was actually exercised. `npm run lint` and `npm run build` pass (119 pages).

**Result: PASS.** F1, F2, M1, M3, B1 and S1 are fixed. No blocking findings.

| Check | Result | Evidence |
|---|---|---|
| F1: Faces on the Solvay photo | Pass | 27 of 29 faces in 0.5 s (`shots/retest1-faces-solvay.jpg`) |
| Faces on Apollo, rotated 90° + flipped | Pass | the 3 faces are covered, plus 2 small boxes on suit patches (extra blur, harmless; known) |
| F2: Eraser runs on wasm when WebGPU is present | Pass | card says "Your processor. Usually about a second." Takes 2.0 s including the 27 MB download, 1.0 s from cache |
| Eraser on a rotated + flipped photo | Pass | red pixels go from 6400 to 0 |
| F2: Upscale runs on wasm | Pass | card says "Your processor. About 6 seconds for each 256 px part…". 300×200 becomes 600×400 in 13.6 s, 2 parts |
| M3: Upscale panel and estimate | Pass | "300 × 200 px now, 600 × 400 px after", "takes under a minute" / "about 2 minutes" (1100×800) |
| M1: model loaded from cache | Pass | a cached run goes "Loading the AI model…" then "Upscaling…", with no "Downloading" line |
| Cancel during Upscale | Pass | "Stopped. Your photo was not changed.", size unchanged |
| B1: replace the photo during Upscale | Pass | the new photo is 600×400, nothing is added 25 s later, Undo stays disabled |
| B1: close the photo (Settings) during Upscale, then open another | Pass | the new photo stays 300×200 with 0 items after 25 s |
| S1: undo an erase during Upscale | Pass | toast "The photo changed while the AI was working, so the result was not used. Try again.", size unchanged, Redo works |
| Undo a rotate during Upscale | Pass (by design) | the result still applies (2200×1600, unrotated), because Upscale only checks revision and size and the source pixels are still valid |
| New pages `/tools/image/remove-object-from-photo` and `/tools/image/upscale-image` | Pass | 200, titles correct |
| New articles `/articles/remove-object-from-photo-free` and `/articles/upscale-image-free` | Pass | 200. All 39 internal links on the 4 pages return 200. WebGPU wording ignored (another agent is fixing it) |
| Console errors | Pass | none from app code. Dev-only noise as before: `sw.js` 404, and Vite 504 "Outdated Optimize Dep" reloads, which twice reloaded the page mid-run in dev |

Not retested: double-tap guard, Cancel hidden while saving, and S2 (freeing revisions). S2 has no visible behaviour to observe from the UI.

### New minor finding
- M5: the Hide faces AI card says "Runs on: Your graphics chip (WebGPU). Usually a few seconds." when WebGPU is present, but the face finder always uses the CPU (`faces.js:12`, `delegate: "CPU"`). Fix: give `AI_MODELS.faces` a `cpu` line like the eraser and upscale entries (`ai.js`). Remove BG still says WebGPU, which is correct for it.
