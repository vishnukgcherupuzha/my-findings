# Plan (approved 2026-12-21)

Build in order. Each step is usable alone.

1. **Faces**: detector module, FacesPanel, button in the Blur panel.
2. **Source revisions**: `doc.rev` plus a revision store, so pixel edits can be undone. Session save follows the current revision.
3. **Eraser**: mask brush on the canvas, MI-GAN worker, result becomes a new revision.
4. **Upscale**: Swin2SR worker with tiles, progress and cancel, `ops.scale`, result becomes a new revision.
5. **Shared**: per-tool `aiStart`, `AI_MODELS` facts, model cache for non-transformers.js downloads, copy updates.
6. Lint, build, browser test (see 03-design, Verification).

Models (checked on Hugging Face 2026-12-21):

| Tool | Model file | Licence | Size |
|---|---|---|---|
| Faces | `litert-community/MediaPipe-FaceDetector-BlazeFace-Short-Range` / `blaze_face_short_range.tflite` | Apache-2.0 | 0.2 MB |
| Eraser | `andraniksargsyan/migan` / `migan_pipeline_v2.onnx` | MIT | 26.8 MB |
| Upscale | `Xenova/swin2SR-lightweight-x2-64` (upstream `caidas/swin2SR-lightweight-x2-64`, Apache-2.0) | Apache-2.0 upstream | 3.9 to 7.7 MB |
