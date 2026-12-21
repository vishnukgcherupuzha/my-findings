# Test report
- lint: 0 errors. build: OK (Node 24; Node 22.13 is too old for Astro).
- vitest: 189 passed (new tests/unit/pdf-form.test.js: read, write, flatten, flat PDF).
- Playwright: 457/458, then the 1 failure (QR visual, 1% pixels) passed on rerun. New tests/seo-gaps-tools.spec.js covers fill, flat-form message, Word preview, rotate and delete on desktop and mobile.
- Visual baselines were already stale on main (48 failures before this work), so they were regenerated.
- dist checks: titles all end in "· Linemend", new H1s, /sitemap.xml 301 in _redirects, Person JSON-LD on the home page with Instagram first, new tools in the sitemap and llms.txt.
