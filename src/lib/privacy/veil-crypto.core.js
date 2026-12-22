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

/** Encrypt to the age v1 format with a password. @param {Blob} file @returns {Promise<Blob>} */
export async function encryptFile(file, password, onProgress, workFactor = WORK_FACTOR) {
  const e = new Encrypter();
  e.setPassphrase(password.normalize("NFC")); // é can be typed as one character or two; settle on one form
  e.setScryptWorkFactor(workFactor);
  const out = await e.encrypt(file.stream().pipeThrough(counted(file.size, onProgress)));
  return new Response(out).blob();
}

/**
 * Decrypt an age file. Resolves only after the last chunk has been authenticated: a changed, cut or reordered file, or a
 * wrong password, rejects and nothing is returned. The age library refuses scrypt costs above 2^20.
 * @param {Blob} file @returns {Promise<Blob>}
 */
export async function decryptFile(file, password, onProgress) {
  const d = new Decrypter();
  // As typed first, so files made by other age apps open. The other forms only matter for accented letters.
  for (const p of new Set([password, password.normalize("NFC"), password.normalize("NFD")])) d.addPassphrase(p);
  const out = await d.decrypt(file.stream().pipeThrough(counted(file.size, onProgress)));
  return new Response(out).blob();
}
