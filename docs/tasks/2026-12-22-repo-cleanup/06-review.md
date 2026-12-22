# Review: repo cleanup
Scope: staged diff against `main` (147 files). Read-only review; no build or browser run (see the test report for those).

## BLOCKING
None.

## NIT (non-blocking)
1. `scripts/picmend-shots-tools.mjs:77` still saves `public/picmend/shots/passport.webp`, so the next run of that script recreates the deleted file. Drop that shot from the script. No page or build step is affected.
2. `docs/tasks/README.md` says mockups are not committed, but `.gitignore` covers only png, jpg, jpeg and webp. An `.html` or `.svg` mockup could still be committed. This matches the plan; add those patterns or accept it.
3. `.gitignore` has two blank lines before the new block; one is enough.

## Checked
- **Scope:** 141 deletions: 137 in `docs/tasks` (130 png, 5 jpg, 1 html, 1 svg) and the 4 files in plan A2. The rest is `.gitignore`, `docs/tasks/README.md` and the new notes. No `.md` note deleted; no non-`.md` file left tracked in `docs/tasks`. `picmend-logo.svg` there had the same git blob as the kept brand copy.
- **Unused files:** searched all tracked text (src, MDX, worker, scripts, tests, migrations, manifests, config). No page, import or layout uses the four files; the only live mention is NIT 1. The `import.meta.glob` calls cover tool icons, `redact.js` and licences, not these folders. No shot path is built dynamically, and every literal `/picmend`, `/linemend` and `/veilmend` `shots/` path resolves to a tracked file.
- **docs/tasks readers:** code mentions `docs/tasks` only in comments, pointing to `.md` notes or a task folder. Nothing reads a file there.
- **.gitignore:** patterns match at any depth, `.md` files stay visible, and `git ls-files -ci --exclude-standard` is empty.
- **Privacy:** no names, emails, credentials or absolute home paths in the new notes. The plan does list local folder and branch names, which is harmless.
- **Old image URLs:** the two `.webp` files were public, so direct links to them will return 404 after deploy. No page on the site links to them.
