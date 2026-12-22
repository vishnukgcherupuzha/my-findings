# Inked UI: status

- **Branch:** `topic/inked-ui`, local only. Nothing committed, pushed or deployed. Waiting for the user's review.
- **Done:** Phase 0 style, Phase 1 (8 agents), fresh review and fixes, restyle of every tool screen after a file is opened (7 agents), Contact, About, legal and findings pages.
- **Checks on the final build:** type check, lint, unit tests, Playwright (desktop + mobile Chromium, functional), `scripts/dev/check-responsive.mjs`, metadata comparison with the old build.
- **Firefox and WebKit:** 327 pass, 1 fails: the image editor doesn't restore after a reload in WebKit. Already logged in the Picmend expansion task, not caused by this work.
- **Screenshot baselines:** refreshed.
- **About page text:** corrected to match the work timeline.
- **Still to check by hand:** real iPhone Safari and Android Chrome.
- **Next:** stage 7. The user wants to deploy; waiting for the yes to commit, push and merge.
- **Known limits:** the PDF editor still saves through the print dialog, so Share only covers its HTML file. On desktop, cancelling that dialog still clears the browser copy (behaviour from before this work).
- **Left alone:** admin pages.
