# Review: site-wide layout pass (stage 6)
Scope: the whole uncommitted diff in the `my-findings-layout` worktree (`topic/layout-pass`), including untracked files and
not the screenshot PNGs. Checked against 03-design.md and audit-repetition.md. The articles search has its own review (PASS).
Method: read the diff, then compared the built `dist/` (:4520) with the baseline build in `my-findings/dist` (main plus
redact.css) using scripts, then ran Playwright checks at 390, 1280 and 1920px.

## Verdict: CHANGES REQUESTED (1 BLOCKING)

## BLOCKING
1. **Brand pages lost every link to Findings, Articles, About and Tools.** The footer removed those links on the basis that
   "the header already links" them (`src/components/Footer.astro:2-23`). That is true only for the main site nav. On the 54
   Linemend, Picmend and Veilmend pages (all tool pages, hubs and presets) the brand header (`src/components/Nav.astro:38-47`)
   links only the brand's own tools and "by vshnoooooo". The build comparison confirms that `/findings`, `/articles` and
   `/about` are gone from 54 pages, and `/tools/pdf/tutorials` from 22 pages. This is a navigation regression and a loss of
   internal links.
   Fix: keep the four site links in the footer when the page uses a brand header (pass `brand`/`lm||pm||vm` to Footer), or
   always render them in the footer.

## Checked, OK
- **SEO.** Across all 128 pages, `<title>`, meta description, canonical, robots and JSON-LD are byte-identical to the
  baseline. Every FAQPage question is still in the visible text. No pages are missing. All 37 article links are still in
  the /articles HTML. No new broken internal links (`/pdf/edit` and `/api/admin/...` were already there before). No
  duplicate ids.
- **Tool components.** The 17 tool `.jsx` files change only drop-area fact text. `tools.js` and `picmendVariants.js` change
  only `promise`/`blurb`/`sub` copy. Meta descriptions are untouched.
- **Full-screen editors.** I opened `.pe` (pdf-editor), `.p2h.ws` (pdf-to-html) and `.ie` (image-editor) with fixtures at
  1000 and 1600px. Each workspace fills the viewport, the body stays `overflow:hidden`, and the aside is hidden. With `.ie`,
  tool-after, nav and aside are all hidden. The new `.tool:has(.ie) > * { grid-column: 1 }` works.
- **Tool pages.** Steps, features and FAQ now render once (tested at 1280 and 1600). The aside sits under the tool below
  1440px and in the right column at 1440px and above. The after-download popup is limited to once per session.
- **Overflow.** At 390, 1280 and 1920px no page in the 19-page sample scrolls horizontally (home, hubs, 5 tool pages,
  /articles, an article, /findings, /about, /contact, /privacy, 404, tutorials, a finding).
- **Headings.** One h1 per page. The only skipped level is h1 to h3 on /findings and /tutorials, which was already there.
- **Performance.** Home now loads one 2.4 KB module (Astro prefetch) plus inline scripts, with no React island (before:
  React plus Home.jsx). With the hero in view, 10 animations run. Scrolled to the bottom, none run. With
  `prefers-reduced-motion`, none run and the typewriter stays static. The spotlight is rAF-throttled, uses transform only and
  runs only on fine pointers. The tilt uses one delegated listener and is rAF-throttled. The pause observer and the
  `visibilitychange` handler run once per page, so no listener leaks (no client router).
- **GTM.** Still loads after `load` and idle. `dataLayer`/`gtag` are defined before it. On load, `gtm.dom` and `gtm.load`
  still fire and `google_tag_manager['GTM-PWKXBCTW']` exists.
- **Specificity.** Scoped component styles beat the shared `index.css` rules, except for the item in NIT 3.

## NIT (non-blocking)
1. **GTM has no `gtm.js` event.** Neither the old nor the new snippet pushes `{'gtm.start': Date.now(), event: 'gtm.js'}`,
   so tags on the "All Pages / Page View" trigger depend on how the container is set up. This is not a regression, but since
   the snippet is being touched, add the standard push (`src/layouts/Base.astro:65-73`). Deferring GTM also loses hits from
   people who leave before load and idle. That is an accepted trade-off; mention it to the user.
2. **`--page-max: 1920px`** (`src/index.css:40`) disagrees with the design and implementation notes (1600px). Update the
   doc or the token. `.wrap` and `.card-grid` (`src/index.css:352-354`) are never used. Either use them or delete them.
3. **ArticleCard class collision.** The global `.acard > :not(.a-pv) { padding: 0 6px }` (`src/index.css:305`) leaks into
   the new `ArticleCard.astro` (I measured 6px of extra inline padding on `.ac-top` and `p`). Rename the class (for example
   `.art-card`) or reset the padding in scoped CSS.
4. **Article page at 1080-1279px.** The three columns leave the prose 512px wide at 1100px
   (`src/pages/articles/[slug].astro:76`). Consider moving the TOC above the text until about 1280px.
5. **TOC accessibility.** The TOC is now a `<details>` (`src/components/article/Toc.astro:8`) rather than a `<nav>`, so
   screen readers lose a navigation landmark. On wide screens the summary is a focusable control that does nothing. Wrap it
   in `<nav aria-label="On this page">` and set `tabindex=-1` on the summary when wide, or use a plain heading there.
6. **Asides nested in `<main>`.** The article rail (`<aside aria-labelledby>`) is now inside `<main>`, which axe flags as
   `landmark-complementary-is-top-level`. The category FAQ sits inside `<aside class="hb-side">`
   (`src/pages/tools/[category].astro:93`), but the FAQ is primary content. Use `<div>` for both.
7. **Features list cut to 4.** Tools with more than 4 features now show only the first 4 everywhere
   (`src/components/ToolAside.astro:12`); before, below 1440px the full list showed under the tool. For example, the image
   editor loses 5 of its 9.
8. **Stuck tilt.** If the pointer leaves the window straight from a card, the card stays tilted
   (`src/components/FindingTilt.astro:17`). Reset it on `pointerout` of the document or on `pointerleave` of the window.
9. **Remaining repetition.**
   - Home shows the socials twice: the "Follow the journey" section and the footer icons (`Home.astro:176`).
   - /tools shows each category tagline twice: in the jump bar and again under each section heading.
   - /tools/image still says "no upload" in the h1 area, the lede, the DeviceBadge and the first body paragraph.
   - Privacy-claim phrases on sample pages: home 14 to 9, /tools 13 to 5, /tools/pdf 18 to 10, merge-pdf 10 to 6.
10. **Housekeeping.**
    - Stale comment in `src/lib/toolIcon.js:2`: it still mentions Home.jsx.
    - `--grain-blend` is now unused.
    - In `Legal.astro:74`, `grid-row: 1 / span 40` and the `::before` text "The short version" (CSS-generated, not a
      heading) are fragile.
