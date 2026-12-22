# Brief: 7 new Veilmend security tools and 1 guide
Confirmed by the user on 2026-12-22, together with the plan (`02-plan.md`).

**Promise:** free, no sign up, nothing leaves the device. Enforced by a security policy and proved by tests.

**Pages:** password-generator, encrypt-file, protect-id-photo (flagship), scam-link-checker, file-hash-checker, 2fa-code-generator, jwt-decoder, plus the guide `/articles/send-copy-of-id-safely`.

**Rules that apply to everything**
- No password, file, secret, token, link or file name may leave the device or reach analytics, logs, URLs or browser storage. Prove it with tests.
- Reuse existing code. No existing URL changes.
- Self-hosted, pinned, lazy-loaded libraries. Permissive licences, except the Public Suffix List (MPL-2.0) and libheif inside heic2any (LGPL), both unmodified and credited.
- British English, plain words. Never "unhackable", "military-grade" or "100% secure".
- Synthetic specimens only. Never a real ID, never one in the repo.
- Encryption is not released with any open security finding.
- No push, merge to main or deploy without a separate yes.
