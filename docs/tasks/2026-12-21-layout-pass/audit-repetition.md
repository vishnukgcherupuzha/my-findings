# Repetition audit (read-only, 2026-12-21) — what to cut, by owner
B (tool pages):
- Privacy promise is said 3x above the fold. Keep ONLY the header DeviceBadge (src/components/DeviceBadge.astro).
  Remove "Stays on your device. Nothing is uploaded." from drop areas (MergePdf.jsx:105, SplitPdf.jsx:43, OrganisePdf.jsx:61,
  StampPdf.jsx:71-72, PasswordPdf.jsx:41-42, CompressPdf.jsx:124, PdfToImages.jsx:72, RedactPdf.jsx:78, ImageToPdf.jsx:115,
  PdfToWord.jsx:104, PdfToHtml.jsx:86, FillPdf.jsx:45, WordToPdf.jsx:37, privacy/PdfScrubber.jsx:108; image: CompressImage.jsx:44,
  BgRemover.jsx:128) — text only, replace with a useful tool fact or nothing. Drop the privacy clause from `promise:` subtitles
  in src/tools.js (lines ~95,151,178,205,232,369,398,495,761,780) and from card blurbs (~439,461,479,600). Meta descriptions stay.
- ToolAbout shows t.description as visible "About" text = meta description repeated; replace with nothing or new info (keep meta).
- "Related tools" duplicates ToolNav (same category): show only tools from OTHER categories, max 4.
- ToolEngage after-download popup shows on every tool visit: max once per session (sessionStorage).
- ToolAside vs ToolAbout: already only one visible via CSS; keep that, make sure HTML isn't confusing to screen readers (aria-hidden on hidden copy or render once).
A (hubs):
- /tools: brand cards then per-category sections (4 links to each hub). Turn cards into a compact jump bar; per section keep the linked heading OR "All X tools", not both. "New" shown on 30 of 34 cards: only show New where tools.js has a recent date field if one exists; otherwise drop "New" and keep "Beta". (Do not edit tools.js; it's B's. Filter in tools.astro.)
- /tools/privacy: cards + VeilmendHub "What Veilmend does" list the same 5 tools (PDF scrubber twice). Keep one list (the moment-grouped one is better, as cards). Remove the near-duplicate review/free/covering paragraphs that the FAQ already answers.
- /tools/image, /tools/pdf: pitch bullets repeat lede + FAQ ("Nothing uploaded", "Works offline", "Edit existing text"). Remove the repeating bullets; fold "Which tool do I need?" into short "use when…" hints or cut it.
C (articles):
- Card preview block repeats the title (articles/index.astro:44): show a brand icon/illustration instead of the title text.
- Topic filter "Tools" (37/38) equals All; hide tag filters that cover ~all items or duplicate a product filter (PDF≈Linemend).
- Article page: drop rail "Topics" (all tags) — keep the article's own tags; keep "Read next" and drop MoreTopics findings duplicates OR exclude; TOC hidden/moved to top below 1080px.
D (home): bands each end "Nothing uploaded." then the tools row repeats the editors: leave editors out of the row. One findings counter. Second "05" label → fix numbering.
E (nav/footer): Footer repeats header links — keep Contact/Privacy/Terms/RSS + the three product hubs. On tool pages the brand header repeats the sidebar list: header shows brand, "All tools" and theme toggle only (Nav.astro).
