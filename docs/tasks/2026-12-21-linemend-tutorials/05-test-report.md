# Test report
- npm run lint: 0 errors (9 pre-existing warnings, none in new files).
- npm run build (Node 24, per .nvmrc): pass. dist/tools/pdf/tutorials.html emitted, in sitemap, _redirects has /pdf/tutorials 301.
- Playwright: tests/linemend-tutorials.spec.js (new) + tool-nav + pdf-page-tools: 62 passed.
  - No YouTube requests before click; chapter "Tables" loads nocookie embed with start=142; VideoObject JSON-LD present; hub + editor link to page.

## Round 2
- lint 0 errors; Playwright tutorials + tool-nav: 60 passed (grid -> detail, home #tutorials row, Linemend nav Tutorials link, /pdf/tutorials 301).
- Screenshots desktop/mobile checked. Thumbnail shows YouTube placeholder until the video is public.
