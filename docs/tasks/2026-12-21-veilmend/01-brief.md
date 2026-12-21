# Brief: Veilmend, privacy tools brand

Source: the user's spec of 2026-12-21 (pasted in chat), with "do it on a separate branch". Branch `topic/veilmend`, worktree `../my-findings-veilmend`.

- Rebrand /tools/privacy as **Veilmend**, sister of Linemend (PDF) and Picmend (image). Keep all existing URLs.
- Move Photo metadata remover and Text scrubber for AI under Veilmend, behaviour unchanged.
- New tools: PDF scrubber for AI, Screenshot scrubber, Secret checker (Veilmend); Redact PDF (Linemend, cross-listed on Veilmend).
- One shared detection engine built on the existing text scrubber logic.
- Site-wide brand presence wherever Linemend and Picmend appear (checklist in 03-design.md).
- SEO for every page plus one guide per new tool. Phrase first, brand last. No invented claims.
- Rules: everything in the browser, self-hosted lazy models, review step in every tool, never "100% safe", fake data only in tests, no change to Linemend/Picmend behaviour except adding Redact PDF.
- Small commits on the branch. **No merge, no push, no deploy** until the user reviews.

Done when: brand on every checklist item, 4 tools work on mobile and desktop, tests pass, privacy review finds no data leaving the browser, short summary to the user.
