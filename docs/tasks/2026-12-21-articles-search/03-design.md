# Design
File: src/pages/articles/index.astro only (markup, script, styles).
- Markup: in `.filters`, first row: `<label for="lib-q" class="sr">Search articles</label>` +
  `<input id="lib-q" type="search" data-q placeholder="Search guides, e.g. compress PDF" autocomplete="off" enterkeyhint="search">`,
  with a search icon, styled like the chips (pill, hairline border, focus ring), full width on mobile.
- Each card `<li>` gets `data-text` = lowercased, accent-folded (NFKD, strip marks) title + description + tags.
- Matching: split the query into words; a card matches if EVERY word is a prefix-or-substring of its data-text
  (so "pdf comp" finds "Compress a PDF"). Ignore case and accents. Debounce 80 ms.
- State: add `q` to the existing `state`; `?q=` synced in the URL with history.replaceState (like tag/product);
  resetting the list limit to PAGE on change. "Show everything" (data-reset) also clears the search.
- Ranking: keep the current group/order; when a query is active, groups still show (each with its matches).
- Count text: "N results" / "N results for “query”"; empty state: "Nothing matches “query”." + reset button.
- Keyboard: "/" focuses the search (not while typing in another field); Escape clears it.
- No new dependencies. No layout shift: input height reserved.
Checks: lint, build; a Playwright spec tests/articles-search.spec.js: typing filters cards, ?q= deep link works,
combined with a tag chip, empty state + reset, all <a> links still present in the HTML response.
