# Brief (draft): SEO gaps from audit

## Already checked
- Old-URL redirects: already 301 (astro.config.mjs writes `dist/_redirects` with 301). No work needed, just verify live with curl after deploy.
- Title suffix: intentional in src/linemend.js (full "· Linemend by vshnoooooo", shortened to "· Linemend" past ~60 chars).

## Proposed scope
1. New intent pages using the editor (like add-text-to-pdf): /tools/pdf/sign-pdf (startTool image), /tools/pdf/fill-pdf (startTool text, flat forms only).
2. New intent pages using Organise: /tools/pdf/rotate-pdf, /tools/pdf/delete-pdf-pages (own title/H1/FAQ, same component).
3. Word to PDF tool (/tools/pdf/word-to-pdf): needs a real converter. Option A: in-browser docx render (docx-preview) then print-to-PDF. Option B: defer.
4. H1 fixes: image-to-pdf -> "JPG to PDF converter", pdf-to-images -> "PDF to JPG, PNG or WebP", plus "PDF to JPG" in body copy.
5. Expand best-free-pdf-editor (340 -> 900+ words, comparison table, screenshots).
6. New articles: how-to-merge-pdf, how-to-split-pdf, how-to-sign-pdf; set as `guide` on those tools.
7. Titles: always "· Linemend" (drop byline from <title>).
8. /sitemap.xml -> /sitemap-index.xml 301.
9. Person JSON-LD on home page with sameAs socials.

## Open questions
- Q1 Word to PDF: A (in-browser, layout approximate) or defer?
- Q2 Title suffix: always "· Linemend", or always the full byline?
- Q3 Social profile URLs for Person sameAs?
- Q4 Screenshots for the article: I generate via Playwright of the editor, OK?
- Q5 Fill PDF: flat forms only (typing on lines), or do you want real AcroForm field filling (new feature, bigger)?

## Answers (confirmed 14:16)
- Q1 Word to PDF: build it (in-browser, docx-preview render, then print or pdf export).
- Q2 <title> always ends "· Linemend". Header keeps "by vshnoooooo" link.
- Q3 Person JSON-LD (hidden code that tells Google "this site is by Vishnu, who is also @vshnoooooo on YouTube/Instagram/Facebook/GitHub"). Use src/profile.js socials, no new input needed.
- Q4 Playwright screenshots OK.
- Q5 Fill PDF fills real AcroForm fields (pdf-lib), plus flat-form typing fallback via editor link.
