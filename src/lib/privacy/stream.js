// Runs one file job (hash, encrypt, decrypt) in its own worker, with progress and cancel. The worker ends with the job.

export class JobError extends Error {
  /** @param {"read"|"memory"|"failed"} code */
  constructor(code) { super(code); this.name = "JobError"; this.code = code; }
}

/**
 * @param {{ op: "hash", file: File, names?: string[] } | { op: "encrypt"|"decrypt", file: File, password: string }} job
 * @param {{ onProgress?: (share: number) => void, signal?: AbortSignal }} [o] share is 0..1 of the file read
 * @returns {Promise<any>} hash: { [name]: hex }; encrypt and decrypt: Blob. Rejects with JobError, or AbortError when stopped.
 */
export function runJob(job, { onProgress, signal } = {}) {
  return new Promise((resolve, reject) => {
    const abort = () => new DOMException("Stopped", "AbortError");
    if (signal?.aborted) return reject(abort());
    const w = new Worker(new URL("./veil-crypto.worker.js", import.meta.url), { type: "module" });
    const end = (fn, v) => { signal?.removeEventListener("abort", stop); w.terminate(); fn(v); };
    const stop = () => end(reject, abort());
    signal?.addEventListener("abort", stop, { once: true });
    w.onmessage = ({ data }) => {
      if (data.progress != null) onProgress?.(data.progress);
      else if (data.error) end(reject, new JobError(data.error));
      else end(resolve, data.result);
    };
    w.onerror = (e) => { e.preventDefault(); end(reject, new JobError("failed")); };
    w.postMessage(job);
  });
}
