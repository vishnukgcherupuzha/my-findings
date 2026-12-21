# Test report (21 Dec 2026, Node 24.24.0)

- `npm run lint`: exit 0 (warnings only, existing React-hooks kind).
- `npm run build`: 115 pages built. `[linemend] service worker`: 135 files precached. `[picmend] service worker`: 100 files precached. Both `dist/tools/pdf/sw.js` and `dist/tools/image/sw.js` written.
- Title/description/link check over `dist/tools/image` and `dist/articles`: 0 titles over 60, 0 descriptions over 160, 0 broken internal links.
- AI privacy page: one H1, title "Is Picmend AI Private? On-Device Models Explained · Picmend" (59), JSON-LD has BreadcrumbList, Article, FAQPage with 6 questions.
- All 8 target articles render one `/picmend/shots/*` image each.
- Dev-server browser checks by the coder agents (Playwright): Install appears in the editor row after `beforeinstallprompt`, iOS hint is topmost at 1440/1024/390px, Share and Feedback dialogs open from the editor including from full screen; Linemend pages keep their own manifest and copy.

Not tested: a real install and an offline run on a production build; visual check of Privacy/Terms/Contact (HTML output unchanged per the coder's diff of the build).
