import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { HASH_TYPES, readExpected } from "../../src/lib/privacy/hash/compare.js";
import { hashFile } from "../../src/lib/privacy/veil-crypto.core.js";

const h = (alg, s = "abc") => createHash(alg).update(s).digest("hex");
const SHA = h("sha256"), S512 = h("sha512"), S1 = h("sha1"), MD5 = h("md5");
const ok = (text, name, hex, file) => { const r = readExpected(text, file); expect(r, text).toMatchObject({ state: "ok", name }); expect(r.hashes).toContain(hex); return r; };

describe("readExpected", () => {
  it("doesn't take a BLAKE hash for a SHA one of the same length", () => {
    expect(readExpected(`BLAKE2s256 (x.iso) = ${"ab".repeat(32)}`)).toMatchObject({ state: "bad", reason: "other" });
    expect(readExpected(`BLAKE2b512 (x.iso) = ${"ab".repeat(64)}`)).toMatchObject({ state: "bad", reason: "other" });
  });
  it("works out the type from the length", () => {
    ok(SHA, "SHA-256", SHA); ok(S512, "SHA-512", S512); ok(S1, "SHA-1", S1); ok(MD5, "MD5", MD5);
  });
  it("accepts messy input", () => {
    const spaced = SHA.toUpperCase().match(/.{8}/g).join(" ");
    for (const t of [
      `  ${SHA.toUpperCase()}\n`, `sha256:${SHA}`, `SHA-256: ${spaced}`, `SHA256 = ${SHA}`, `sha256sum ${SHA}`, `SHA-256 checksum: ${SHA}`, spaced, SHA.match(/../g).join(":"), `"${SHA}"`, `0x${SHA}`,
      `${SHA}  file.iso`, `${SHA} *file.iso`, `SHA256 (file.iso) = ${SHA}`, `The SHA-256 is ${SHA}.`,
      `${SHA.slice(0, 32)}${SHA.slice(32, 40)}\n${SHA.slice(40)}`.replace(SHA.slice(0, 40), `${SHA.slice(0, 20)}\n${SHA.slice(20, 40)}`),
      `Algorithm       Hash                                                                   Path\n---------       ----                                                                   ----\nSHA256          ${SHA.toUpperCase()}       C:\\Users\\me\\file.iso`,
      `SHA256 hash of file.iso:\r\n${SHA}\r\nCertUtil: -hashfile command completed successfully.`,
    ]) ok(t, "SHA-256", SHA, "file.iso");
    ok(`md5: ${MD5.match(/.{4}/g).join(" ")}`, "MD5", MD5);
  });
  it("picks the line for this file from a list, by its whole name", () => {
    const list = [`${h("sha256", "x")}  other-file.iso`, `${SHA} *dir/file.iso`, `${h("sha256", "y")}  file.iso.torrent`].join("\n");
    const r = ok(list, "SHA-256", SHA, "File.iso");
    expect(r).toMatchObject({ hashes: [SHA], listed: 3, named: true });
    expect(readExpected(list, "renamed.iso")).toMatchObject({ listed: 3, named: false });
    expect(readExpected(list, "renamed.iso").hashes).toHaveLength(3);
  });
  it("prefers the strongest type when several are given", () => { ok(`MD5 ${MD5}\nSHA1 ${S1}\nSHA256 ${SHA}`, "SHA-256", SHA); });
  it("explains what isn't a hash", () => {
    expect(readExpected(" \n")).toEqual({ state: "empty" });
    expect(readExpected("hello there")).toEqual({ state: "bad", reason: "text" });
    expect(readExpected(SHA.slice(1))).toEqual({ state: "bad", reason: "length", digits: 63 });
    expect(readExpected(`${SHA}a`)).toEqual({ state: "bad", reason: "length", digits: 65 });
    expect(readExpected(h("sha384"))).toEqual({ state: "bad", reason: "other", detail: "SHA-384" });
    expect(readExpected(`sha3-256: ${SHA}`)).toEqual({ state: "bad", reason: "other", detail: "SHA3-256" });
    expect(readExpected(`BLAKE2b ${S512}`)).toMatchObject({ reason: "other", detail: "BLAKE2B" });
    expect(readExpected("😀 <script>alert(1)</script>")).toMatchObject({ state: "bad" });
  });
  it("stays quick on a very long paste", () => { const t = performance.now(); readExpected("ab ".repeat(300_000)); readExpected("a".repeat(300_000)); expect(performance.now() - t).toBeLessThan(1500); });
});

it("offers exactly the hashes the worker makes, and handles an empty file", async () => {
  const r = await hashFile(new Blob([]), HASH_TYPES.map((t) => t.name));
  expect(r["SHA-256"]).toBe(h("sha256", "")); expect(r.MD5).toBe(h("md5", ""));
  for (const t of HASH_TYPES) expect(r[t.name]).toHaveLength(t.hex);
});
