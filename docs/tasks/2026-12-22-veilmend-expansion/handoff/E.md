# Handoff E: file-hash-checker, 2fa-code-generator, jwt-decoder

All three tools are built, with icons, unit tests and browser specs.

## Hash speed (1 GiB random file, worker, one run each, shared machine with load 6 to 11)
Headless Playwright browsers. All results matched `shasum` and `md5`. The file was deleted afterwards.

| MB/s (seconds) | SHA-256 | SHA-512 | SHA-1 | MD5 | All four together |
|---|---|---|---|---|---|
| Chromium | 466 (2.2) | 197 (5.2) | 781 (1.3) | 590 (1.7) | 101 (10.1) |
| Firefox | 321 (3.2) | 131 (7.8) | 471 (2.2) | 100 (10.3) | 45 (22.5) |
| WebKit | 438 (2.3) | 170 (6.0) | 663 (1.5) | 574 (1.8) | 91 (11.3) |

`@noble/hashes` is fast enough, so hash-wasm isn't needed. SHA-256 runs straight away; the others run when asked for, or when a hash of that length is pasted. No phone was tested.

## Shared changes wanted
1. `src/components/tools/privacy/SecretChecker.jsx`: link back to `/tools/privacy/jwt-decoder`, for example next to a JWT finding ("Read what's inside with the JWT decoder").
2. `privacy/shared/FilePick.jsx`: pass a `label` prop to `UploadArt`, or allow artwork with no tag. The artwork says "PDF", which is wrong for a tool that takes any file. Until then `file-hash-checker.css` hides the tag with `.fhx-pick .ua :is(rect[rx="10"], text)`; remove that line after the change.

## Facts for the page copy
**File hash checker.** Any file type, no size limit set by us; read a piece at a time; tested with 1 GiB on a desktop. One file at a time. Accepts spaces, colons, capitals, `sha256:` labels, `hash  filename` lines, checksum lists (picks the line naming the file), PowerShell and certutil output. Says so when given SHA-224, SHA-384, SHA-3 or BLAKE, which it doesn't work out. Doesn't read base64 hashes such as `sha256-...=`. SHA-1 and MD5 are labelled "Not for security". A match proves only that the file fits that hash.

**2FA code generator.** TOTP only: SHA-1, SHA-256 or SHA-512, 6 or 8 digits, 5 to 3600 seconds. Takes a setup key, an `otpauth://totp` link, or a picture with one QR code (opened, dropped or pasted; no camera). Refuses HOTP, Google Authenticator export codes, Steam and 7 digits, with a reason. Shows the next code and the device's clock. Checked against all RFC 6238 test codes. The key is hidden by default, in memory only, and cleared on leaving the page.

**JWT decoder.** Signed or unsigned three-part tokens up to 200,000 characters. Shows header, payload and the exp, nbf and iat dates in local time and UTC. Never says "valid": the best result is "In date". Flags `alg: none` and an empty signature. Doesn't check signatures or open encrypted (JWE) tokens. Long numbers aren't rounded; characters that hide or reorder text are shown as codes.

## Not covered
- Real phones, real Safari and screen readers weren't tested.
- A password manager may still offer to save the 2FA setup key, because the field is a password field. Opt-out attributes are set for 1Password, LastPass and Bitwarden.

## Test results
- Lint: 0 errors, no warnings in these files. Typecheck: 0 errors. Build: passes.
- Unit: 676 of 677 pass. The one failure is `tool-icons.test.js`, for the four slugs owned by A to D.
- Browser: 9 of 9 in each of desktop, mobile, Firefox and WebKit. `veilmend-policy` on desktop: 9 of 9.
