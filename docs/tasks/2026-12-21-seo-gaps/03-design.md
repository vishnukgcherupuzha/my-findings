# Design
- Data: all new tools as ALL_TOOLS entries (single source of truth). Rotate/Delete pass a `mode` prop to OrganisePdf only for initial hint text, no behaviour fork.
- FillPdf: usePdfInput kit for loading; field list UI from kit.css; pdf-lib form.getFields(); save with updateFieldAppearances; checkbox "Flatten (make uneditable)". Encrypted -> existing password flow message.
- WordToPdf: accept .docx only (.doc unsupported, say so). docx-preview into an off-screen page container, preview shown, "Save as PDF" calls window.print with print CSS hiding chrome. Limits listed honestly (layout approximate, no .doc).
- Person LD: {"@type":"Person", name, url: SITE.url, sameAs: socials urls, Instagram first} on index.astro.
- Redirect: add {from:"/sitemap.xml", to:"/sitemap-index.xml"} to REDIRECTS.
- New dep: docx-preview (MIT, ~100 KB, lazy).
