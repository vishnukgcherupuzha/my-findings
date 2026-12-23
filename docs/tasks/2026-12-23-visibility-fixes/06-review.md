# Review: visibility fixes

2026-12-23, uncommitted diff on `topic/visibility-fixes` (base 93d46a7), checked against `02-plan.md`.

**Verdict: 2 blocking findings, back to stage 4 (loop 2).** Both are small.

## BLOCKING

**B1. The privacy page says we don't keep the IP address with the count, but Worker logging probably does.**
`src/pages/privacy.astro:31`, `wrangler.toml:28-29`
- `[observability] enabled = true` turns on Workers Logs. By default it stores one log per Worker request, with "details such as the Request" (Cloudflare's docs).
- Cloudflare's documented header redaction covers cookies and names containing auth, key, secret, token or jwt. `cf-connecting-ip` isn't on that list. Not confirmed in the dashboard.
- Failure: someone copies text in a Veilmend tool. The count row has no IP, but a log entry can hold their IP, browser, the time and `done-text-scrubber`. Tool use never reached the Worker before this change.
- Fix: add `[observability.logs]` with `enabled = true` and `invocation_logs = false` (errors logged with `console.error` stay). Or say on the page that Cloudflare's request logs hold the IP for a few days.

**B2. The iLovePDF article's "still the better pick" list leaves out things iLovePDF does and Linemend doesn't.**
`src/content/articles/ilovepdf-alternative.mdx:65-73`
- It ends "If none of those apply, Linemend covers the job". iLovePDF's own pricing page, a listed source, has Excel and PowerPoint to PDF and PDF Forms on the free plan.
- Failure: a reader who needs Excel to PDF is told Linemend covers it. The Smallpdf and Acrobat articles both list that as a gap, so the three disagree.
- Fix: add Excel and PowerPoint to PDF, and creating fillable forms.

## NIT (non-blocking)

1. `worker/admin.js:18`: `LIMIT 50`, but 56 pages can count (42 tools, 14 landing pages). The least used ones drop off the list, though the total stays right. Use 100.
2. `src/pages/privacy.astro:32`: reads as if Cloudflare Web Analytics counts visits on Veilmend's tool pages. The live page has the script, but the page's own security policy only allows scripts from this site, so it should be blocked. It overstates what we collect. Older wording has the same problem.
3. `src/pages/privacy.astro:60`: "A running total of views for each page" describes a counter nothing uses (already in STATUS).
4. `src/content/articles/best-free-image-editor.mdx:16`: the answer to "which free image editor doesn't upload" names only Picmend among browser editors. The article's table and Photopea's site say Photopea is local too. Name both.
5. `src/content/articles/upscale-image-free.mdx:108`: says the model comes from Hugging Face. It comes from this site (`src/lib/ai/assets.js:10`), as `/tools/image/ai-privacy` says. Older error. The comment at `src/components/ToolEngage.astro:13` is stale too.
6. `src/components/tools/pdf-editor/PdfEditor.jsx:344,348`: a cancelled print still counts as finished, because the event fires when the dialog opens or closes. Read the PDF editor's number as an upper limit. Sharing from either editor isn't counted through this event.
7. `scripts/sitemap-dates.mjs:40`: the history download is about 510 MB and grows with every screenshot refresh. See the timing below.

## Checked, no finding

- **Counter:** empty POST, no cookies, errors swallowed, once per page load, landing pages use their own name. Copy events fire only after the copy worked. Fits Veilmend's `connect-src 'self'`.
- **Abuse:** same as `/api/views` today: anyone can already inflate numbers or add rows with a script. The new `done-` names add no new ability, and values are escaped on /admin.
- **Sitemap in a shallow clone from GitHub (this Mac, not Cloudflare):** fetch 19 s, then 56 tool dates in 1.1 s, all dated. `.git` grew from 128 to 642 MB. The fetch is capped at 60 s, and any git failure leaves dates out without failing the build.
- **Tag Manager:** built pages carry `data-host="vshnoooooo.uk"`. The live site answers there, and `www` and `http` redirect to it. No client-side navigation is used, and a page cached by the service worker keeps the same address and script.
- **Sources read:** iLovePDF (text editing, on the free plan), Smallpdf (text editing is Pro), TinyPNG (20 images, 5 MB, 3 conversions, 48 hours) and Photopea (local, one-click background removal) support the articles.
- **Sources I couldn't open:** both Canva pages and Adobe's editor page block scripts. Canva's limited free downloads, the remove.bg refunds and Adobe's free account rule are unchecked by me.
- **Old wrong claims:** none left in `src/`. `llms.txt` and `llms-full.txt` are built from the same articles.
- **Secrets and personal data:** none in the new or changed text files. Screenshots were not opened one by one.

## For delivery
- Stage files by name: `docs/tasks/2026-12-23-why-linemend-video/` is untracked and not part of this.
- After the push, check the build log for "[sitemap] no full git history" and for build time.

## Gate
B1 and B2 fixed and rechecked. Then the user must say "yes, commit and push".
