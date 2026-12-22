// The file work behind the hash checker and the encryption tool, kept free of worker code so Node tests run the same
// functions. Files are read as a stream, so memory doesn't grow with the input.
import { Decrypter, Encrypter } from "age-encryption";
import { md5, sha1 } from "@noble/hashes/legacy.js";
import { sha256, sha512 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";

export const HASHES = { "SHA-256": sha256, "SHA-512": sha512, "SHA-1": sha1, MD5: md5 };
/** age's default scrypt cost, 2^18. OWASP's minimum is 2^17. */
export const WORK_FACTOR = 18;

const counted = (total, onProgress) => {
  let done = 0;
  return new TransformStream({ transform(chunk, c) { done += chunk.length; onProgress?.(done, total); c.enqueue(chunk); } });
};

/** @param {Blob} file @param {string[]} names @returns {Promise<Record<string, string>>} lower-case hex */
export async function hashFile(file, names = Object.keys(HASHES), onProgress) {
  const hs = names.map((n) => HASHES[n].create());
  const reader = file.stream().getReader();
  for (let done = 0; ;) {
    const { value, done: end } = await reader.read();
    if (end) break;
    for (const h of hs) h.update(value);
    onProgress?.(done += value.length, file.size);
  }
  return Object.fromEntries(names.map((n, i) => [n, bytesToHex(hs[i].digest())]));
}

/**
 * What went wrong, as a code the page can explain. The age library throws plain Errors for a wrong password or damage.
 * Browsers use other kinds for a file they can't read, or for running out of memory or temporary space, so those are
 * never reported as a bad password. @returns {"read"|"memory"|"failed"}
 */
export const errorCode = (e) => (["NotReadableError", "NotFoundError"].includes(e?.name) ? "read" : e?.name === "Error" ? "failed" : "memory");

/**
 * Collects a stream into a Blob, which the browser may keep on disk. Reads the stream itself rather than handing it to
 * Response: Response replaces the stream's error with its own, which would hide a wrong password or damage.
 */
async function toBlob(stream) {
  const pipe = new TransformStream(), blob = new Response(pipe.readable).blob();
  blob.catch(() => {}); // reported below, by the write that fails
  const from = stream.getReader(), to = pipe.writable.getWriter();
  try {
    for (let r = await from.read(); !r.done; r = await from.read()) await to.write(r.value);
    await to.close();
  } catch (e) {
    to.abort(e).catch(() => {});
    from.cancel(e).catch(() => {});
    throw e;
  }
  return blob;
}

const SLICE = 8 * 1024 * 1024;
/** Reads a Blob back a slice at a time: WebKit can't stream a finished Blob of 1 GB. A read that fails here means space ran out. */
const readBack = (blob) => {
  let at = 0;
  return new ReadableStream({
    async pull(c) {
      if (at >= blob.size) return c.close();
      try { c.enqueue(new Uint8Array(await blob.slice(at, at += SLICE).arrayBuffer())); } catch { throw new RangeError("could not read the copy back"); }
    },
  });
};

const decrypter = (password) => {
  const d = new Decrypter();
  // As typed first, so files made by other age apps open. The other forms only matter for accented letters.
  for (const p of new Set([password, password.normalize("NFC"), password.normalize("NFD")])) d.addPassphrase(p);
  return d;
};

/**
 * Encrypt to the age v1 format with a password. Resolves only after the finished copy has been read back and every part
 * has passed its check, so a copy that the browser failed to keep is never handed over.
 * @param {Blob} file @returns {Promise<Blob>}
 */
export async function encryptFile(file, password, onProgress, workFactor = WORK_FACTOR) {
  const pw = password.normalize("NFC"); // é can be typed as one character or two; settle on one form
  const e = new Encrypter();
  e.setPassphrase(pw);
  e.setScryptWorkFactor(workFactor);
  const half = (from) => (done, total) => onProgress?.(from * total + done, total * 2);
  const out = await toBlob(await e.encrypt(file.stream().pipeThrough(counted(file.size, half(0)))));
  let size = 0;
  const back = (await decrypter(pw).decrypt(readBack(out))).getReader();
  for (let r = await back.read(); !r.done; r = await back.read()) half(1)(size += r.value.length, file.size);
  if (size !== file.size) throw new Error("the locked copy is not complete");
  return out;
}

/**
 * Decrypt an age file. Resolves only after the last chunk has been authenticated: a changed, cut or reordered file, or a
 * wrong password, rejects and nothing is returned. The age library refuses scrypt costs above 2^20.
 * @param {Blob} file @returns {Promise<Blob>}
 */
export async function decryptFile(file, password, onProgress) {
  return toBlob(await decrypter(password).decrypt(file.stream().pipeThrough(counted(file.size, onProgress))));
}
