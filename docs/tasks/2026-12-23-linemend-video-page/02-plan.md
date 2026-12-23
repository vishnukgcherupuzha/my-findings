# Plan
Status: approved by the user on 2026-12-23.
1. New worktree and branch `topic/linemend-video` from `origin/main`. The current folder and `topic/visibility-fixes` stay untouched.
2. `src/tutorials.js`: add the video as the first entry.
3. `src/components/ToolAside.astro`: pick the video whose button opens the PDF editor, not simply the newest PDF video.
4. `tests/linemend-tutorials.spec.js`: the editor test expects the full tutorial. The other tests loop over the list, so they cover the new page.
5. Refresh the picture tests that change (home page), after looking at them.
6. Checks: `npm run lint`, `npm run build`, video tests, then a look at the page on desktop and phone sizes. Then review.
7. Ask before committing. Pushing `main` publishes the site by itself, so no `npm run deploy`.
Task documents are included in the commit.
