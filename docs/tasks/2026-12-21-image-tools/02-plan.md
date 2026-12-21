# Plan: Picmend image tools
Branch `topic/picmend`. Ship in order, each one live when done.
1. Brand: `PicmendMark.astro` (reuse LinemendMark pattern), flip `image` category live in `src/tools.js` with Picmend title/h1/intro/FAQ, nav shows Picmend on /tools/image.
2. **Background remover** `/tools/image/remove-background`: `@huggingface/transformers` in a Web Worker, model `briaai/RMBG-1.4` quantized (~45 MB, cached by browser). WebGPU if present, else WASM. Output transparent PNG, or solid colour / blur background. Before/after slider.
3. **Compress image** `/tools/image/compress-image`: canvas re-encode JPG/WebP, quality slider + "target KB" binary search, batch + zip (existing `lib/zip.js`).
4. **Resize image** `/tools/image/resize-image`: px / % / presets (passport 35x45mm, Instagram 1080, YouTube 1280x720), crop.
5. **Convert image** `/tools/image/convert-image` + alias page HEIC to JPG: `heic2any` lazy loaded, PNG/JPG/WebP/AVIF output.
6. Tests (vitest for pure helpers, playwright smoke per page), lint, build, review, then ask to commit.
Model choice: RMBG-1.4 (non-commercial licence!) vs **MODNet / ISNet / BiRefNet-lite (MIT/Apache)**. Since site has ads, use an Apache/MIT model: `onnx-community/BiRefNet_lite` or ISNet. Decide in design after quality test.
