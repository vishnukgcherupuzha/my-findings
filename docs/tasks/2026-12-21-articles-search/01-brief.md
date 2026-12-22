# Articles search (brief, confirmed by the user 2026-12-21)
Goal: a search box on /articles, ready for the list to grow large.
- Search title, description (summary) and tags; instant, in the browser, no extra download.
- All article links stay in the page HTML (SEO, Ctrl+F, screen readers, works without JS). Keep the existing
  windowing: 24 shown at a time, more on scroll / "Show more", content-visibility for off-screen cards.
- Search combines with the existing Product and Topic filters (AND). Result count announced (aria-live).
- Out of scope: full-text search (Pagefind), a fixed-height virtualised box (user chose all-links + Show more).
Process: short version agreed (brief + design here, one coder, then test + review agents).
