# Brief: Linemend tutorials page (DRAFT, awaiting confirmation)

## Goal
A "How to / Tutorials" page for Linemend that embeds YouTube videos so confused users can watch a walkthrough.

## First video
- Title: How to Edit PDF Text for Free: Linemend PDF Editor Full Tutorial (No Upload)
- URL: https://youtu.be/yrERNJ8ZUlg (public from 14:00 on 2026-12-21, deploy after that)
- Content: description, 12 chapters (0:00 Intro ... 4:16 Save your work), keyboard shortcuts, "good to know" tips, CTA to /pdf/edit.

## Proposed defaults (confirm or change)
1. URL: /tools/pdf/tutorials (+ short redirect /pdf/tutorials).
2. Privacy-friendly embed: youtube-nocookie.com, click-to-load poster (no YouTube requests until click).
3. Chapters are clickable and jump the video to that timestamp.
4. Shortcuts + tips rendered as text on the page (SEO + accessibility).
5. Videos defined in a data list in src/ (easy to add future tutorials).
6. Links to the page: Linemend hub (/tools/pdf) and the PDF editor page.
7. SEO: VideoObject JSON-LD with chapters (Clip), listed in sitemap.

## Out of scope
Hosting videos ourselves, comments, transcripts (unless supplied).

## Change request (09:56)
- Tutorials grid at /tools/pdf/tutorials, one page per video at /tools/pdf/tutorials/<slug>.
- "Tutorials" link in the Linemend navbar.
- Home page "03 · Watch / Video tutorials" row (like tools and articles).
