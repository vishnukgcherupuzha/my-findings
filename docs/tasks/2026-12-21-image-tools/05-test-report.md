# Test report
- lint: 0 errors. vitest: 199/199 (new tests/unit/image-core.test.js). build: OK (Node 24; Node 22.13 too old for Astro).
- E2E (Playwright, built site): compress (target KB), resize (YouTube preset, EXIF rotation), convert (PNG->WebP), remove background all OK, no console errors.
- Remove background on 1200x1800 portrait: WASM best 23 s / quick 3 s; WebGPU best 4 s / quick 2.3 s. Screenshots bg-*.png.
- Model change: BiRefNet_lite failed (WASM bad_alloc, WebGPU shader limit). Using ormbg (Apache-2.0) + MODNet (Apache-2.0).
- ORT wasm (27 MB) exceeds Cloudflare 25 MiB limit: served from jsDelivr, build hook deletes local copy.
