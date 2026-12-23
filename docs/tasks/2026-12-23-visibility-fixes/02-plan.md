# Visibility fixes: plan and design

Approved by the user on 2026-12-23 (one plan covering stages 1 to 3). Commit and push still need separate permission.

## Part A: visibility fixes (`topic/visibility-fixes`)

1. **Comparison articles** (`src/content/articles/`)
   - `ilovepdf-alternative`: iLovePDF does edit existing text. The real difference is upload versus on-device. Remove Word to PDF, protect, unlock, watermarks and page numbers from the "does not have" list, and add those rows to the tools table. Keep OCR and audited e-signatures as its advantages.
   - `smallpdf-alternative`: remove Word to PDF, protect and unlock from the missing list. "Edit text: Pro only" is correct.
   - `free-adobe-acrobat-alternative`: remove protection, redaction and Word to PDF from the missing list. Recheck the claims about what is paid.
   - `best-free-pdf-editor`: fix the iLovePDF row, and change Adobe online from "Limited" to "No, paid plan".
   - All comparisons, including `remove-bg`, `tinypng` and `private-photo-editor`: add one plain line near the top, "I built Linemend/Picmend, so weigh this comparison with that in mind." Set `updated: 2026-12-23` and add sources.
2. **Sitemap** (`astro.config.mjs`)
   - Leave out `/tags/`.
   - Articles use their own `updated ?? date`, matching the date readers see.
   - Tool pages use the history of their own block in `src/tools.js` (`git log -L`, about 15 ms each), not the whole file.
   - If the git copy is shallow, fetch the full history. If that fails, omit git-based dates rather than publish false ones.
3. **Tag pages** (`src/pages/tags/[tag].astro`): pass the existing `noindex` prop. Links on them are still followed.
4. **Analytics** (`src/layouts/Base.astro`): load only on the production hostname.
5. **Finished-task counter**
   - Reuse `POST /api/views/:slug` with `done-<tool>`. No database migration.
   - In `ToolEngage.astro`, listen for the existing `tool:done` event plus a new `tool:copied` event from the copy buttons in the text scrubber, PDF scrubber, secret checker and shared `CopyButton`. Copying must not open the "Done!" box.
   - Count once per page load, with an empty body. Skip automation and localhost.
   - `worker/admin.js`: show finished tasks separately so they don't inflate page views.
   - Anyone watching the Network tab will see this one request on Veilmend, so the privacy page must say so.
6. **What we send and what we don't**: add a short section to `privacy.astro` covering analytics, the counter, YouTube and ads. Link it from the tool pages, and fix any wording the counter makes untrue.

## Verification

**Part A**
- Run lint, build, typecheck, unit tests and the affected Playwright specs.
- Build from a `--depth 1` clone: the sitemap must have no `/tags/` and no single shared date.
- Turn the automation flag off in a test: one empty POST per finished task, with no file name or text in it.
- After the push: check the live sitemap, a tag page and the corrected articles.
