# Status
- Branch: `topic/brand-tool-urls`
- Stages 1 to 3 approved by the user, 24 December 2026. Stage 4 code (steps 1 to 7), stage 5 test and stage 6 review: passed.
- Current: stage 7, waiting for the user's "yes, commit and push" for Push A (every tools switch off).

## After Push A
- Check the Workers Builds log, and `curl` every Veilmend page, old and short, for exactly one policy.

## Before Veilmend is on
- Update `brands.test.js:23` (expects all switches at 0); run the brand specs with Veilmend alone at 302.
- User: is `TURNSTILE_SECRET` set in Cloudflare? Which Workers plan? Tool pages now count as Worker requests.

## Before Picmend and Linemend are on
- Step 8 (draft move) and a real iPhone test.
- Linemend: Images to PDF can't open the editor offline on the subdomain (`ImageToPdf.jsx:84`).

## Decided
- About a week on 302 per brand before 301.

## Separate
- `protect-id-photo.spec.js:287` already fails on `de692bd` in all four browsers. Cause not investigated.
