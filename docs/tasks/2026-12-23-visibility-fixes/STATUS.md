# Visibility fixes

- Stages 1 to 3: approved 2026-12-23 (design is in `02-plan.md`).
- Stage 4, code: done 2026-12-23. Lint, build, typecheck and unit tests pass; `dist/sitemap-0.xml` checked, also from a shallow clone.
- Branch: `topic/visibility-fixes`. Nothing committed.
- Stage 5, test: done 2026-12-23, see `05-test-report.md`. One plan item fails, so back to stage 4 (loop 1).
- Current stage and next step: see Loop 2 below.

## For the tester
- New specs: `tests/finished-tasks.spec.js`, `tests/unit/finished-tasks.test.js`, `tests/unit/sitemap-dates.test.js`.
- Baselines: 86 refreshed (privacy, and mobile tool pages). `tools-privacy-secret-checker` on mobile is not, because its wording changed too.

## Open points
- Copying in the favicon generator isn't counted. Image to text, PDF to HTML and the image editor now are, and are tested.
- `image-editor.spec.js:18` fails in WebKit on the base commit too (photo not restored after reload). Needs its own task.
- Nothing on the site sends plain page views to `/api/views`, so "Most viewed" on /admin and "Page counts" in the privacy page describe a counter that isn't running.
- After the push, check Cloudflare's build log for "[sitemap] no full git history", and the live sitemap.

## Loop 1 (after the test report)
- Finding 1 fixed: the four image comparisons have sources. Checking them on official pages also corrected two claims: Photopea has one-click background removal, and Canva's remover has limited free downloads (not Pro only).
- Finding 2: the two secret-checker mobile baselines were refreshed. The reworded sentences are intended (plan item 6).
- Finding 3 (WebKit photo restore) exists on main too, so it is a separate task.
- Stage 6, review: done 2026-12-23, see `06-review.md`. 2 blocking findings, so back to stage 4 (loop 2).

## Loop 2 (after the review)
- B1: the privacy page says the IP isn't kept with the count, but Worker request logs probably hold it (`wrangler.toml`).
- B2: the iLovePDF article's list of iLovePDF advantages misses Excel and PowerPoint to PDF, and creating forms.
- Next: coder fixes both, recheck, then ask the user before commit and push.

## Loop 2 (after the review)
- B1 fixed: `wrangler.toml` turns off per-request Worker logs (`invocation_logs = false`), so no IP address is logged next to the count. Errors and our own log lines stay.
- B2 fixed: the iLovePDF article lists Excel and PowerPoint to PDF and creating forms as gaps.
- Non-blocking 1, 2, 4, 5 and 7 fixed. The history fetch now skips big files (about 30 MB instead of 380); all 80 non-article dates match the full history.
- Left as is: page counts wording (3) and cancelled prints counting as finished (6, goes away with the PDF download).
- Rechecked: lint, typecheck, 1043 unit tests, affected Playwright specs, `/privacy` screenshots.
- Delivery: the user approved commit, merge to main and push on 2026-12-23.
