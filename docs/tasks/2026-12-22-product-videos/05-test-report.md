# Test report: product videos
Node 24.24.0. **Result: pass**, with one failure that `main` already had.

- Combined with the cleanup: lint, typecheck (0 errors), 1034 unit tests and the build (139 pages) pass.
- Full browser suite, videos only, before the merge and the policy change: 1243 passed, 15 failed, 8 skipped. 12 were expected screenshot changes (home, `/tools/image`, `/tools/privacy`). The others:
  - PDF editor typing test (desktop): passed 5 of 5 alone.
  - `/articles light` (mobile): unstable screenshot, passed 2 of 3 alone; also seen in the cleanup run.
  - Photo not restored after reload (webkit): also fails on plain `main`.
- Combined build: targeted tests only (videos, legal pages, Veilmend policy, tool layout, redirects, screenshots of the changed pages). All pass after refreshing the changed screenshots. The full suite was started on it and stopped at the user's request.
- Both real videos played on their local pages.
- Screenshots refreshed after looking at them: home, `/tools/image`, `/tools/privacy`, `/privacy`.
