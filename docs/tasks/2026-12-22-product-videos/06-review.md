# Review: Picmend and Veilmend videos
Read-only review of the uncommitted diff on `topic/product-videos`, plus the existing `dist/`. No build or browser run here.

## BLOCKING
None.

## NIT
1. `src/tutorials.js:56` Picmend title is not the public YouTube title, which is "Picmend Why we built a tiny photo editor | AI Edits Photos Better. So Why Did We Build This?". Ours keeps only the second half, and it feeds the h1, the player label and the VideoObject name. Fine if the short form is intended; otherwise copy the full title.
2. `src/pages/privacy.astro` never mentions YouTube. Nothing there is false, but the privacy hub now loads a preview picture from YouTube, as the home page already did. Suggest one line on previews and the player.
3. `src/pages/tools/[category]/tutorials/[slug].astro:54` The note says the video loads from YouTube on play. True, but the preview picture loads from YouTube straight away. Worth saying on the Veilmend page.
4. `src/veilmend.js:15` and `src/layouts/Base.astro:47` Comments say every page under the privacy hub loads nothing from other sites. The video page is now an exception (it still loads no Google Analytics).
5. `src/index.css:280` Between 561 and 760px the home row has two columns, so the third video sits alone beside a gap.
6. `src/components/Home.astro:111` With more than four videos, "More tutorials" would open the PDF-only grid. Not reachable with three.
7. Plan step 5: the saved screenshots for home, `/tools/image` and `/tools/privacy` are not refreshed yet, so those visual tests should fail until they are. The task folder also has no `STATUS.md`.

## Checked
- PDF tutorial: same address and canonical. Compared with the live page, the markup and script are the same apart from the suffix in the title and share tags. It changes from "... · Linemend · Linemend" to "... · Linemend", which fixes a doubled suffix. The tutorials grid title still has it (already on main).
- Tutorials grid and PDF editor panel read `tutorialsFor("pdf")`, so other products' videos cannot appear.
- Veilmend: all 8 built pages directly in `/tools/privacy/` have a strict policy rule and no YouTube picture. The hub and video page have no such rule, as designed. The hub's wording about tool pages stays true.
- YouTube: upload times, lengths (142s, 139s), all 16 chapters and the Veilmend title match. Descriptions are shortened faithfully. Both videos are public and embeddable, and both preview pictures exist.
- Tool counts in the chapters match the site: 11 image tools, 7 privacy tools (three shown, "four more").
- New pages are in the sitemap with the right canonical, brand and VideoObject. No leftover references to the moved file.
- Accessibility: headings in order on the hubs, decorative pictures have empty alt, labelled play button, real buttons for chapters.
- No secrets or injection risk; all content is static.

## Not checked
Rendered layout, colour contrast and the browser suite (stage 5).
