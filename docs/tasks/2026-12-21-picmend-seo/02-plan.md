# Picmend SEO + article series: plan

Branch: `topic/picmend-seo` (no commit/push, per user).

## How things work (found in Step 0)
- Tool data, SEO, JSON-LD, FAQ, redirects: `src/tools.js` (single source of truth). Hub = `src/pages/tools/[category].astro` (category "image").
- Tool template: `src/layouts/ToolLayout.astro` + `ToolAbout.astro` (How to use / About / FAQ / Related), `ToolAside.astro` (How it works / Why Picmend), `ToolEngage.astro` (Share / Feedback / Done dialog).
- Articles: MDX in `src/content/articles`, schema in `src/content.config.ts`, page `src/pages/articles/[slug].astro`, grouping by `product` (`src/lib/content.js` PRODUCTS: Picmend group already exists), RSS `src/pages/rss.xml.js`, OG `src/pages/og/[slug].png.js` (auto for every article), sitemap via `@astrojs/sitemap` with git lastmod.
- Callout component: `components/article/LinemendCallout.astro` (Linemend-only text).

## Files to touch
- `src/tools.js`: hub copy/title/H1/FAQ, editor FAQ merge, `VARIANTS` list + helpers (variant SEO, crumbs, ItemList), `guides` per tool.
- `src/pages/tools/[category].astro`: hub content sections, ai-privacy link, Guides, screenshots, ItemList additions.
- `src/components/ToolEngage.astro`: h2 -> p/div.
- `src/components/ToolAside.astro`: h2 labels -> p (UI chrome).
- `src/components/ToolCard.astro`: badge aria-hidden.
- `src/components/ToolAbout.astro`: variants + related guides links.
- Tool components (`CompressImage`, `ConvertImage`, `ResizeImage`, `BgRemover`, `ImageEditor`): optional `preset` prop.
- New `src/layouts/VariantLayout.astro` (or ToolLayout props) + `src/pages/tools/image/<variant>.astro` x13.
- `src/pages/tools.astro`: Picmend first. `src/sections.js`/Nav: check Picmend reachability.
- `src/components/article/LinemendCallout.astro`: add a `brand` prop (reuse, no new component).
- `src/pages/articles/[slug].astro`: optional FAQPage/HowTo JSON-LD from frontmatter `faq`, author @id.
- `src/content.config.ts`: optional `faq` and `howto` frontmatter.
- New articles 1-3 in `src/content/articles/`.
