# Repo cleanup: remove unwanted files and images

## Context
The repo has built up images and leftovers from finished tasks. Tracked files total about 150 MB, and about 26 GB of old work folders sit on this Mac. The aim is to remove what nothing uses, without changing the website.

Decisions already made:
- Playwright baselines in `tests/__screenshots__` (117 MB) **stay in git**. All 244 page baselines match a current page, so none are orphans.
- `docs/tasks`: delete all images and mockups, keep all `.md` notes.
- Remove all 21 old worktrees, after backing up uncommitted files.
- Git history is **not** rewritten, so clone size won't shrink. The current version drops by about 29 MB.

## What gets removed

### A. Tracked in git (branch `topic/repo-cleanup`)
1. **`docs/tasks/**`: 137 non-`.md` files, about 29 MB.** Screenshots (`shots/` folders and loose PNG/JPG), `2026-12-21-image-editor/mockup.html`, and `2026-12-21-image-tools/picmend-logo.svg` (exact copy of `src/assets/brand/picmend-logo.svg`).
2. **Files nothing in the code uses:**
   - `public/picmend/shots/ed-blur.webp`
   - `public/picmend/shots/passport.webp`
   - `src/assets/brand/everyday-logo.svg`
   - `src/layouts/Page.astro`
3. **Stop it coming back:** add `docs/tasks/**/*.{png,jpg,jpeg,webp}` patterns to `.gitignore` (one line per extension), plus one line in `docs/tasks/README.md` saying screenshots stay local.

A few notes will still name deleted screenshots. They remain in git history, and the README line will say so.

### B. Only on this Mac (not in git)
1. **21 worktrees:** `../veil-a` to `../veil-j`, `../veilx-a` to `../veilx-f`, and 5 in `.claude/worktrees/`.
2. **Old test output:** `test-output/`, `test-results/`, `playwright-report/` (about 15 MB, recreated by test runs).

### Kept on purpose
- `tests/__screenshots__`, `public/ocr` (used by the OCR tools), `public/articles` images, tool icons (loaded by `src/lib/toolIcon.js` through a glob), icon and screenshot scripts.
- `src/lib/privacy/ocr-fake.js` (unit tests use it) and `build-confusables.mjs` (generates `confusables.js`).
- `pdf2word/` (old Python prototype, 4 KB): not used by the site, but `src/lib/pdf/toDocx.js` cites it.
- `public/findings/006/README.md`: placeholder for stills still to be added.
- `.ai-assets/`, `node_modules/`, `dist/`, `.wrangler/` (local database).
- All branches, the 4 stashes and `.git/lost-found`. `topic/picmend-d` has one commit not in `main`.

## Steps
1. Create `docs/tasks/2026-12-22-repo-cleanup/` with `STATUS.md`, `01-brief.md` (the decisions above) and `02-plan.md` (this plan). `03-design.md` is a short note: no architecture, data, API or UI change.
2. Create the branch, `git rm` the files in A, and edit `.gitignore` and `docs/tasks/README.md`. Before deleting, repeat the reference search for the four files in A2.
3. Back up the worktrees' uncommitted files (modified and untracked, without the `.ai-assets` and `node_modules` links) to `~/Documents/Developer/my-findings-worktree-backup/<worktree>/`, and check that file counts and checksums match.
4. Recheck that each of the 16 veil folders is clean with no commits missing from `main`. Stop on any that isn't.
5. In the 5 `.claude/worktrees`, unlink the `.ai-assets` and `node_modules` symlinks first so the real folders can't be touched. Then run `git worktree remove` on all 21, using `--force` only on the backed-up ones.
6. Delete the old test output in B2.
7. Verify, then write `05-test-report.md` and `06-review.md` (via the `tester` and `reviewer` agents).
8. Show the diff summary and commit message, then **wait for permission** to commit and push. Pushing `main` publishes the live site automatically, so `npm run deploy` is not run.

## Verification
- `git diff --stat main` shows only the files listed in A plus the new task notes, and `git ls-files docs/tasks | grep -v '\.md$'` prints nothing.
- Run together: `npm run lint`, `npm test`, `npm run typecheck`. Then `npm run build`.
- Every local image, script and stylesheet path referenced in the built `dist/` HTML exists. None points to a removed file.
- Full Playwright suite against that one build, with browser projects run at the same time, limiting workers so the Mac isn't overloaded. Visual baselines must pass **without** updating.
- `git worktree list` shows only the main folder, `git branch` still lists every branch, and `.ai-assets/` and `node_modules/` are intact.
