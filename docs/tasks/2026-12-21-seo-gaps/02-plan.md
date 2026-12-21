# Plan (branch topic/seo-gaps, one commit per step)
1. Quick wins: titles always "· Linemend" (src/linemend.js); /sitemap.xml 301 -> /sitemap-index.xml (astro.config redirects); Person JSON-LD on home from PROFILE.socials; H1s "JPG to PDF converter" and "PDF to JPG, PNG or WebP" + body copy.
2. Rotate PDF and Delete PDF pages: tools.js entries + pages reusing OrganisePdf; trim Organise keywords to avoid cannibalising.
3. Sign PDF: editor intent page (startTool image) with sign-specific copy/FAQ.
4. Fill PDF: new FillPdf.jsx. pdf-lib reads AcroForm fields, renders a form list (text, checkbox, radio, dropdown), writes values, optional flatten, download. No fields -> message + "Type on it in the editor" link.
5. Word to PDF: new WordToPdf.jsx. docx-preview renders .docx in browser, download via print dialog (same approach as editor). Lazy-load lib.
6. Articles: expand best-free-pdf-editor to ~900 words with comparison table + 2 Playwright screenshots; new how-to-merge-pdf, how-to-split-pdf, how-to-sign-pdf; set `guide` on tools.
7. OG images/sitemap/llms pick up new tools automatically (verify).
Checks: npm run lint, build, test; Playwright smoke on new pages.
