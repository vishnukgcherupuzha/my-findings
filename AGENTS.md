# Task Delivery Workflow

Small, low-risk tasks take the fast route. Everything else goes through the 7 stages below, in order, without skipping one.

## Fast route (small, low-risk tasks)
For copy, styling, small fixes and pattern or config changes. When unsure which route fits, ask the user.
1. One short plan. The user approves it.
2. Code on a `topic/<slug>` branch.
3. Check once: unit tests, `npm run lint`, `npm run typecheck`, `npm run build`, and only the browser tests and screenshots of the pages that changed.
4. Read the diff once. Fix what matters, then rerun only the check that failed. At most one fix round, then ask the user.
5. Show a summary and wait for "yes, commit and push".

No separate agents, and one task file at most. **Not for** file export, uploads, passwords and encryption, the database, or security: those take the full route.

## Full route
Each stage is owned by a dedicated agent defined in `.claude/agents/`.
Artifacts for a task live in `docs/tasks/<YYYY-MM-DD>-<slug>/`.

| # | Stage | Agent | Output | Gate |
|---|-------|-------|--------|------|
| 1 | Grill / clarify | `griller` | `01-brief.md` | User answers all open questions and confirms the brief |
| 2 | Plan | `planner` | `02-plan.md` | User approves the plan |
| 3 | Design | `designer` | `03-design.md` (architecture, data, API, UI) | User approves the design |
| 4 | Code | `coder` | Code changes on a `topic/<slug>` branch | `npm run lint` and `npm run build` pass |
| 5 | Test | `tester` | `05-test-report.md` | All checks pass, else back to stage 4 |
| 6 | Review | `reviewer` | `06-review.md` | No blocking findings, else back to stage 4 |
| 7 | Deliver | `delivery` | Commit + push (+ PR) | **Explicit user permission ("yes, commit and push")** |

## Rules (full route; rule 4 applies to both)
1. **Grill first.** Ask focused questions (scope, users, acceptance criteria, edge cases, constraints, out of scope) in small batches until nothing is ambiguous. Offer your own ideas and options. Do not plan before the brief is confirmed.
2. **No code before an approved plan and design.**
3. **Loops:** test or review failures return to the coder with specific findings. Max 3 loops, then escalate to the user.
4. **Never commit, push, deploy, or run remote DB migrations without explicit user permission in the current conversation.** The delivery agent shows a summary (diff stat, commit message, branch) and waits.
5. Keep each artifact short and keep `STATUS.md` in the task folder current.

## Context efficiency / compaction
- Each agent reads only the artifacts it needs (coder reads `02-plan.md` + `03-design.md`, not the whole chat).
- Artifacts in `docs/tasks/` are the source of truth, so the chat can be compacted safely at any time.
- When the conversation gets long (roughly >60% of context) or after each completed stage: write decisions, current stage, next step and open issues to `STATUS.md`, then compact (`/compact` in Claude Code, automatic in Jcode).
- Prefer targeted searches over reading whole files. Do not paste large outputs into chat.

## Project facts
- Astro 7 + React + MDX, Cloudflare Workers (`worker/`) + D1 (`migrations/`).
- Checks: `npm run lint`, `npm run build`. Local API: `npm run dev:all`.
- `npm run deploy` and `npm run db:migrate` are delivery-only and need permission.
