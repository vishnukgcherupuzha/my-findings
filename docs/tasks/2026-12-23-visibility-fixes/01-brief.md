# Visibility fixes: brief

Approved by the user on 2026-12-23 (one plan covering stages 1 to 3). Commit and push still need separate permission.

## Context

You pasted a report on why vshnoooooo.uk has no visibility and asked me to check it. I compared it with the code, the live site and competitors' own pages. Most of it holds. You chose to fix the site-side problems, add your own finished-task counter, and build a real PDF export.

**Report claims that hold**
- The live sitemap has 136 URLs, 18 of them tag pages, and 109 share one date (22 Dec 16:15:46).
- The iLovePDF article is wrong about text editing, and wrong about five tools Linemend "does not have".
- The PDF editor saves through the print dialog.

**Report claims that need correcting**

| Report says | What I found |
|---|---|
| Stop Analytics loading in automated tests | Already done on 22 Dec (`fb63291`): `Base.astro` skips it under automation and the test fixture blocks it. Tag Manager went live on 20 Dec, which fits the 21 Dec spike. Your own visits on localhost still count. |
| Sitemap dates are just wrong | The date is exactly the last commit's time. The likely cause is Cloudflare building from a shallow git copy, so every file looks changed in that commit. |
| iLovePDF has edited text since May 2025 | Editing is confirmed, but the post I found is dated 27 Feb 2026. We won't state a start date. |
| Check the other comparisons | Smallpdf and Acrobat have the same error (they omit protect, unlock, redact and Word to PDF). `best-free-pdf-editor` repeats the iLovePDF error. I saw no such error in the remove.bg article. |
| Decide whether to open-source the scrubber | The GitHub repo is **already public**, with no licence file. |
| Ads | No ad code loads on the live iLovePDF article today. |

I couldn't check Search Console, Analytics or the Facebook link (both spellings answer 200).
