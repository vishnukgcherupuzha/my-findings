# Plan
Approved by the user 2026-12-22.
1. `src/tutorials.js`: add `category`, `brand`, `cta`; add both videos; `tutorialsFor(category)`; optional shortcuts.
2. Move the PDF watch page to `src/pages/tools/[category]/tutorials/[slug].astro` for all three products.
3. Keep the tutorials grid and the PDF editor's side panel on Linemend videos only.
4. Show the video on the image and privacy hubs; label home cards by brand.
5. Extend `tests/linemend-tutorials.spec.js`; refresh baselines only for home, `/tools/image`, `/tools/privacy`.
