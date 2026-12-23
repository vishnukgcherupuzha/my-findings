// Password protect and unlock PDFs with qpdf compiled to WebAssembly. Runs in the browser (and Node tests).
// AES-256 encryption. The file and the password never leave the device.
import createModule from "@neslinesli93/qpdf-wasm";

let mod = null;
/** @param {string} [wasmUrl] */
async function load(wasmUrl) {
  if (!mod) {
    mod = createModule({
      noInitialRun: true,
      print: () => {}, printErr: () => {},
      ...(wasmUrl ? { locateFile: () => wasmUrl } : {}),
    });
  }
  return mod;
}

export class QpdfError extends Error {
  /** @param {"wrong-password"|"not-encrypted"|"failed"} code @param {string} [m] */
  constructor(code, m) { super(m || code); this.code = code; }
}

let n = 0;
async function run(bytes, args, wasmUrl) {
  const q = await load(wasmUrl);
  const id = ++n, inp = `/in${id}.pdf`, out = `/out${id}.pdf`;
  q.FS.writeFile(inp, bytes);
  let code = 0, err = "";
  const origErr = q.printErr;
  try {
    // qpdf exits through Emscripten's exit(); catch both return codes and thrown ExitStatus.
    try { code = q.callMain(args(inp, out)); } catch (e) { code = e?.status ?? 2; err = String(e?.message || e); }
    if (code !== 0 && code !== 3) throw new QpdfError(/password/i.test(err) || code === 2 ? "wrong-password" : "failed", err);
    return q.FS.readFile(out);
  } finally {
    q.printErr = origErr;
    try { q.FS.unlink(inp); } catch {}
    try { q.FS.unlink(out); } catch {}
  }
}

/** Is the PDF encrypted? Checks the trailer for /Encrypt (no full parse). */
export function isEncrypted(/** @type {Uint8Array} */ bytes) {
  const tail = new TextDecoder("latin1").decode(bytes.subarray(Math.max(0, bytes.length - 4096)));
  if (/\/Encrypt\s/.test(tail)) return true;
  return /\/Encrypt\s+\d+\s+\d+\s+R/.test(new TextDecoder("latin1").decode(bytes.subarray(0, Math.min(bytes.length, 2_000_000))));
}

/**
 * Add a password. Same password for opening and owner unless ownerPassword given.
 * @param {Uint8Array} bytes @param {{ password: string, ownerPassword?: string, allowPrint?: boolean, allowCopy?: boolean, allowEdit?: boolean, wasmUrl?: string }} o
 */
export function protectPdf(bytes, o) {
  if (!o.password) throw new QpdfError("failed", "A password is needed.");
  const owner = o.ownerPassword || o.password;
  return run(bytes, (i, out) => [
    i, "--encrypt", o.password, owner, "256",
    `--print=${o.allowPrint === false ? "none" : "full"}`,
    `--extract=${o.allowCopy === false ? "n" : "y"}`,
    `--modify=${o.allowEdit === false ? "none" : "all"}`,
    "--", out,
  ], o.wasmUrl);
}

/**
 * Remove the password. The user must know it (this is not a password cracker).
 * @param {Uint8Array} bytes @param {{ password: string, wasmUrl?: string }} o
 */
export function unlockPdf(bytes, o) {
  return run(bytes, (i, out) => [`--password=${o.password}`, "--decrypt", i, out], o.wasmUrl);
}

/**
 * Write the file again from scratch, so that anything no longer used (removed text, deleted pages) is gone from it.
 * @param {Uint8Array} bytes @param {{ wasmUrl?: string, plain?: boolean }} [o] plain: leave streams uncompressed, for checking
 */
export function rewritePdf(bytes, o = {}) {
  return run(bytes, (i, out) => [...(o.plain ? ["--qdf", "--object-streams=disable"] : ["--object-streams=generate"]), i, out], o.wasmUrl);
}
