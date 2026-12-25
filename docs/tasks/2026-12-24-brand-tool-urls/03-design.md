# Design: every tool on its brand's subdomain

One Astro build, one Worker. Pages stay built at `/tools/<category>/<slug>`; the Worker maps short addresses to those files. No D1 change, no migration, no `/api/*` change.

```mermaid
flowchart LR
  S[src/brands.js switches] --> B[astro build]
  B --> H[dist HTML, links already final]
  B --> D[dist/_brand/build.mjs<br>switches, pages, aliases, policies]
  B --> P[dist/_brand/BRAND/<br>sw.js, manifest, retired-sw.js]
  D --> W[Worker: worker/brands.js]
  D --> T[tests/serve.mjs]
  V1[main site: articles, everyday] --> A[Static assets]
  V2[brand subdomain, or old /tools/ path] --> W --> A
  E[Editor on subdomain] <-->|draft messages| R[main site /draft-bridge]
```

## Changes from the plan

| Plan | Design | Why |
|---|---|---|
| Shipping with switches off changes nothing | **It changes how Veilmend is served, from the first push** | `/tools/privacy/*` becomes Worker-first at once, so `_headers` can't be relied on for the old addresses either. The Worker must set the policy on both old and new addresses, checked on a real Worker before that push |
| Generated file holds policies | It also holds switches, page list and aliases | Build and Worker can't disagree. Today's `BRAND_HOMES` override reaches the build but not the deployed Worker |
| Tests on `*.localhost` | Tests on `*.site.localhost` | Browsers should treat `localhost` and `linemend.localhost` as different sites, so the draft test would fail for a reason that isn't true live |
| Main-site pages stay static | `/tools` also goes through the Worker | The editors go to `/tools`; on a subdomain that must lead back to the main site |
| Point `REDIRECTS` at new addresses | `REDIRECTS` keeps old paths; the build converts them | Keeps `redirects.spec.js` and the switch working |
| If the hidden frame fails in a browser, stop and ask | A small window does the same move | On the main site's own page storage is always readable. Still stop and ask if both fail |

## 1. Switches and helpers: `src/brands.js`

```js
/** @typedef {0 | 302 | 301} Mode   0 = off */
const TOOLS = { linemend: 0, picmend: 0, veilmend: 0 };           // the committed switch
export function toolModes(env, base = TOOLS)                       // -> Record<id, Mode>
export const SWITCHES = { homes: BRAND_HOMES_LIVE, tools: toolModes(globalThis.process?.env?.BRAND_TOOLS) };
export const brandOf    = (path) => /* Brand | undefined: the hub or anything under it */
export const shortPath  = (path) => /* "/tools/pdf/x" -> "/x", "/tools/pdf" -> "/" */
export const modeOf     = (path, sw = SWITCHES) => /* hub: homes ? 301 : 0; page: sw.tools[id]; else 0 */
export const publicUrl  = (href, sw = SWITCHES) => /* always absolute; keeps ?query and #hash */
export const publicHref = (href, sw = SWITCHES) => /* absolute if that page is on, else unchanged; replaces homeHref */
```

- `BRANDS` entries gain `id` (`linemend`…). The second argument changes from a boolean to `sw`; update `brands.test.js` and `Footer.astro`.
- `BRAND_TOOLS`: `off`, `302` or `301` for all, or `veilmend=302,picmend=off` (unnamed brands keep the committed value). Anything else throws and stops the build.
- **Build and Worker only.** Browser code can't see the override, so it reads what the page was built with (`data-` attributes).

## 2. Routing: `worker/brands.js`

```js
export function brandRouter(data) // data = default export of dist/_brand/build.mjs
// .route(url)   -> { redirect, status } | { serve: builtPath } | { file: distPath } | null (plain asset)
// .link(href)   -> absolute href, or null to leave alone (as brandLink today)
// .headers(path, status, type) -> { set: Record<string,string>, refuse: boolean }
// .respond(request, env, url)  -> Response
```

M = that brand's mode. The query is always kept. "Variants" = trailing slash or `.html`.

| Host | Path | Off | On |
|---|---|---|---|
| Main | `/tools/pdf` | 301 `linemend/` (as now) | same |
| Main | `/tools/pdf/merge-pdf` | 200 | M to `linemend/merge-pdf` |
| Main | …its variants | asset server's 307 to clean path | M, straight to the short address |
| Main | alias `/tools/pdf/organize-pdf` | 301 to `/tools/pdf/organise-pdf` | M to `linemend/organise-pdf` |
| Main | `/heic-to-jpg` and variants | 301 to `/tools/image/heic-to-jpg` | M to `picmend/heic-to-jpg` |
| Main | `/tools/pdf/sw.js` | current worker | `retired-sw.js`, 200, **never a redirect** |
| Main | `/tools/pdf/manifest.webmanifest` | 200 | 200, unchanged |
| Main | `/tools/pdf/nope`, `/merge-pdf`, `/sw.js` | 404 | 404 |
| Main | `/`, `/tools` | 200 | 200 |
| Own brand | `/` | hub | hub |
| Own brand | `/merge-pdf` | **200** (private check; canonical is the old address, nothing links here) | 200 |
| Own brand | `/merge-pdf` variants | 302 to `/merge-pdf` | M |
| Own brand | `/tools/pdf/merge-pdf`, variants, aliases | 302 to the short path, **same host** | M, same host |
| Own brand | `/sw.js`, `/manifest.webmanifest` | the brand's file | same |
| Any brand | another brand's old path, or `/heic-to-jpg` on Linemend/Veilmend | 302 to `publicUrl(page)` | that brand's M |
| Any brand | `/tools` | 302 to main `/tools` | same |
| Any brand | unknown slug, or another brand's short slug | 404 | 404 |
| Other (`localhost:8787`, `workers.dev`) | aliases | 301 to the `/tools/…` path | same |
| Other | everything else | plain asset | same |

- **404s are real:** fetch the unknown path from `ASSETS`, which returns the 404 page with status 404. Never fetch `/404`, which is a 200.
- **No loops:** a redirect only goes to (a) a brand's short path on its own host, which always serves, or (b) a main-site `/tools/…` page whose brand is off, which serves. A unit test routes every host x page x variant x switch state and asserts the target serves.
- **Short links in `_redirects`** (`/pdf/edit`, `/remove-bg`…): written as `publicUrl(to)`, status `modeOf(to) || 301`.

**Headers the Worker sets itself**

| Response | Headers |
|---|---|
| All | `nosniff`, `referrer-policy` (as now) |
| Transformed HTML | no `etag`; conditional headers dropped from the asset request |
| 200 HTML directly under `/tools/privacy/`, on **any** host | policy from the build file. **Missing: 500, `no-store`, page not sent** |
| `sw.js` (all kinds) | `cache-control: no-cache`; Veilmend also `SW_POLICY` |
| Manifests | `application/manifest+json`, `max-age=3600` |

Hub and tutorial pages keep no strict policy, as today.

## 3. Links

**Mechanism: a post-build step**, `scripts/brand-links.mjs`, `rewriteLinks(dir)`. In every built HTML file, outside `<script>`, each `<a href="/…">` becomes `publicHref(href)`.

| Where | Result |
|---|---|
| Articles, `/tools`, everyday | Straight to the new address, still static, no source edits in about 40 articles |
| `astro dev` | Step doesn't run: `/tools/…` links work on localhost |
| Existing Playwright tests | Run against a `BRAND_TOOLS=off` build: unchanged |
| Brand subdomain | The Worker's `HTMLRewriter` sends the remaining `/…` links to the main site, as now |
| Links React draws later, `location.assign("/tools/…")` | One redirect; same-brand ones stay on the subdomain, so images-to-PDF keeps its document |

React keeps the server-written `href` on hydration. The step runs **before** the policy and service worker steps.

Not links, so use `publicUrl()` in source: `tools.js` (`toolSeo`), `picmendVariants.js` (`variantAbs`), `tools.astro`, `[category].astro`, `tutorials/index.astro`, `ai-privacy.astro`, `llms.txt.js`, `ToolEngage.astro`.

`Base.astro`: when the page's brand is on, WebSite name/url and the analytics host come from the brand, for tools as well as the hub. Once tools are on, the hub also gets the manifest and Install. `LinemendInstall` renders with it. The sitemap already uses `publicUrl`, and still passes the old URL to `lastmodFor`.

## 4. `run_worker_first`: 70 entries

`*` matches any characters, so `/merge-pdf*` covers the page and both variants.

| Group | Entries | Count |
|---|---|---|
| Fixed | `/api/*` `/ai/*` `/` `/tools` `/tools/pdf` `/tools/image` `/tools/privacy` `/tools/pdf/*` `/tools/image/*` `/tools/privacy/*` `/tutorials*` `/sw.js` `/manifest.webmanifest` | 13 |
| Linemend | `/add-image-to-pdf*` `/add-page-numbers*` `/add-text-to-pdf*` `/compress-pdf*` `/delete-pdf-pages*` `/fill-pdf*` `/highlight-pdf*` `/image-to-pdf*` `/merge-pdf*` `/organise-pdf*` `/pdf-editor*` `/pdf-to-html*` `/pdf-to-images*` `/pdf-to-word*` `/protect-pdf*` `/redact-pdf*` `/rotate-pdf*` `/sign-pdf*` `/split-pdf*` `/unlock-pdf*` `/watermark-pdf*` `/whiteout-pdf*` `/word-to-pdf*` | 23 |
| Picmend | `/add-text-to-photo*` `/ai-privacy*` `/blur-face*` `/compress-image*` `/compress-image-to-100kb*` `/compress-image-to-20kb*` `/compress-image-to-50kb*` `/convert-image*` `/crop-image*` `/favicon-generator*` `/heic-to-jpg*` `/image-editor*` `/image-to-text*` `/instagram-image-size*` `/passport-photo-maker*` `/passport-photo-size*` `/photo-collage*` `/png-to-jpg*` `/remove-background*` `/remove-object-from-photo*` `/resize-image*` `/upscale-image*` `/watermark-image*` `/webp-to-jpg*` `/white-background*` `/youtube-thumbnail-size*` | 26 |
| Veilmend | `/licences*` `/password-generator*` `/pdf-scrubber*` `/protect-id-photo*` `/remove-photo-metadata*` `/screenshot-scrubber*` `/secret-checker*` `/text-scrubber*` | 8 |

Never write `/tools/pdf*`: it would catch old links such as `/tools/pdf-editor`.

**Unit test** (`tests/unit/worker-first.test.js`, no build needed): expected list = the fixed 13 + one entry per `.astro` file not starting with `_` in `src/pages/tools/{pdf,image,privacy}/`. Fails if the sets differ, if two brands share a slug, or if there are more than 90 entries. The five unreleased Veilmend tools would make 75.

## 5. Build file: `dist/_brand/build.mjs`

```js
export default {
  switches: { homes: true, tools: { linemend: 0, picmend: 0, veilmend: 0 } },
  pages: { linemend: ["", "merge-pdf", "tutorials", "tutorials/why-linemend"], /* … read from dist */ },
  redirects: { "/heic-to-jpg": "/tools/image/heic-to-jpg" /* … REDIRECTS */ },
  policies: { "/tools/privacy/text-scrubber": "default-src 'none'; …" },
  swPolicy: "…",
};
```

| Question | Answer |
|---|---|
| Written by | New `scripts/brand-build.mjs`; policies returned by `writeVeilmendCsp()`, which also keeps writing `_headers` |
| In git | No, `dist` is ignored. It always belongs to the pages beside it |
| Worker | `worker/index.js` imports `../dist/_brand/build.mjs`; Wrangler bundles it after the build |
| Clean checkout | Wrangler already needs `dist`. Without a build it stops with a missing-file error; the README comment in `wrangler.toml` says to run `npm run build` |
| Unit tests | Pass their own small `data` to `brandRouter()`; no build needed |
| Public? | Yes, harmless: addresses and headers anyone can already see |

## 6. Install and offline

`writeAppSw` gains `{ out, pages, toUrl }`; one trace of the assets writes both versions.

| File | Served at | Content |
|---|---|---|
| `dist/tools/<cat>/sw.js` | Main, brand off | As now |
| `dist/_brand/<id>/sw.js` | `<brand>/sw.js`, scope `/` | `PAGES` listed explicitly (`/` + short paths), fallback `/pdf-editor`, `/image-editor` or `/text-scrubber`. Salt adds the switches and policies |
| `dist/_brand/<id>/manifest.webmanifest` | `<brand>/manifest.webmanifest` | Current manifest with `id`, `start_url`, `file_handlers`, `shortcuts` through `shortPath`; scope `/` |
| `dist/_brand/<id>/retired-sw.js` | Main old `sw.js`, brand on | `skipWaiting`; on activate deletes `<id>-*` caches and unregisters. Picmend at 301 also deletes `transformers-cache` (old AI models) |

- `LinemendInstall.astro`: old scope if the path starts with it, else `/` when the hostname starts with `<brand>.`, else nothing.
- The Worker swaps `link[rel=manifest]` to `/manifest.webmanifest` on brand hosts.

| Installed app from the old address | Behaviour |
|---|---|
| Before | As now |
| After, online | Opens and is redirected. Works, but the browser shows an address bar because it has left the app's scope. Install again from the new address |
| After, offline, not opened online since | Old cached pages still open |
| After its worker is retired, offline | Doesn't open; needs the new install |

## 7. Moving drafts (Linemend, Picmend)

**Files:** `src/pages/draft-bridge.astro` (own bare HTML, no `Base`, no analytics, `noindex`, out of the sitemap), `src/lib/draftMove.js`.
**On/off:** `Base` writes `<html data-draft-from="https://vshnoooooo.uk">` on Linemend/Picmend pages only while that brand is on. No attribute, no bridge.

**Headers** for `/draft-bridge`, in `_headers` (static): `default-src 'none'; script-src 'self' <hashes>; style-src 'self' 'unsafe-inline'; base-uri 'none'; frame-ancestors <origins of the brands that are on, else 'none'>`, plus `Cache-Control: no-cache`.

**Allowlist:** exact origin to one app (`https://linemend…` reads only `pdf-editor`, `https://picmend…` only `picmend-editor`), only for brands that are on. The bridge checks `event.origin` and `event.source`; the editor posts with an exact `targetOrigin`. The rest runs over a `MessagePort`.

| Step | From | Message |
|---|---|---|
| 1 | Editor | `{ v: 1, type: "get", app }` + port, after the frame's `load` |
| 2 | Bridge | `none`, `blocked`, or `{ type: "found", stamp }` |
| 3 | Editor | `send`, or `delete` if it already moved this stamp, or nothing if it has its own draft |
| 4 | Bridge | `{ type: "draft", stamp, … }`, bytes **transferred** as `ArrayBuffer`, not copied |
| 5 | Editor | Saves in one transaction, opens the draft, then `{ type: "delete", stamp }` |
| 6 | Bridge | Deletes only if the stored stamp still matches: `deleted` or `changed` |

| | Linemend | Picmend |
|---|---|---|
| Read | `kv`: `persist:pdf-editor` + `pe:src:<srcId>` | `session`: `last`, merged with the `localStorage` copy by `loadSession`'s rule; photos sent as bytes + type |
| Stamp | `draft.savedAt` | `at` (the later of the two) |
| Hook | `getItem` in `state/store.js`: `await moveDraft("linemend")`, then `readDraft` | Restore effect: `moveDraft("picmend").then(loadSession)` |
| Confirm (step 5) | `PersistGate onBeforeLift`, if `editor.savedAt === stamp` | After the restored `load` is dispatched |

- **Never overwrite:** "is there a draft here?" and the write share one read-write transaction. Any draft at the new address wins, whatever its date; the old one stays put and is offered on a later visit, once the new editor is empty. Two tabs are safe for the same reason.
- **Missing old database:** abort in `onupgradeneeded`, so the bridge never creates one.
- **Size:** one message, no chunks. A 30 MB draft briefly needs about twice that in memory. If storage is full, the write aborts whole and the old draft stays.
- **Time limits:** 3 s to hear step 2, 10 s to receive step 4, both under redux-persist's 15 s. After a limit the port closes, so a late draft can't land on top of new work. If the write itself runs past 15 s, the confirm check fails and the old draft is kept.
- **Remembered** in `localStorage["draft-move"]` as `{ asked, saved, stamp, tries, triedAt }`. `asked`: the old address has answered. `saved`: a draft stored here, maybe not opened yet. `stamp`: the last one opened here. Only `stamp`, or the draft open right now, allows the old copy to be deleted.
- **Asked again on every visit with an empty editor**, because a tab left open at the old address can still save there. The editor waits for the frame only until the first answer; later it opens at once and the frame looks in the background. What it finds is offered ("Open it"), never opened by itself. A draft with another stamp is new work.
- **Closed between save and open:** the draft counts as moved when it opens on a later visit (`saved` becomes `stamp`), and the old copy with that stamp is deleted then, or when it is next seen.
- **Failures:** the editor waits on the first three visits. After three failures in a row the frame tries at most once a day, in the background. An answer sets the count back to 0.
- **Safari's engine** gives the frame its own empty storage, so only the small window can tell. The line shows on an empty editor's first three visits and never again. Work saved at the old address after that isn't found.
- **A PDF draft without pages** can't be opened, so the bridge says `none` and leaves it where it is.
- **Partitioned storage looks empty, not blocked.** The bridge therefore answers `blocked`, never `none`, if `document.hasStorageAccess()` is false, IndexedDB throws, or a frame in Safari's engine finds nothing.

**If blocked:** the editor opens normally with one extra line and a button. The button opens `/draft-bridge?app=…` in a small window, which runs the same messages with `window.opener`. Then the editor reloads, opens the draft, and only then asks the window to delete the old copy.

### Screens

Existing styles only (`.pe-restoring`, `.hint`, `.btn`, `ie-*`), so no new visual design. The `frontend-design` skill wasn't available to this agent.

| Place | State | Text |
|---|---|---|
| Editor | Checking | "Checking for your last session…" (existing); Picmend "Getting ready…" (existing) |
| Editor | Found | "Moving your saved PDF to its new address…" / "…your saved photo…" |
| Editor | Moved | Opens with the draft, as any restored draft |
| Editor | Blocked (first 3 visits) | "Left something unfinished at our old address?" **Look for it** |
| Editor | Small window blocked | "Your browser blocked the small window. Allow pop-ups for this site, then press the button again." |
| Editor | Found after the editor opened | "You have unfinished work at our old address." **Open it** |
| Window | Ready | "Move your unfinished PDF" **Move it** |
| Window | Nothing there | "Nothing unfinished here. You can close this window." |
| Window | Done | "Moved. You can close this window." (closes itself) |
| Window | Failed | "Couldn't move it. It's still saved here." **Try again** |
| Window | Opened directly | "Open this from Linemend or Picmend." with links |

**Accessibility:** frame has `hidden`, `aria-hidden`, `tabindex="-1"`, `title`. Status text uses `role="status"`, failures `role="alert"`. Window has a real `<h1>`, `lang`, focus on its button, 44 px targets, visible focus, both themes. No motion added.

## 8. Tests

`tests/serve.mjs` serves two builds on one port:

| Host | Build | Routing |
|---|---|---|
| `localhost:4410` | `dist` (`BRAND_TOOLS=off`) | As now: every existing test unchanged |
| `site.localhost`, `<brand>.site.localhost` | `dist-brands` (`BRAND_TOOLS=302`) | The Worker's own `brandRouter()` |

It turns the local host into the live one, calls `route()`, `link()` and `headers()`, then replaces the four live origins with local ones in HTML and header values. So the routing code has no test hooks. `HTMLRewriter` is replaced by two small regexes here; the real one is covered by `wrangler dev`.

| Case | Chromium | Firefox | WebKit |
|---|---|---|---|
| A tool per brand works; old address lands in one hop; 404 | yes | yes | yes |
| Veilmend: policy on every page, no violations, nothing sent elsewhere | yes | yes | yes |
| Draft move: found, none, new one wins, 30 MB, changed during move, frame blocked then window | yes | yes | yes |
| Images to PDF handoff | yes | yes | yes |
| Share link, feedback, finished-task count, canonical | yes | – | – |
| Install, offline at `/`, old worker retired | yes | – | – |

New specs: `brand-urls.spec.js`, `brand-drafts.spec.js`, `brand-pwa.spec.js` (first two join `CROSS_BROWSER`).

**Unit:** `toolModes` parsing, helpers, the whole routing table, the loop check, missing policy gives 500, link rewriting skips scripts, short manifest, `worker-first.test.js`.

**Real Worker** (`wrangler dev`, each Host header, off and on): status, one policy header, canonical, manifest link, all `sw.js` forms, `/heic-to-jpg` on both hosts.

## 9. Order of work

| # | Step | Files | Safe with switches off |
|---|---|---|---|
| 1 | Switches and helpers | `src/brands.js`, `Footer.astro`, `brands.test.js` | Yes |
| 2 | Build file and policies | `scripts/brand-build.mjs`, `veilmend-csp.mjs`, `astro.config.mjs` | Yes |
| 3 | Router and Worker-first list | `worker/brands.js`, `worker/index.js`, `wrangler.toml`, unit tests | Yes, **after the real-Worker policy check** |
| 4 | Addresses and links | files in section 3, `scripts/brand-links.mjs` | Yes |
| 5 | Install and offline | `linemend-sw.mjs`, `LinemendInstall.astro`, `Base.astro` | Yes |
| 6 | Test server and specs | `tests/serve.mjs`, `playwright.config.js`, `.gitignore` (`dist-brands`), specs | Yes |
| 7 | Copy check | `privacy.astro`, FAQs, hub text | Yes |
| – | **Push A: all off.** Then **Push B: Veilmend 302**, later 301 | `src/brands.js` | – |
| 8 | Draft move | `draft-bridge.astro`, `draftMove.js`, `state/store.js`, `PdfEditor.jsx`, `ImageEditor.jsx`, `Base.astro`, spec | Yes |
| – | **Push C: step 8, off.** **Push D: Picmend 302**, later 301. **Push E: Linemend 302**, later 301 | `src/brands.js` | – |

**Undo:** set the brand to 0 and push. Short addresses keep working, so drafts already moved stay reachable there; they don't move back.

## To prove before switching on

| Claim | How | Blocks |
|---|---|---|
| Worker sends exactly one policy on old and new Veilmend addresses in production | `curl` every page after Push A | Push B |
| `/merge-pdf*` matches in production as in the installed Wrangler's code | `curl` with slash and `.html` | Push B |
| Wrangler bundles the import from `dist` on Workers Builds | Push A's build log | Push B |
| `TURNSTILE_SECRET` is not set (a code comment says so) | Dashboard | Push B |
| A main-site frame on a subdomain sees the normal, unpartitioned storage | Three browsers, then a real iPhone | Push D |
| An iPhone home-screen app still reaches its draft after the redirect | Real iPhone | Push D |
| `*.site.localhost` resolves, is secure and is one site in Firefox and WebKit | First run of step 6; otherwise send those browsers through `serve.mjs` as a proxy | Step 8 |
| `astro build --outDir` works with the post-build steps | Step 6 | Step 6 |

## Gate

Please approve this design, or say what to change. No code is written until you do.
