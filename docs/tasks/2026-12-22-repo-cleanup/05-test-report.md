# Test report: repo cleanup
Node 24.24.0. **Result: pass.** One browser test fails, and it fails the same way on plain `main`.

- Lint, typecheck (0 errors), 1034 unit tests and the build (137 pages) pass. 1640 asset paths checked, none missing.
- Browser suite: 1246 passed, 2 failed, 8 skipped (skips are built into the tests).

| Failure | Rerun alone | Cause |
|---|---|---|
| mobile, `visual.spec.js`, `/articles light` | passed | One-off; 11 small logos differed from the baseline, probably lazy-loading timing |
| webkit, `image-editor.spec.js:18`, photo not restored after reload | failed | Not the cleanup: also failed 3 of 3 runs on a build of `main` (10fe4d5) |

Open: find out whether the WebKit failure is a real Safari problem in the image editor or only the test browser. No baselines were changed.
