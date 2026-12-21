# Plan (DRAFT, pending brief confirmation)
1. Add `src/tutorials.js`: list of videos {id, title, description, duration, uploadDate, chapters[[t,label]], shortcuts, tips}.
2. Add `src/pages/tools/pdf/tutorials.astro` using Base layout + Breadcrumbs (Tools > PDF > Tutorials).
3. Add `src/components/YouTubeLite.astro`: poster button, swaps to youtube-nocookie iframe on click; chapter buttons set `?start=`.
4. JSON-LD: VideoObject with hasPart Clip per chapter, BreadcrumbList.
5. Add redirect `/pdf/tutorials` in src/tools.js; link from /tools/pdf hub and pdf-editor page.
6. `npm run lint`, `npm run build`, Playwright smoke test.
