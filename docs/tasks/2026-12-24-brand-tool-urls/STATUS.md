# Status
- Push A (every tools switch off): live, commit `5a5d0d8`, 24 December 2026. 416 live checks passed, including one matching policy on every Veilmend page, old and short.
- Push B (Veilmend at 302): live, commit `226e5e2`, 24 December 2026. 337 live checks passed.
- Floating Share / Feedback / Install buttons: live, commit `fe2a013`, 24 December 2026. This branch is based on it.
- Step 8 (draft move) and the Linemend offline handoff: committed 25 December 2026 with Picmend and Linemend still off, so the draft move does nothing for visitors yet.
  - Checked before the commit (Node 24): lint, typecheck, 1358 unit tests, build, and the build on a local Worker. Playwright: 1703 passed, 41 skipped, 12 failed. The same 12 fail on `fe2a013`. Mobile `/articles dark` passes.
- **Linemend and Picmend on at 301** (branch `topic/linemend-picmend-live`, 25 December 2026). Decided by the user: 301 straight away, and go live without explaining the five draft probe failures.
  - Done: links drawn by React (`src/lib/toolHref.js`), redirects from the Worker cached for an hour at most, the three small draft fixes, and `tests/brand-links.spec.js`.
  - Checked: 1359 unit tests, lint, typecheck, build, and 80 desktop Chromium tests (`brand-*` and `image-editor`). Not run: the full suite, Firefox, WebKit, a separate review.
  - **Still unexplained:** "P1b" (PDF and photo: nothing at the old address on the first visit, old tab used later), "P5" (PDF original missing; photo with no saved time), "R2" (photo, popup blocked, WebKit), "A2b" (photo: Open it, then a file 40 to 220 ms later). The probe files are gone. Look here first if someone reports a missing draft.
- `TURNSTILE_SECRET` is not set in Cloudflare (checked), so feedback works from every address.

## Around 31 December 2026
- If Veilmend has had no problems, ask the user about moving it from 302 to 301.

## Once Picmend and Linemend are on
- Still to do: real iPhone test of the draft move (steps in `05-test-report.md`). Step 1, the unfinished edit at the old address, has to be made before the push.
- **Safari's engine (WebKit 27.2) gives a frame on a subdomain its own empty IndexedDB**, unlike what section 7 of the design expected. So on Safari and every iPhone browser the hidden frame can't move the draft; the "Look for it" line and small window do. The line shows on an empty editor's first three visits, also to people with no old draft. **Decided by the user, 24 December 2026: keep asking Safari and iPhone visitors in the empty editor.**
- **Known gap, Safari and iPhone only:** the frame can't tell there, so after the three visits nothing asks again. Work saved later in a tab still open at the old address stays on the device but can't be reached. Other browsers look again on every visit with an empty editor.

## Decided
- About a week on 302 before 301: now Veilmend only.

## Separate
- `protect-id-photo.spec.js:287` already fails on `de692bd` in all four browsers. Cause not investigated.
