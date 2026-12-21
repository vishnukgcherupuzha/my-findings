// Protect PDF and Unlock PDF: add or remove a password with qpdf (WebAssembly) in the browser.
// The file and the password never leave the device. Unlock needs the password: it is not a password cracker.
import { useState } from "react";
import { DropStage } from "./kit/Stage.jsx";
import { usePdfInput } from "./kit/usePdfInput.jsx";
import { baseName, isPdfFile, MAX_BYTES } from "../../../lib/pdf/engine/client.js";
import { downloadBlob, fmtBytes, pdfBlob } from "../../../lib/pdf/engine/files.js";

const loadQpdf = async () => {
  const [lib, wasm] = await Promise.all([import("../../../lib/pdf/qpdf.js"), import("@neslinesli93/qpdf-wasm/dist/qpdf.wasm?url")]);
  return { ...lib, wasmUrl: wasm.default };
};

/** @param {{ mode: "protect" | "unlock" }} p */
export default function PasswordPdf({ mode }) {
  const lock = mode === "protect";
  const [file, setFile] = useState(/** @type {{ f: File, bytes: Uint8Array } | null} */ (null));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(/** @type {string | null} */ (null));
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [show, setShow] = useState(false);
  const [noPrint, setNoPrint] = useState(false);
  const [noCopy, setNoCopy] = useState(false);
  const [done, setDone] = useState("");

  async function open([f]) {
    if (!f) return;
    setError(""); setDone("");
    if (!isPdfFile(f)) return setError(`"${f.name}" isn't a PDF.`);
    if (f.size > MAX_BYTES) return setError(`"${f.name}" is larger than ${MAX_BYTES / 1048576} MB.`);
    const bytes = new Uint8Array(await f.arrayBuffer());
    const { isEncrypted } = await import("../../../lib/pdf/qpdf.js");
    const enc = isEncrypted(bytes);
    if (lock && enc) return setError(`"${f.name}" already has a password. Unlock it first, then protect it again.`);
    if (!lock && !enc) return setError(`"${f.name}" has no password, so there is nothing to unlock.`);
    setFile({ f, bytes }); setPw(""); setPw2("");
  }
  const { input, drag, pick } = usePdfInput({ onFiles: open });

  if (!file) {
    return (
      <div className="pk">
        <DropStage input={input} drag={drag} pick={pick} busy={busy} error={error}
          title={lock ? "Drop a PDF to password protect it" : "Drop a password-protected PDF"} button="Choose a PDF" seam={lock ? ["PDF", "LOCKED"] : ["LOCKED", "PDF"]}
          facts={lock
            ? [["Stays on your device.", "The file and password are never uploaded."], ["AES-256.", "The strongest standard PDF encryption."], ["Optional limits.", "Block printing or copying."]]
            : [["Stays on your device.", "The file and password are never uploaded."], ["You need the password.", "This removes it, it doesn't guess it."], ["Same file.", "Text, images and links stay as they were."]]} />
      </div>
    );
  }

  const mismatch = lock && pw2 && pw !== pw2;
  const canGo = !busy && pw && (!lock || pw === pw2);

  async function run() {
    if (!canGo || !file) return;
    setBusy(lock ? "Encrypting…" : "Unlocking…"); setError(""); setDone("");
    try {
      const { protectPdf, unlockPdf, wasmUrl } = await loadQpdf();
      const out = lock
        ? await protectPdf(file.bytes, { password: pw, allowPrint: !noPrint, allowCopy: !noCopy, wasmUrl })
        : await unlockPdf(file.bytes, { password: pw, wasmUrl });
      const name = `${baseName(file.f.name)}_${lock ? "protected" : "unlocked"}.pdf`;
      downloadBlob(pdfBlob(out), name);
      setDone(`Saved ${name} (${fmtBytes(out.length)}).`);
    } catch (e) {
      setError(e?.code === "wrong-password" ? "That password isn't right. Check caps lock and try again." : `Couldn't finish: ${e?.message || e}`);
    } finally { setBusy(null); }
  }

  return (
    <div className={`pk${drag ? " drag" : ""}`}>
      {input}
      <div className="pk-bar">
        <p className="pk-stat"><b title={file.f.name}>{file.f.name}</b> · {fmtBytes(file.f.size)}</p>
        <button type="button" className="pk-btn" onClick={pick}>Open another PDF</button>
      </div>
      <form className="pk-opts" onSubmit={(e) => { e.preventDefault(); run(); }}>
        <label className="pk-field"><span>{lock ? "New password" : "Password"}</span>
          <input type={show ? "text" : "password"} autoComplete={lock ? "new-password" : "current-password"} value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
        </label>
        {lock && (
          <label className="pk-field"><span>Type it again</span>
            <input type={show ? "text" : "password"} autoComplete="new-password" value={pw2} aria-invalid={!!mismatch} onChange={(e) => setPw2(e.target.value)} />
          </label>
        )}
        <label className="pk-row"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show password</label>
        {lock && (
          <>
            <label className="pk-row"><input type="checkbox" checked={noPrint} onChange={(e) => setNoPrint(e.target.checked)} /> Block printing</label>
            <label className="pk-row"><input type="checkbox" checked={noCopy} onChange={(e) => setNoCopy(e.target.checked)} /> Block copying text</label>
            <p className="pk-hint">Keep the password safe. If it's lost, the PDF can't be opened again.</p>
          </>
        )}
        {mismatch && <p className="pk-rerr" role="alert">The passwords don't match.</p>}
        <div className="pk-out">
          <button type="submit" className="btn primary pk-go" disabled={!canGo}>
            {busy || (lock ? "Protect and download" : "Unlock and download")}
          </button>
        </div>
      </form>
      {error && <p className="pk-alert danger" role="alert">{error}</p>}
      {done && <p className="pk-hint" role="status">{done}</p>}
    </div>
  );
}
