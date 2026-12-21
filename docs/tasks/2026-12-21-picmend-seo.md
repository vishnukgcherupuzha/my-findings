# Picmend SEO: parity with Linemend

## Done (this branch)
- /tools: order Linemend (PDF), Picmend (image), then "Other tools" (privacy, everyday). Brand names on category cards and group headings. `brand` field on categories in src/tools.js.
- Home: Picmend feature card under Linemend (Open the image editor). Tools row leads with PDF editor + Image editor. Hero copy names both.
- /tools/image: pitch list like PDF (image editor, on-device AI, no upload, no watermark).
- /articles: grouped Linemend / Picmend / Other with product filter (?product=). Group from `product` frontmatter or tags (PDF -> linemend, Image/Photo -> picmend). Windowed: all cards in HTML for crawlers, 24 shown, more load on scroll, content-visibility on cards.
- Copy: SITE.description, /tools title + description, /articles title, OG images (Picmend brand on image tool/category cards), llms.txt section names.

## Still to do (Linemend had these, Picmend does not)
1. Articles (biggest gap, Picmend group is empty today). Tag each with "Image":
   - how-to-remove-background-from-image, how-to-compress-image-to-100kb, how-to-convert-heic-to-jpg,
     how-to-resize-image-for-instagram, how-to-make-passport-photo-size, how-to-blur-faces-in-photo,
     how-to-add-text-to-photo, how-to-edit-photos-on-mac, free-photo-editor-guide.
   - Comparisons: remove.bg alternative, Photopea alternative, Canva photo editor alternative, TinyPNG alternative, best free photo editor.
   - Set `guide` on each image tool to its article. Add a PicmendCallout (copy of LinemendCallout) for articles.
2. Video tutorials: Picmend image editor full tutorial (tutorials.js is PDF-only, make it product-aware: /tools/image/tutorials).
3. Intent pages reusing the image editor (like add-text-to-pdf): crop-image, add-text-to-photo, blur-image, rotate-image, adjust-brightness; heic-to-jpg / png-to-jpg / webp-to-png reusing Convert; compress-image-to-100kb reusing Compress.
4. Install / offline: Picmend web manifest + service worker + install button (Linemend has /tools/pdf/manifest.webmanifest and LinemendInstall).
5. Short URLs: /image/edit -> image editor, /heic-to-jpg, /compress-image.
6. Pin a Picmend article on the home page (PINNED in src/pages/index.astro) once one exists.
7. SoftwareApplication JSON-LD naming "Picmend" on the image hub (check what the PDF hub emits and mirror it).
