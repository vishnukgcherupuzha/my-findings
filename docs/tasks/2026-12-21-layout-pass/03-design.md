# Site-wide layout pass: use the width, say things once, stop needless rendering

## Context
The user's screenshots of /articles and /tools show wide empty bands on a ~1900px screen, while the nav spans the full
width. The read-only audits found the following:
- **No shared container.** Pages set their own widths (712, 1116, 1224, 1824px and others), so content edges never
  line up with the nav. Listing pages use 1, 3 or 4 columns for the same kind of card.
- **Repetition.** Tool pages render the ToolAbout and ToolAside steps, features and FAQ twice below 1440px. /tools shows
  brand cards and then the same tools again. Article pages show related items in the rail and again at the bottom. The
  home page shows the findings count twice. "No upload / free / in your browser" appears many times on one page.
- **Constant rendering.** The home page has a dot grid animating forever under a full-screen blend layer, a spotlight
  that repaints the full screen on every mouse move, and about 12 infinite animations, 96 of them flickering cells. It
  also ships 143 KB of JS plus React (206 KB) for a mostly static page. /findings loads React only for a hover tilt.
  The nav and the filter bar each apply a backdrop blur.

Decisions from the user: **keep the current look** (colours, fonts, brands); **wide grid with readable text**
(content up to about 1600px, prose about 70ch); **say each thing once per page** (SEO titles, descriptions and FAQs stay).

## Approach

### 1. Shared layout tokens (`src/index.css`), done first, used by everyone
- `--page-max: 1600px`, and `--gutter: clamp(16px, 4vw, 48px)`, which is the same as the nav, so edges line up.
- `--measure: 68ch` for running text.
- A `.wrap` utility: `max-width: var(--page-max); margin-inline: auto; padding-inline: var(--gutter)`. Footer uses
  the same gutter.
- Card grids use `repeat(auto-fill, minmax(300px, 1fr))`, giving 5 columns at 1920px, 4 at 1440px and 1 on a phone.
- Text that sits inside a wide box gets a companion column (TOC, related links, a screenshot or a key-facts panel)
  instead of empty space on the right.

### 2. Parallel agents, each owning separate files (no two agents edit one file)
| Agent | Owns | Work |
|---|---|---|
| A: hubs | `tools.astro`, `tools/[category].astro`, `VeilmendHub.astro` | Move to `.wrap`. On /tools, brand cards become a compact jump bar instead of repeating the sections below. Hub prose and FAQ go in two columns (FAQ beside the intro/guides), not 820px plus empty space. |
| B: tool pages | `ToolLayout.astro`, `ToolAbout.astro`, `ToolAside.astro`, `ToolEngage.astro`, `VariantAbout.astro` | Render steps, features and FAQ once: in the aside at ≥1440px, in the main column below that. Remove the `.ta-dup` copies. ToolEngage drops its stacked padding and lines up with the tool. The about text runs in two columns across the centre column. One privacy line per page. |
| C: articles | `articles/index.astro` (in the `my-findings-articles` worktree, on top of the search work), `articles/[slug].astro`, `article/Sidebar.astro`, `tags/[tag].astro`, `MoreTopics.astro`, `tutorials/*` | /articles index uses `.wrap` with 4–5 card columns, and the sticky filter bar drops its blur. Article page: left TOC, prose at `--measure`, right rail for related items, with no repeat at the bottom. Tag pages use the same card grid as /articles. |
| D: home + performance | `index.astro`, `Home.jsx`, `index.css` (animation blocks), `findings.astro`, `FindingCards.jsx`, `[topic].astro`, `about.astro`, `Base.astro` | Home becomes an Astro component with a tiny typewriter script, dropping about 350 KB of JS. Feature bands use their width (text plus a visual side by side). Show the findings count once. Remove `dotdrift`; the grain becomes a static image with no blend mode. Spotlight moves by `transform`, throttled to one update per frame, only on fine pointers. Pause all decorative animation off screen and in hidden tabs (one IntersectionObserver plus `visibilitychange`). `ping` animates `transform` instead of `box-shadow`. Flicker runs on hover only. Nav gets a solid background with no blur. FindingCards becomes static with the tilt as inline JS. Findings pages use `client:visible`. Grid cards use `--shadow-sm`. GTM loads after the page `load` event. |
| E: other pages | `contact.astro`, `Legal.astro`, `404.astro`, `src/topics/*/styles.css` (width only), `ComingSoon.astro` | Same container and gutter. Contact cards sit beside the text. Finding pages agree on one width. |

Each agent reads `docs/tasks/2026-12-21-layout-pass/03-design.md`, which is this table plus the tokens, and the
audit findings. Brand colours, fonts and tool behaviour stay unchanged; tools only get layout.

### 3. Housekeeping and order
- **Branches.** Work happens in a new worktree on `topic/layout-pass` from main. Agent C works in
  `my-findings-articles` so the search change and the /articles layout ship together.
- **Leftover process.** Stop the leftover test server on :4491 (pid 58641) from the search agent, and add its STATUS line.
- **Visual baselines.** Most pages change, so baselines are updated once, after review, from screenshots I check by eye.

## Verification
- `npm run lint`, `npm run build` and `npx vitest run`.
- The full Playwright suite on its own port. Fix `playwright.config.js` so `PORT` is honoured, so agents stop sharing :4410.
- Screenshots of home, /tools, /tools/pdf, /tools/privacy, one tool page, /articles, one article, /findings, /about
  and /contact at 1920, 1280 and 390px, in light and dark. Check that edges align with the nav, nothing is
  stretched, and nothing repeats.
- **Performance check:** load the home page, scroll it out of view, wait 2 seconds, then check that
  `document.getAnimations().filter(a => a.playState === "running").length === 0` and that the hidden tab does no
  repaint. Also compare home JS bytes before and after (target under 30 KB) and get a Lighthouse score for home,
  /tools and one tool page, before and after.
- Independent tester and reviewer agents, then I ask before any commit or deploy.

Estimated time: about 60–90 minutes with five agents in parallel.

## Implementation notes (lead)
- Tokens are already added in src/index.css: `--page-max: 1600px; --gutter: clamp(16px,4vw,48px); --measure: 68ch;`
  plus utilities `.wrap` (content-box, so content width = 1600px, outer = 1600 + 2*gutter) and `.card-grid`.
  Prefer using the tokens in your own scoped styles: `max-width: calc(var(--page-max) + 2 * var(--gutter)); margin: 0 auto; padding-inline: var(--gutter);`
- playwright.config.js now honours PORT. Run tests with your own port: `node tests/serve.mjs <port> &` then `PORT=<port> npx playwright test ...`.
  Ports: A 4501, B 4502, C 4503, D 4504, E 4505. Do NOT run `npm run build` concurrently in the same folder as another agent:
  build into its own dir with `npx astro build --outDir /tmp/<agent>-dist`? -> not supported by serve.mjs; instead only run `npm run lint`
  and visual screenshot checks with `npx astro dev --port <port>` (dev server, no build). The lead runs the full build + suite at the end.
- Do NOT update visual baselines; the lead does that once at the end.
- Keep brand colours, fonts, copy tone. Say each claim once per page. SEO title/description/FAQ text stays (may move, not be deleted).
- Do not commit.
