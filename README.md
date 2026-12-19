# My Findings

Research articles and interactive tools on AI, jobs, money and the future. Built with Astro (static HTML per page) and React islands, deployed on Cloudflare Pages with a Cloudflare Worker + D1 for the backend.

## Dev
```
nvm use            # Node 24 (Astro needs >= 22.23)
npm install
npm run dev        # http://localhost:4321
npm run build      # outputs ./dist
npm run preview    # wrangler dev: site + /api with a local D1
```

## Structure
- `src/pages/` routes. `[topic].astro` = interactive tools, `articles/[slug].astro` = articles, plus tags, legal pages, `rss.xml`, `robots.txt`, `llms.txt`, `llms-full.txt`, `ads.txt`, `og/[slug].png` (social images).
- `src/content/articles/*.mdx` articles. Copy `_template.mdx` to start one. The frontmatter is checked at build time.
- `src/topics/<slug>/` React tools. To add one, add its metadata in `src/topics/index.js` and render it in `src/pages/[topic].astro`.
- `src/site.js` site URL, author, AdSense id.
- `worker/` serverless API: `subscribe`, `views/:slug`, `feedback`. `migrations/` is the D1 schema.

## SEO and AI crawlers
Every page ships full HTML with a title, description, canonical URL, Open Graph image and JSON-LD. The sitemap is generated automatically. `robots.txt` allows search engines and AI bots (edit `src/pages/robots.txt.js` to change that). After deploying, submit `/sitemap-index.xml` in Google Search Console and Bing Webmaster Tools.

## Ads
Ads only render through `src/components/AdSlot.astro`, and only on articles with `ads: true` (articles marked `sponsored` never show ads). Set `PUBLIC_ADSENSE_CLIENT` and the slot ids (see `.env.example`). In AdSense, keep Auto ads off and turn on the Google CMP consent message for EEA/UK.

## Cloudflare setup
Hosted as a Cloudflare Worker (`my-findings`) with static assets from `dist` and a D1 database (`DB`), all configured in `wrangler.toml`.
- Deploy manually: `npm run deploy`. Workers Builds also deploys on every push to `main` (build command `npm run build`, deploy command `npx wrangler deploy`, env `NODE_VERSION=24`).
- DB schema changes: add `migrations/000N_*.sql`, then `npm run db:migrate`.
- Build vars (Worker > Settings > Build > Variables): `PUBLIC_ADSENSE_CLIENT`, `PUBLIC_AD_SLOT_ARTICLE_TOP`, `PUBLIC_AD_SLOT_ARTICLE_END`.
- Optional Turnstile: `npx wrangler secret put TURNSTILE_SECRET`.
- Security > Bots: keep "Block AI bots" off if you want AI search to cite you.

## Admin

There is no public sign-up. Accounts live in the `users` table (role `admin` or `user`).

```bash
npm run admin:create -- you@example.com          # create/reset an admin on the live site (asks for a password)
npm run admin:create -- you@example.com --local  # same, for local testing with `npm run preview`
```

Then sign in at `/admin/login`. The dashboard at `/admin` shows subscribers (search, remove, CSV export),
where people subscribe, most-viewed pages and recent feedback. Sessions last 30 days, are stored as SHA-256
hashes, and 5 failed logins from one IP lock it out for 15 minutes. `/admin` is excluded from the sitemap and robots.

Local dev: run `npm run dev:api` (local Worker + DB on :8787) next to `npm run dev`. Astro proxies `/api` to it.

Adding normal user logins later: create accounts with `--user`, and wrap new API routes in `requireRole("user", ...)`
(see `worker/auth.js`).
