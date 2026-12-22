# Review: articles search (stage 6)
Scope: uncommitted diff on topic/articles-search (src/pages/articles/index.astro, tests/articles-search.spec.js, 4 visual baselines),
checked against 01-brief.md and 03-design.md. Preview http://localhost:4331/articles also checked.

## Verdict: PASS, no BLOCKING findings

## Checked, OK
- Filtering: search is ANDed with product and tag inside one `cards.filter`; `state.limit` resets to PAGE on each change; the
  existing render / Show more / IntersectionObserver path is unchanged. Groups hide when empty. Chip click during the debounce
  window settles correctly when the timer fires.
- XSS / encoding: the query only reaches the DOM through `textContent` (count, empty message) and `input.value`; the URL is
  written with `URLSearchParams.set`. `data-text` is escaped by Astro at build time. `?q=<img onerror>` renders nothing.
- Folding: identical NFKD + strip-marks + lowercase on server (data-text) and client (query), so accents/case match.
- SEO / no-JS: all 37 card links are in the server HTML (checked with curl); no virtualised box; a request with `?q=` returns the
  same full HTML.
- A11y: real `<label for>` (ui-sr-only), `type=search` (role searchbox), `aria-live="polite"` count, focus ring, 16px font on
  mobile (no iOS zoom). "/" ignores modifier keys and input/textarea/select/contenteditable; no other "/" shortcut exists in src.
  Escape clears only when there is text (otherwise falls through).
- Layout: input has a fixed 42px height in the server HTML, so no shift from the box itself.
- Performance: 80 ms debounce; per apply it does one pass over the cards with `includes` checks and hidden toggles. Fine for
  thousands of cards.

## NIT (non-blocking, optional)
1. Screen reader chatter: the live count updates every 80 ms while typing ("3 results for “pd”", "… “pdf”"). Consider updating
   the count text on a longer delay (~400-500 ms) than the filter itself.
2. Focus loss: clicking "Show everything" in the empty state hides that paragraph, so focus drops to `<body>`. Move focus to
   the search input after reset.
3. HTML weight: `data-text` repeats the title + summary + tags (~8.7 KB on 194 KB today, ~4.5%). OK now; at thousands of
   articles consider dropping the summary from data-text or reading the text from the card's own `h3`/`p` at load.
4. Product chip counts stay at the totals while a query is active (matches the design, may confuse; optional).
5. Test weakness: the accent test (`fill("pdf\u0301")` then `not.toContainText(/^0 results/)`) can pass before the debounce runs
   and never checks an accented article. Wait for `for “pdf”` in the count instead.
6. Enter in the search box does nothing; on mobile, blurring on Enter would dismiss the keyboard so results are visible.
7. Already there before this change, more likely now: if the "more" sentinel is already inside the 800px margin before and
   after a filter change, the observer does not fire again. The visible "Show more" button still works.

Gate: stage 7 needs the user's explicit "yes, commit and push" (and separately for deploy).
