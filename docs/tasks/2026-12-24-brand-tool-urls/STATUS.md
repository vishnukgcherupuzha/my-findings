# Status
- Push A (every tools switch off): live, commit `5a5d0d8`, 24 December 2026. 416 live checks passed, including one matching policy on every Veilmend page, old and short.
- Current: Push B, Veilmend at 302, ready on `topic/veilmend-tool-urls-on`. Waiting for the user's "yes, commit and push".
- `TURNSTILE_SECRET` is not set in Cloudflare (checked), so feedback works from every address.

## After Push B
- Live check: old Veilmend addresses redirect in one hop, one policy per page, sitemap, sw.js, a feedback-free check of the finished-task count.
- After about a week without problems: Veilmend to 301.

## Before Picmend and Linemend are on
- Step 8 (draft move) and a real iPhone test.
- Linemend: Images to PDF can't open the editor offline on the subdomain (`ImageToPdf.jsx:84`).

## Decided
- About a week on 302 per brand before 301.

## Separate
- `protect-id-photo.spec.js:287` already fails on `de692bd` in all four browsers. Cause not investigated.
