# My Findings

Research articles and interactive tools on AI, jobs, money and the future. Built with Astro (static HTML per page) and React islands, deployed on Cloudflare Pages with Pages Functions + D1 for the backend.

## Dev
```
nvm use            # Node 24 (Astro needs >= 22.23)
npm install
npm run dev        # http://localhost:4321
npm run build      # outputs ./dist
npm run preview    # wrangler pages dev: site + /api with a local D1
```

## Structure
- `src/pages/` routes. `[topic].astro` = interactive tools, `articles/[slug].astro` = articles, plus tags, legal pages, `rss.xml`, `robots.txt`, `llms.txt`, `llms-full.txt`, `ads.txt`, `og/[slug].png` (social images).
- `src/content/articles/*.mdx` articles. Copy `_template.mdx` to start one. The frontmatter is checked at build time.
- `src/topics/<slug>/` React tools. To add one, add its metadata in `src/topics/index.js` and render it in `src/pages/[topic].astro`.
- `src/site.js` site URL, author, AdSense id.
- `functions/api/` serverless API: `subscribe`, `views/:slug`, `feedback`. `migrations/` is the D1 schema.

## SEO and AI crawlers
Every page ships full HTML with a title, description, canonical URL, Open Graph image and JSON-LD. The sitemap is generated automatically. `robots.txt` allows search engines and AI bots (edit `src/pages/robots.txt.js` to change that). After deploying, submit `/sitemap-index.xml` in Google Search Console and Bing Webmaster Tools.

## Ads
Ads only render through `src/components/AdSlot.astro`, and only on articles with `ads: true` (articles marked `sponsored` never show ads). Set `PUBLIC_ADSENSE_CLIENT` and the slot ids (see `.env.example`). In AdSense, keep Auto ads off and turn on the Google CMP consent message for EEA/UK.

## Cloudflare setup (one time)
1. Pages project: build `npm run build`, output `dist`, env var `NODE_VERSION=24`, plus `SITE_URL` and the AdSense vars.
2. `npx wrangler d1 create my-findings`, put the id in `wrangler.toml`, then run `npm run db:migrate`.
3. Optional: create a Turnstile widget and run `npx wrangler pages secret put TURNSTILE_SECRET`.
4. Turn on Cloudflare Web Analytics. Under Security > Bots, make sure "Block AI bots" matches your robots.txt choice.
