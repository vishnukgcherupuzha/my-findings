# Brief: Picmend SEO follow-up fixes

Source: SEO audit of the live Picmend pages (pasted by the user, 21 Dec 2026), "Still to fix" list.

## Scope
1. Fix broken link `/ai-privacy` in the "How AI background removal works" article.
2. Titles ≤ 60 characters and descriptions ≤ 160 on Picmend tool pages.
3. Article titles ≤ 60.
4. Strengthen `/tools/image/ai-privacy`: better title, breadcrumbs, Article and FAQ markup, visible FAQ.
5. Images for the 8 image articles that have none.
6. Link the photo metadata remover from the Picmend hub and from Related tools on the image editor and convert pages.
7. Main menu links to the tools.

## Decisions (user, 21 Dec 2026)
- Article titles: drop the " · vshnoooooo" suffix when the full title would pass 60 characters. Headlines stay.
- Article images: reuse existing screenshots where they fit, capture about 5 new real ones.
- Main menu: add both "Image tools" and "PDF tools".

## Acceptance criteria
- No internal 404s from image pages or image articles.
- Every `/tools/image/**` page and every article: `<title>` ≤ 60, meta description ≤ 160.
- AI privacy page has one H1, a visible FAQ, and BreadcrumbList + Article + FAQPage JSON-LD matching it.
- Each of the 8 articles has at least one image with alt, width and height.
- Metadata remover reachable from the hub, image editor and convert pages.
- `npm run lint` and `npm run build` pass. Privacy, Terms and Contact pages unchanged.

## Out of scope
Moving the metadata remover's URL, new articles, deploy (needs permission).

## Addendum (user, 21 Dec 2026): Install button for Picmend
Linemend's floating pill has Install, Share and Feedback. Picmend tool pages already show Share and Feedback (ToolEngage is shared); only Install is missing. Bring it to Picmend with the same behaviour.
Acceptance: on /tools/image/* tool pages the pill offers Install where the browser supports it (and the iOS hint on iPhone Safari), the installed app opens Picmend and its pages load offline, Linemend's install is unchanged.
