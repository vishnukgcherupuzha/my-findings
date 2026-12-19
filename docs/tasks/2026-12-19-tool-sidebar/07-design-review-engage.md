# Design review: Image to PDF page, share + feedback placement (17:56)

## Diagnosis
1. Share and feedback cards sit 40px under the tool, in the same width, radius, border and surface as the tool's own bar. Nothing marks where the tool ends, so they read as tool controls.
2. They are the loudest thing after the tool: 2 lime buttons (Share, Copy link) + lime Send compete with the tool's own lime "Download PDF". The page has 4 lime primaries at once.
3. The same actions appear 3 times: inline cards, floating Share/Feedback pill (which also covers the feedback textarea), and the dialog the pill opens.
4. They ask "Did it work for you?" before the user has done anything.
5. Order is backwards for reading: ask-for-favour (share) comes before the explanation (About/FAQ).

## Options
A. Ask at the right moment (recommended). After a successful download, one quiet line inside the tool's result area:
   "PDF downloaded. Did it work?  [Yes] [Not really]  ·  Share with a friend"
   "Not really" expands the feedback textarea in place. Inline cards removed. Floating pill stays as the always-there entry.
B. Move below the content. Order becomes Tool -> About/FAQ -> Share + feedback, in a full-width band with a different background (paper-2) and a top rule, so it reads as page footer, not tool. Only 1 lime button.
C. Floating pill only. Remove inline cards completely, keep the pill + dialog.

Recommendation: A + B. Contextual prompt for the moment of success, plus the quiet band after FAQ for people who scroll. Remove the duplicate lime styling there (chips outline, one lime "Send").

```
 sidebar | Image to PDF                          intro
         | [ page size | margin |  Download PDF ]
         | [img] [+ add]
         | ✓ PDF downloaded. Did it work? (Yes) (Not really)   Share ↗     <- A, after download only
         |
         | About Image to PDF / FAQ   (aligned to tool column)
 ───────────────────────────────────────────────────────── band, paper-2 bg
   Share this tool  (Copy link) WhatsApp X LinkedIn …    |  Feedback  [textarea] (Send)   <- B
```
Also fixes: About/FAQ aligned to the tool column, floating pill auto-collapses to its icon when the band is in view (no overlap).

## Decision (user 17:58): option B. Implemented
- Order: tool -> About/FAQ (aligned to the tool column) -> full-width share/feedback band on paper-2 with top rule.
- Band content flat (no cards), aligned to tool column. Only "Send feedback" is lime. Headings shortened: "Share this tool", "Feedback".
- Floating pill fades out while the band is on screen. Pill still opens the same section in a dialog (editor uses this).
- Tests: tests/tool-engage.spec.js; 16 tool-page snapshots updated after review (desktop + mobile, light + dark).

## Next request: "same family" feel across all tools, modelled on the PDF editor. Needs its own grill/plan.
