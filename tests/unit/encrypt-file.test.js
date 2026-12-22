// Encrypt a file: opening checks, names, limits, and the standalone Node script against files made by the page's code.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { mkdirSync, realpathSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { decryptFile as openInPage, encryptFile, errorCode } from "../../src/lib/privacy/veil-crypto.core.js";
import { decryptFile as openInNode } from "../../scripts/veilmend-decrypt.mjs";
import { LIMITS, limitFor, lockedName, openedName, passwordAdvice, peek } from "../../src/lib/privacy/encrypt/model.js";

const LOW = 10; // cheap scrypt cost, tests only
const pw = "four plain words here";
const buf = async (b) => Buffer.from(await b.arrayBuffer());
const lock = async (data, p = pw) => buf(await encryptFile(new Blob([data]), p, undefined, LOW));
let dir;
beforeAll(() => { dir = mkdtempSync(join(tmpdir(), "vef-")); });
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("peek", () => {
  const kind = async (s) => (await peek(new Blob([s]))).kind;
  it("tells the kinds of file apart", async () => {
    expect(await kind(await lock("x"))).toBe("locked");
    expect(await kind("hello")).toBe("plain");
    expect(await kind("")).toBe("plain");
    expect(await kind("age-encryption.org/v1\n-> X25519 abc\n")).toBe("key");
    expect(await kind("-----BEGIN AGE ENCRYPTED FILE-----\n")).toBe("armor");
    expect(await kind(`age-encryption.org/v1\n-> scrypt ${"A".repeat(22)} 21\n`)).toBe("costly");
  });
});

it("names, limits and advice", () => {
  expect(openedName(lockedName("a.pdf"))).toBe("a.pdf");
  expect(openedName("mystery")).toBe("mystery.unlocked");
  expect(openedName(".age")).toBe(".age.unlocked");
  expect(limitFor("Mozilla/5.0 (iPhone; CPU iPhone OS 19_0) Safari/604.1")).toBe(LIMITS.phone);
  expect(limitFor("Mozilla/5.0 (Macintosh) Version/19 Safari/605", true)).toBe(LIMITS.phone);
  expect(passwordAdvice("1234567").ok).toBe(false);
  expect(passwordAdvice("tq7vbn2x").ok).toBe(true);
  for (const p of ["password", "Password123!", "P4ssw0rd2026", "aaaaaaaaaaaaaaaa", "1234567890123456", "qwertyuiop", "abcabcabcabc", "87654321", "iloveyou!!"]) expect(passwordAdvice(p).ok, p).toBe(false);
  for (const p of ["four plain words here", "password for the tax file 2026", "tractor-lemon-orbit-crisp-violin-mud"]) expect(passwordAdvice(p).ok, p).toBe(true);
});

describe("standalone script", () => {
  let n = 0;
  const run = async (bytes, p = pw) => {
    const a = join(dir, `${++n}.age`), b = join(dir, `${n}.out`);
    writeFileSync(a, bytes);
    await openInNode(a, b, p);
    return readFileSync(b);
  };
  it("opens files of every awkward size", async () => {
    for (const size of [0, 1, 65535, 65536, 65537, 131072, 200001]) {
      const data = Buffer.alloc(size, "abc");
      expect((await run(await lock(data))).equals(data), String(size)).toBe(true);
    }
  });
  it("refuses the same damage the page refuses, and leaves nothing behind", async () => {
    const good = await lock(Buffer.alloc(200000, "abc")), C = 65552, end = good.length;
    const body = end - (3 * C + (200000 % 65536) + 16);
    const flip = (i) => { const u = Buffer.from(good); u[i] ^= 1; return u; };
    const swap = Buffer.from(good); good.copy(swap, body, body + C, body + 2 * C); good.copy(swap, body + C, body, body + C);
    const bad = { salt: flip(36), mac: flip(body - 20), nonce: flip(body - 3), body: flip(body + 9), last: flip(end - 1), cutChunk: good.subarray(0, body + 2 * C), cutTail: good.subarray(0, end - 3), headerOnly: good.subarray(0, body), swap, extra: Buffer.concat([good, Buffer.from([0])]) };
    for (const [k, u] of Object.entries(bad)) {
      await expect(run(u), `script: ${k}`).rejects.toThrow();
      await expect(openInPage(new Blob([u]), pw), `page: ${k}`).rejects.toThrow();
    }
    await expect(run(good, "wrong")).rejects.toThrow(/Wrong password/);
    expect(readdirSync(dir).filter((f) => f.endsWith(".part"))).toEqual([]);
    expect(existsSync(join(dir, `${n}.out`))).toBe(false);
  });
  it("never overwrites a file", async () => {
    const a = join(dir, "keep.age"), b = join(dir, "keep");
    writeFileSync(a, await lock("new")); writeFileSync(b, "old");
    await expect(openInNode(a, b, pw)).rejects.toThrow();
    expect(readFileSync(b, "utf8")).toBe("old");
  });
  it("treats é typed as one character or two as the same password", async () => {
    const f = await lock("hi", "cafe\u0301 noir");
    expect((await run(f, "caf\u00e9 noir")).toString()).toBe("hi");
    expect((await run(f, "cafe\u0301 noir")).toString()).toBe("hi");
    expect((await buf(await openInPage(new Blob([f]), "cafe\u0301 noir"))).toString()).toBe("hi");
  });
});

describe("error codes", () => {
  it("wrong password and damage are 'failed'; running out of space or an unreadable file never are", async () => {
    const f = await lock("x");
    for (const [bytes, p] of [[f, "wrong"], [f.subarray(0, -2), pw], [Buffer.from("junk"), pw]]) expect(errorCode(await openInPage(new Blob([bytes]), p).catch((e) => e))).toBe("failed");
    expect(errorCode(new TypeError("Failed to fetch"))).toBe("memory");
    expect(errorCode(new RangeError("Array buffer allocation failed"))).toBe("memory");
    expect(errorCode(new DOMException("", "QuotaExceededError"))).toBe("memory");
    expect(errorCode(new DOMException("", "NotReadableError"))).toBe("read");
  });
  it("locking fails if the finished copy can't be read back whole", async () => {
    const real = Response.prototype.blob;
    Response.prototype.blob = async function () { const b = await real.call(this); return b.slice(0, b.size - 10); };
    try { await expect(encryptFile(new Blob([Buffer.alloc(100000)]), pw, undefined, LOW)).rejects.toThrow(); } finally { Response.prototype.blob = real; }
  });
});

describe("the script run from a terminal", () => {
  const SCRIPT = fileURLToPath(new URL("../../scripts/veilmend-decrypt.mjs", import.meta.url));
  const run = (script, args, input = `${pw}\n`, during) => new Promise((ok) => {
    const p = spawn(process.execPath, [script, ...args]); let err = "";
    p.stderr.on("data", (d) => { err += d; }); p.on("close", (code) => ok({ code, err })); p.stdin.end(input); during?.(p);
  });
  it("works through a linked folder, and says why when it can't save", async () => {
    const real = join(realpathSync(dir), "real"), linked = join(dir, "linked");
    mkdirSync(real); symlinkSync(real, linked);
    writeFileSync(join(real, "d.mjs"), readFileSync(SCRIPT)); writeFileSync(join(real, "a.txt.age"), await lock("hello"));
    expect((await run(join(linked, "d.mjs"), [join(linked, "a.txt.age")])).code).toBe(0);
    expect(readFileSync(join(real, "a.txt"), "utf8")).toBe("hello");
    const again = await run(join(linked, "d.mjs"), [join(linked, "a.txt.age")]);
    expect(again).toMatchObject({ code: 1 }); expect(again.err).toContain("already exists");
  });
  it("leaves nothing behind when stopped half way", async () => {
    const sub = join(dir, "stop"); mkdirSync(sub);
    writeFileSync(join(sub, "big.age"), await lock(new Uint8Array(200 * 1024 * 1024)));
    const r = await run(SCRIPT, [join(sub, "big.age")], `${pw}\n`, (p) => { const t = setInterval(() => { if (readdirSync(sub).some((f) => f.endsWith(".part"))) { clearInterval(t); p.kill("SIGINT"); } }, 2); });
    expect(r.code).toBe(130);
    expect(readdirSync(sub)).toEqual(["big.age"]);
  }, 60_000);
});
