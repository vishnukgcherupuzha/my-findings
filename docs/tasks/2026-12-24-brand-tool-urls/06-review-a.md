# Review A: draft move, data loss and security

**Verdict: no BLOCKING findings.** Uncommitted changes on `topic/brand-draft-move` against `fe2a013`, 24 December 2026.
By reading the code only: nothing was run, and none of the sequences below were reproduced.

## Non-blocking

**NIT 1. A move that runs past 15 s can detach the original of a PDF opened meanwhile.** `state/store.js:38`, `state/source.js:25`
1. The answer (up to 3 s), the bytes (up to 10 s) and a slow write together pass redux-persist's 15 s, so the editor opens empty.
2. The person opens PDF P; `holdSource` keeps P's original.
3. The late `getItem` finishes and its second `readDraft` replaces `held` with the old draft's original.
4. `sourceOf(P)` is now null: P downloads through print, and its draft is stored without its original.

Nothing is deleted at the old address. Fix: in `readDraft`, don't replace `held` once the editor has opened.

**NIT 2. Two tabs at the new address still share one draft slot.** `state/source.js:30`
1. Tab B has PDF P open, with no edits, so nothing is stored.
2. Tab A moves draft D, opens it, and the old copy is deleted.
3. B's first edit writes P over D. If A closes without another edit, D is gone.

The last tab to write already won before this change, but the design's "Two tabs are safe" only holds for the move itself. Correct that line, or accept it knowingly.

**NIT 3. Edits made as an old Picmend tab closes can be orphaned.** `src/lib/draftBridge.js:86-92`
If the old tab writes its `localStorage` copy after `late()` is read but before the delete commits, and Safari drops that tab's database write, the edits stay in `localStorage` without their photo. The moved version is safe; only those last edits are lost. The window is very short.

**NIT 4. Switching a brand off again strands moved drafts.** They stay on the subdomain and nothing moves them back. Note it beside the switch as a rollback cost.

## Checked and fine
- **Delete order:** the old copy goes only after a strict write here and after the draft opens, and only if its stamp still matches inside the delete transaction. A failed, late or refused save leaves it.
- **No overwriting:** the check and the write share one transaction (Linemend), or `add` refuses (Picmend).
- **Stamps:** every PDF edit and typed change sets `savedAt`; every Picmend save sets `at`. An empty stamp never matches.
- **Messages:** exact origin, window and app are checked on the bridge; exact origin and app in the editor. Both sides post to an exact `targetOrigin`.
- **Framing:** `/draft-bridge` isn't in `run_worker_first`, so its `_headers` policy applies. It lists only brands that are on, else `'none'`.
- **Switch at 0:** no `data-draft-from`, so no frame, listener or offer; the bridge's allowlist is empty.
