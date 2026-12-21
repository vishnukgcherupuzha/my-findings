# STATUS
Branch `topic/image-editor-ai`. Stages 1-3 (brief, plan, design) approved by the user 2026-12-21.
Stage 4 (code) done 2026-12-21: Faces, source revisions, Eraser, Upscale, shared copy. `npm run lint` and `npm run build` pass (build needs Node 24, see `.nvmrc`; Node 22.13 is rejected by Astro).
Stage 5 (test) 2026-12-21: **FAIL**, back to stage 4 (loop 1 of 3). See `05-test-report.md`. Lint/build pass; all criteria pass on wasm except:
- F1 (blocking): Faces finds 0 of 29 small faces on a group photo; add ~256-384 px tile pass (`faces.js:38-47`).
- F2 (confirm): WebGPU path 60-85x slower than wasm for Eraser/Upscale in headless Chromium; verify in headed Chrome, else force wasm or fall back.
- Minor M1-M4 in the report.
Next: coder fixes F1/F2, then re-test, then stage 6 reviewer. No commit or push without explicit permission.

## Deviations from the design
- `fetchModel` lives in `src/lib/image/editor/fetch-model.js` (re-exported from `ai.js`) so the eraser worker can import it without pulling in `ai.js`, which creates that worker.
- MediaPipe wasm is 13.8 MB in 1.5.0 (not 9.6). Served via Vite `?url` imports (no copy step needed). AI card and privacy page say about 14 MB for Hide faces.
- `scripts/linemend-sw.mjs`: files over 8 MB are no longer precached by the service worker, so the face engine loads only on first use.
- Upscale uses the fp32 model (8.1 MB) on both WebGPU and wasm.

## Measured (node, 1 thread)
- Swin2SR one 256 px tile: 2.5 s. Browser wasm likely ~4 s, so a 2048 px photo (~100 tiles) takes ~6-7 min without WebGPU. Limit kept at 2048; panel shows an estimate and Cancel.
- MI-GAN 512 and 1024 px: ~0.3 s.

## Open
- Very large photos (over ~16.7 MP) may hit Safari's canvas limit when erasing or upscaling.

## Stage 6 review (2026-12-21)
`06-review.md`: 1 blocking (B1: AI run finishing after New photo/Replace commits the old doc into the new photo), 3 should-fix (S1 undo during run mismatches rev/size; S2 unreachable revisions kept in memory; S3 ai-privacy FAQ "only network request"). Back to stage 4 (loop 1 of 3).

## Fix loop 1
- F1: faces adds a pass of 320 px tiles (step 224). Solvay 1920 px: 27 of 29 faces, ~120 ms; at 2048 px: 27, ~135 ms. Apollo: 3 faces plus 1 to 2 low-score boxes on the suit patches.
- F2: eraser and upscale run on wasm only. AI card shows a per-model `cpu` line. Upscale panel estimate uses 6 s per part.
- B1/S1: runs get `{ signal, check }`; unmount aborts; results are dropped if the photo closed, or rev/size (and geometry for faces, eraser) changed. Remove BG can be aborted too.
- S2: revisions not reachable from past or current doc are freed before the cap of 4.
- Content still saying upscale/eraser use WebGPU (owned by the SEO task, not edited): upscale-image-free.mdx lines 17, 92, 93, 123; remove-object-from-photo-free.mdx line 120; best-free-image-editor.mdx line 124 (check).

## Stage 6 re-review 1 (2026-12-21)
B1, S1, S2 and S3 verified fixed; no new code bugs. 0 blocking. 2 should-fix (copy): R1, the upscale copy says cropping speeds it up or gets a photo under the limit (it doesn't, the whole source is processed); R2, the eraser and upscale article FAQs say "only download is the model" (the ORT runtime from jsDelivr is downloaded too). See `06-review.md`.

## Retest 1 (2026-12-21)
Stage 5 **PASS** after fix loop 1 (see `05-test-report.md`, Retest 1). F1, F2, M1, M3, B1 and S1 verified fixed; lint and build pass. New minor M5: the Faces AI card says WebGPU but the face finder runs on the CPU (add a `cpu` line to `AI_MODELS.faces`). Next: stage 6 re-review.
