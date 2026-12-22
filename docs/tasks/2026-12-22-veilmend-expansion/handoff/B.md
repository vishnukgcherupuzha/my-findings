# Handoff B: encrypt-file
Built by the lead in the main session: auto mode blocked the launch of a separate agent for it.

**Works:** locks and opens any file in the age v1 format with a password. Every locked copy is read back and authenticated before the download is offered. Opening releases nothing until the last chunk passes.

**Checked in the age library source (0.4.0)**
- New random 16-byte file key, 16-byte scrypt salt and 16-byte payload nonce per file, so the payload key is never reused.
- The header is covered by an HMAC. Each 64 KiB chunk is sealed with a counter and a "last chunk" flag, so moved, missing or added chunks fail.
- scrypt 2^18 when locking. Opening refuses more than 2^20 (about 1 GB of memory), in a worker that Stop ends.
- No independent audit of the library found.

**Password forms:** locked with the NFC form. Opening tries the text as typed, then NFC, then NFD, so accented letters work across devices.

**Large files:** see the table in STATUS.md. Limit is 2047 MB on computers and 200 MB on phones (untested, so set low).

**NOT DONE: interoperability with the official `age` program.** Files are cross-checked only against our own Node script, written separately from the library on Node's built-in crypto. Needs the user's yes to download the official program. Treat as a release blocker for this tool.
