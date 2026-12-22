// Shared Veilmend code: unbiased random numbers, hashes, the age encryption wrapper and the security policy builder.
import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { randomInt, shuffle } from "../../src/lib/privacy/random.js";
import { decryptFile, encryptFile, hashFile } from "../../src/lib/privacy/veil-crypto.core.js";
import { inlineHashes, pagePolicy } from "../../scripts/veilmend-csp.mjs";

describe("randomInt", () => {
  it("throws away values from the uneven tail instead of wrapping them", () => {
    const values = [2 ** 32 - 1, 2 ** 32 - 4, 12];
    expect(randomInt(10, (a) => { a[0] = values.shift(); return a; })).toBe(2);
    expect(values).toEqual([]);
  });
  it("is spread evenly (chi-squared, 7776 is the word list size)", () => {
    for (const k of [2, 10, 94]) {
      const n = 200 * k, c = Array(k).fill(0);
      for (let i = 0; i < n; i++) c[randomInt(k)]++;
      const chi = c.reduce((s, x) => s + (x - 200) ** 2 / 200, 0), df = k - 1;
      expect(chi).toBeLessThan(df + 6 * Math.sqrt(2 * df) + 12);
    }
    for (let i = 0; i < 2000; i++) expect(randomInt(7776)).toBeLessThan(7776);
  });
  it("rejects bad ranges", () => { for (const m of [0, -1, 1.5, NaN, 2 ** 32 + 1]) expect(() => randomInt(m)).toThrow(RangeError); });
  it("shuffles without losing items", () => { const a = [...Array(50).keys()]; expect(shuffle(a).sort((x, y) => x - y)).toEqual(a); });
});

describe("hashFile", () => {
  it("matches the published vectors for abc and Node's own hashes for a larger file", async () => {
    expect(await hashFile(new Blob(["abc"]))).toEqual({
      "SHA-256": "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
      "SHA-512": "ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f",
      "SHA-1": "a9993e364706816aba3e25717850c26c9cd0d89d", MD5: "900150983cd24fb0d6963f7d28e17f72",
    });
    const big = Buffer.alloc(3_000_001, "veilmend");
    const h = await hashFile(new Blob([big]));
    for (const [n, node] of [["SHA-256", "sha256"], ["SHA-512", "sha512"], ["SHA-1", "sha1"], ["MD5", "md5"]]) expect(h[n]).toBe(createHash(node).update(big).digest("hex"));
  });
});

describe("age files", () => {
  const plain = Buffer.alloc(200_000, "0123456789"), pw = "correct horse";
  const LOW = 10; // cheap scrypt cost, tests only
  const bytes = async (b) => new Uint8Array(await b.arrayBuffer());
  it("round-trips, with the v1 header and a new salt each time", async () => {
    const a = await encryptFile(new Blob([plain]), pw, undefined, LOW), b = await encryptFile(new Blob([plain]), pw, undefined, LOW);
    const [x, y] = [await bytes(a), await bytes(b)].map((u) => Buffer.from(u).toString("latin1").split("\n"));
    expect(x[0]).toBe("age-encryption.org/v1");
    expect(x[1].split(" ")[2]).not.toBe(y[1].split(" ")[2]);
    expect(Buffer.from(await bytes(await decryptFile(a, pw))).equals(plain)).toBe(true);
  });
  it("returns nothing for a wrong password or a changed, cut or reordered file", async () => {
    const good = await bytes(await encryptFile(new Blob([plain]), pw, undefined, LOW));
    const C = 65536 + 16, tail = plain.length % 65536 + 16, body = good.length - (3 * C + tail); // payload starts here
    const flip = (i) => { const u = good.slice(); u[i] ^= 1; return u; };
    const swapped = good.slice(); swapped.set(good.subarray(body + C, body + 2 * C), body); swapped.set(good.subarray(body, body + C), body + C);
    const bad = { header: flip(30), body: flip(body + 500), last: flip(good.length - 1), cutChunk: good.slice(0, body + 2 * C), cutTail: good.slice(0, -5), swapped, extra: Uint8Array.from([...good, 0]) };
    await expect(decryptFile(new Blob([good]), "wrong")).rejects.toThrow();
    for (const [k, u] of Object.entries(bad)) await expect(decryptFile(new Blob([u]), pw), k).rejects.toThrow();
  });
});

it("security policy allows only our own scripts and the hashed inline ones", () => {
  const h = inlineHashes('<script src="/a.js"></script><script type="application/ld+json">{}</script><script type="module">x()</script>');
  expect(h).toHaveLength(1);
  const p = pagePolicy(h);
  expect(p).toContain("connect-src 'self'");
  expect(p.match(/script-src [^;]+/)[0]).not.toMatch(/unsafe-inline|'unsafe-eval'|https?:/);
});
