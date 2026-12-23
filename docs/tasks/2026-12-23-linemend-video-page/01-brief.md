# Brief: add the "Why Linemend" video to the site
Status: user sent the YouTube link on 2026-12-23. The article question was not answered, so article links are left out for now.

## Goal
People comparing PDF tools can watch the 2:46 "Why Linemend" video on vshnoooooo.uk, the same way as the three videos already there.

## In scope
- One new entry in `src/tutorials.js`: own page `/tools/pdf/tutorials/why-linemend`, 7 chapters, honest limits and the price date under "Good to know".
- It then appears by itself on the tutorials list and as the newest home page card. The home page shows four videos and there are three now, so all four fit.
- Keep the full tutorial beside the PDF editor. `ToolAside.astro` takes the newest PDF video, so without a change this one would replace it.
- Tests for the new page and for the PDF editor keeping its tutorial.

## Answers
1. Video: https://youtu.be/BiKdV3exV-o, public, embedding allowed, 2:46, uploaded 2026-12-23T03:50:11-08:00, title "Stop Uploading Your PDFs (Do This Instead)".
2. Comparison article links: not answered. Out of scope for this change; can follow once `topic/visibility-fixes` is published.

## Constraints
- New branch from `main`, in its own folder. `topic/visibility-fixes` has other unfinished changes, including both comparison articles, so article links would need to wait for that work or be merged with it.
- Player loads from YouTube only after a click, as now.
- No commit, push or publish without the user's explicit yes. Pushing `main` publishes the site.

## Out of scope
- Uploading to YouTube. Changes to other videos.
