# Design: Picmend
- `src/picmend.js` mirrors `linemend.js` (base `/tools/image`). Base.astro: title "{t} · Picmend", og:site_name, favicon `/picmend/favicon.svg`. Nav: Picmend brand + top tools.
- Model: `Xenova/modnet` (Apache-2.0, q4f16 ~12 MB, fp32 26 MB) via `@huggingface/transformers` pipeline("background-removal") in a module Web Worker. Portrait-focused; BiRefNet_lite (MIT, 115 MB fp16) offered as "High quality" toggle on WebGPU.
- Lib `src/lib/image/`: `encode.js` (canvas encode, target-size binary search), `resize.js` (fit maths, presets), `heic.js` (lazy heic2any).
- Components `src/components/tools/image/`: BgRemover, CompressImage, ResizeImage, ConvertImage; shared `ImgDrop` stage.
