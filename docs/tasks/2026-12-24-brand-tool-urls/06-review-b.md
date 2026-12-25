# Review B: today's visitors, correctness, quality (draft move)

**Verdict: no BLOCKING findings.** Uncommitted changes on `topic/brand-draft-move` against `fe2a013`, 24 December 2026. Read only: no tests or builds were run for this review. Data loss and security are in the other review.

## NIT, best fixed before Picmend or Linemend is on
1. **Screen readers aren't told about two changes.** Design section 7 asks for `role="status"`.
   - `ImageEditor.jsx:186`: "Moving your saved photo to its new address…" is in a plain `<p>`. The PDF editor's version is in a `role="status"` element.
   - `OldDraft.jsx:22`: "You have unfinished work at our old address." appears after the editor has opened, with no live region.
2. **`.hint` has no rule that reaches either editor** (`OldDraft.jsx:22`, `:29`, `:31`), so these lines look like body text. The design counts on the existing style. From searching the CSS; not looked at on screen.

## NIT, tests
3. **The switches being published are not browser-tested.** `playwright.config.js:30` builds all brands on or all off, never Veilmend alone. From the code, that state gives the same result as all off for this feature.
4. **No test keeps `/draft-bridge` out of the sitemap.** It is out in the current build.

## Checked by reading
- **Switches 0 / 0 / 302:** `draftApps()` is empty, so no page gets `data-draft-from`. `moveDraft` and `draftOpened` return at once: no frame, listener, wait or stored value. Saved drafts load as before.
- **Page output:** the build in `dist` (all switches off) has no `data-draft-from`, no bridge in the sitemap, and `frame-ancestors 'none'`. What is new: the unlinked `/draft-bridge` page, its header rule, and new editor scripts, so installed apps refresh their saved files as after any deploy.
- **Clash with `fe2a013`:** `EngageRow.jsx` and `Panels.jsx` are unchanged, and both editors still import and show the buttons.
- **Images to PDF:** the relative link gives `/tools/pdf/pdf-editor` on the main site and `/pdf-editor` on the subdomain. Each service worker has that path saved and ignores the query. Only `image-to-pdf` uses the component. The new test covers both addresses offline.
- **Clean-up:** the small window's listener stops when the empty screen goes; time limits are cleared on an answer; frames are removed. One listener stays after a restored draft, on purpose, to answer the small window after the reload.
- **Server rendering:** both editors are `client:only`, so the new store hook is safe.
- **Tests:** they check stored data on both sides, and the refusal tests have a positive control.
- **Text:** plain, and matches the design.
