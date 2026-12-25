# Status
- Push A (every tools switch off): live, commit `5a5d0d8`, 24 December 2026. 416 live checks passed, including one matching policy on every Veilmend page, old and short.
- Push B (Veilmend at 302): live, commit `226e5e2`, 24 December 2026. 337 live checks passed.
- Floating Share / Feedback / Install buttons: live, commit `fe2a013`, 24 December 2026. This branch is based on it.
- Step 8 (draft move) and the Linemend offline handoff: committed 25 December 2026 with Picmend and Linemend still off, so the draft move does nothing for visitors yet.
  - Checked before the commit (Node 24): lint, typecheck, 1358 unit tests, build, and the build on a local Worker. Playwright: 1703 passed, 41 skipped, 12 failed. The same 12 fail on `fe2a013`. Mobile `/articles dark` passes.
- **Before Picmend or Linemend is switched on:**
  1. Finish stage 5 with the switch on. Five probe failures are still unexplained: "P1b" (PDF and photo: nothing at the old address on the first visit, old tab used later), "P5" (PDF original missing; photo with no saved time) and "R2" (photo, popup blocked, WebKit). Recheck "A2b" (photo: Open it, then a file 40 to 220 ms later).
  2. Before Picmend: `role="status"` on the two moving messages, and a style for `.hint` in the editors. Before Linemend: don't replace `held` once the editor has opened (`state/store.js:38`, `state/source.js:25`).
  3. Rerun stage 6 on those code changes.
- `TURNSTILE_SECRET` is not set in Cloudflare (checked), so feedback works from every address.

## Around 31 December 2026
- If Veilmend has had no problems, ask the user about moving it from 302 to 301.

## Before Picmend and Linemend are on
- Real iPhone test of the draft move (steps in `05-test-report.md`). It needs the switch on: `/draft-bridge` answers nobody while a brand is off.
- **Safari's engine (WebKit 27.2) gives a frame on a subdomain its own empty IndexedDB**, unlike what section 7 of the design expected. So on Safari and every iPhone browser the hidden frame can't move the draft; the "Look for it" line and small window do. The line shows on an empty editor's first three visits, also to people with no old draft. **Decided by the user, 24 December 2026: keep asking Safari and iPhone visitors in the empty editor.**
- **Known gap, Safari and iPhone only:** the frame can't tell there, so after the three visits nothing asks again. Work saved later in a tab still open at the old address stays on the device but can't be reached. Other browsers look again on every visit with an empty editor.

## Decided
- About a week on 302 per brand before 301.

## Separate
- `protect-id-photo.spec.js:287` already fails on `de692bd` in all four browsers. Cause not investigated.
