# Review: push A (steps 1 to 7, every tools switch 0)

**Verdict: safe to push with the switches off. No BLOCKING findings.** Uncommitted changes on `topic/brand-tool-urls` against `de692bd`, 24 December 2026.

## Check before the push (account setting, not code)

**NIT 1. More requests count towards the Workers limit from push A, even with switches off.** `wrangler.toml:20-37`
- Tool pages were free static files. Now each one runs the Worker, and so does every page a service worker saves: 24 for Linemend, 26 for Picmend, 8 for Veilmend.
- A first visit to a Linemend tool is therefore about 25 requests. The page content changes on every build, so returning visitors save them all again after each deploy.
- Cloudflare's docs: on the free plan, paths in `run_worker_first` answer 429 once the daily limit is passed, with no fallback to the static file. At 100,000 a day (from memory, not checked) that is roughly 4,000 first visits.
- The plan in use is not recorded in the repository. Check the plan and daily requests in the dashboard. On the free plan, watch the count after the push.

## Fix before a brand is switched on

| Brand | Finding |
|---|---|
| Veilmend | **NIT 2.** `tests/unit/brands.test.js:23` expects every committed switch to be 0, so `npm test` fails in the commit that switches Veilmend on. Update it in that commit |
| Veilmend | **NIT 3.** The browser tests only cover all brands at 302 (`playwright.config.js:30`), not Veilmend alone, which is what goes live. Add that state, or repeat the real-Worker check on it. A spot check of it here passed |
| Veilmend | Still open from the design: `curl` checks in production, Workers Builds log, `TURNSTILE_SECRET`. If that secret is set, feedback messages without a token fail |
| Picmend | Draft move (step 8) and the real iPhone test, as planned |
| Linemend | **NIT 4, must fix. Images to PDF can't open the editor offline.** `ImageToPdf.jsx:84` goes to `/tools/pdf/pdf-editor?from=images`, which the subdomain's service worker doesn't know (`linemend-sw.mjs:33-34`). Reproduced in Chromium: old address 200 offline, subdomain `ERR_INTERNET_DISCONNECTED`. Use the short path on the subdomain, or map old paths in that worker, and add an offline test |
| Linemend | Draft move (step 8), as planned |

## Smaller nits
- CI runs only lint and build (`.github/workflows/ci.yml`), so none of the new tests guard a push to `main`.
- Playwright tests old addresses as plain files, not through the Worker, so only the unit tests catch a lost Veilmend policy there.
- An Images to PDF tab left open on the old address when Linemend is switched on loses its handoff: the document is saved on the old address and the editor opens on the new one. From reading the code, not reproduced.

## Checked and fine
- **Real Worker, `veilmend=302` only** (`wrangler dev`, separate copy): redirects, double-slash paths, POST, Range, `sw.js`, short links; policy present at the short address. No old Veilmend address left in the built HTML, text, XML or scripts.
- **Version skew:** the Worker's policies come from the same build and deploy as its pages. Brand pages drop `etag`; main-site 304s carry the current policy.
- **Build order:** links are rewritten before policies and service workers are made. `wrangler deploy --dry-run` bundles the `dist` import; `.nvmrc` is Node 24.
- **Existing service workers:** pages are network first, so redirects pass through. The old `sw.js` address never redirects.
- **Rollback:** set the brand to 0 and push. Short addresses still answer 200, so a remembered 301 doesn't loop.
- **Security:** redirect targets come only from known pages. No secrets in `dist/_brand/`.
- Unit tests for routing and the Worker-first list: 67 passed. `dist` is still the switches-off build.

## Gate
No blocking findings. Next is delivery, which needs the user's explicit "yes, commit and push".
