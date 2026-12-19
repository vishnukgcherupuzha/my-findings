# Tool categories + 3 privacy/everyday tools
Stage: delivered (committed, pushed, merged to main, deployed with user permission).

## Decisions
- Config: src/tools.js (ALL_CATEGORIES, ALL_TOOLS, status live/coming-soon). Hidden: video (3), image (HEIC to JPG), creator (Reels safe-zone).
- Pages: /tools hub, /tools/[category] generated; tool pages src/pages/tools/<cat>/<slug>.astro on ToolLayout.
- Redirects: astro.config.mjs writes dist/_redirects (301) from REDIRECTS; Cloudflare Workers static assets apply it. Verified with wrangler dev.
- Orientation: keep ONLY a minimal EXIF orientation tag (no re-encode). Proven in Chrome: 96x48 stored, shows 48x96, pixels identical.
- Libraries: qrcode-generator (QR matrix), exifr (lazy, reading summary), dev: vitest, jsqr, @astrojs/check, typescript.
- Node 24 needed locally (Astro 7 requires >=22.23).

## Checks
lint 0 errors (7 pre-existing warnings), astro check 0 errors (was 60 on main; added tsconfig + JSDoc), vitest 137 pass,
Playwright non-visual 72 pass, visual /tools* baselines refreshed. Visual suite had 49 stale failures on main already (non-tool pages), untouched.

## Open
- No exiftool installed; proof uses exifr + raw byte checks + browser pixel compare.
- iPhone HDR gain-map (MPF second image) is dropped with the trailing data, by design.
- Design pass: tools use site .btn pills, UI kit Select/Slider/Switch, PDF-style drop stage; Button now imports its own CSS; optimizeDeps fixes dev 504.
- Text scrubber redesign: in-place highlight editor, token output, toggle chips, tag input (frontend-design skill review).
