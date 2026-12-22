// Worker for veil-crypto.core.js. Named veil-* so it gets its own security policy (scripts/veilmend-csp.mjs).
// Nothing is logged, stored or sent; the page ends the worker after each job, which frees the password with it.
import { decryptFile, encryptFile, hashFile } from "./veil-crypto.core.js";

self.onmessage = async ({ data: { op, file, password, names } }) => {
  let last = 0;
  const progress = (done, total) => { const now = Date.now(); if (now - last > 80 || done === total) { last = now; self.postMessage({ progress: total ? done / total : 1 }); } };
  try {
    const result = op === "hash" ? await hashFile(file, names, progress) : op === "encrypt" ? await encryptFile(file, password, progress) : await decryptFile(file, password, progress);
    self.postMessage({ result });
  } catch (e) {
    // Names only: a message could hold part of the input.
    self.postMessage({ error: e?.name === "NotReadableError" || e?.name === "NotFoundError" ? "read" : e instanceof RangeError || e?.name === "QuotaExceededError" ? "memory" : "failed" });
  }
};
