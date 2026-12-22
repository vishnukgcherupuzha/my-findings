#!/usr/bin/env node
// Opens a password-locked .age file without the Veilmend website. Needs only Node.js 20 or newer, no packages.
//
//   node veilmend-decrypt.mjs report.pdf.age [output-file]
//
// The file format is age v1 (https://age-encryption.org/v1), so the age command-line app opens these files too.
// The output appears only after every part of the file has passed its check. An existing file is never overwritten.
//
// MIT License. Copyright (c) 2026 vshnoooooo.uk. Free to use, copy, change and share, with this notice kept.
// Provided "as is", without warranty of any kind.
import { createDecipheriv, createHmac, hkdfSync, scryptSync, timingSafeEqual } from "node:crypto";
import { existsSync } from "node:fs";
import { link, open, rm } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const CHUNK = 64 * 1024, TAG = 16, MAX_WORK = 20;
const WRONG = "Wrong password, or the file is damaged.";
const b64 = (s) => { const b = Buffer.from(s, "base64"); if (b.toString("base64").replace(/=+$/, "") !== s) throw new Error(WRONG); return b; };

function unseal(key, nonce, data) {
  try {
    const d = createDecipheriv("chacha20-poly1305", key, nonce, { authTagLength: TAG });
    d.setAuthTag(data.subarray(data.length - TAG));
    return Buffer.concat([d.update(data.subarray(0, data.length - TAG)), d.final()]);
  } catch { throw new Error(WRONG); }
}

/** Decrypts `input` to a new file `output`. Throws, and leaves no output, if anything fails to check out. */
export async function decryptFile(input, output, password) {
  const src = await open(input, "r");
  const part = `${output}.part`;
  let out;
  try {
    const { size } = await src.stat();
    const read = async (pos, n) => {
      const b = Buffer.alloc(Math.max(0, Math.min(n, size - pos)));
      for (let got = 0; got < b.length;) {
        const { bytesRead } = await src.read(b, got, b.length - got, pos + got);
        if (!bytesRead) throw new Error("The file changed while it was being read.");
        got += bytesRead;
      }
      return b;
    };
    // Header: version line, one scrypt line, the wrapped file key, then "--- " and the header's own check.
    const head = (await read(0, 1024)).toString("latin1");
    if (!head.startsWith("age-encryption.org/v1\n")) throw new Error("This isn't an age file.");
    const m = head.match(/^age-encryption\.org\/v1\n-> scrypt ([A-Za-z0-9+/]{22}) ([1-9]\d?)\n([A-Za-z0-9+/]{43})\n--- ([A-Za-z0-9+/]{43})\n/);
    if (!m) throw new Error("This age file isn't locked with a password, or its start is damaged.");
    const work = Number(m[2]);
    if (work > MAX_WORK) throw new Error("This file asks for too much memory to open. Use the age app.");
    const salt = Buffer.concat([Buffer.from("age-encryption.org/v1/scrypt"), b64(m[1])]);
    let fileKey;
    for (const p of new Set([password, password.normalize("NFC"), password.normalize("NFD")])) {
      const N = 2 ** work, key = scryptSync(p, salt, 32, { N, r: 8, p: 1, maxmem: 128 * N * 8 + 2 ** 20 });
      try { fileKey = unseal(key, Buffer.alloc(12), b64(m[3])); break; } catch { /* try the next form of the same password */ }
    }
    if (!fileKey) throw new Error(WRONG);
    const macKey = Buffer.from(hkdfSync("sha256", fileKey, "", "header", 32));
    const signed = m[0].slice(0, m[0].lastIndexOf("---") + 3);
    if (!timingSafeEqual(createHmac("sha256", macKey).update(signed, "latin1").digest(), b64(m[4]))) throw new Error(WRONG);

    // Body: a 16-byte nonce, then 64 KiB chunks. Each chunk's number and an "I am the last one" flag are part of its check.
    let pos = m[0].length;
    const nonce16 = await read(pos, 16); pos += 16;
    if (nonce16.length !== 16) throw new Error(WRONG);
    const key = Buffer.from(hkdfSync("sha256", fileKey, nonce16, "payload", 32));
    out = await open(part, "wx", 0o600);
    for (let i = 0, last = false; !last; i++) {
      const sealed = await read(pos, CHUNK + TAG); pos += sealed.length;
      last = pos >= size;
      if (sealed.length < TAG || (last && i > 0 && sealed.length === TAG)) throw new Error(WRONG);
      const nonce = Buffer.alloc(12);
      nonce.writeUIntBE(i, 5, 6);
      nonce[11] = last ? 1 : 0;
      await out.writeFile(unseal(key, nonce, sealed));
    }
    await out.close(); out = null;
    await link(part, output); // fails if the output already exists, so nothing is overwritten
  } finally {
    await src.close();
    if (out) await out.close();
    if (out !== undefined) await rm(part, { force: true });
  }
}

function askPassword() {
  const { stdin, stderr } = process;
  return new Promise((resolve, reject) => {
    stderr.write("Password: ");
    let text = "";
    if (stdin.isTTY) stdin.setRawMode(true); // so the password isn't shown
    stdin.setEncoding("utf8");
    const done = () => { if (stdin.isTTY) stdin.setRawMode(false); stdin.pause(); stderr.write("\n"); resolve(text); };
    stdin.on("data", (s) => {
      for (const c of s) {
        if (c === "\r" || c === "\n") return done();
        if (c === "\u0003") { if (stdin.isTTY) stdin.setRawMode(false); stderr.write("\n"); return reject(new Error("Stopped.")); }
        if (c === "\u007f" || c === "\b") text = [...text].slice(0, -1).join(""); else text += c;
      }
    });
    stdin.on("end", done);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [input, given] = process.argv.slice(2);
  try {
    if (!input) throw new Error("Usage: node veilmend-decrypt.mjs <file.age> [output-file]");
    const output = given ?? (/.\.age$/i.test(input) ? input.slice(0, -4) : `${input}.unlocked`);
    if (existsSync(output)) throw new Error(`${output} already exists. Move it, or give another output name.`);
    await decryptFile(input, output, await askPassword());
    console.error(`Saved ${output}`);
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
