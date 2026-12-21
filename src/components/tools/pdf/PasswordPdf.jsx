// Protect PDF and Unlock PDF: add or remove a password with qpdf (WebAssembly) in the browser.
// The file and the password never leave the device. Unlock needs the password: it is not a password cracker.
import { useEffect, useState } from "react";
import { PageViewer } from "./PageViewer.jsx";
import { DropStage } from "./kit/Stage.jsx";
import { usePdfInput } from "./kit/usePdfInput.jsx";
import { baseName, isPdfFile, MAX_BYTES } from "../../../lib/pdf/engine/client.js";
import { downloadBlob, fmtBytes, pdfBlob, plural } from "../../../lib/pdf/engine/files.js";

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

  async function open([f]) {
    if (!f) return;
    setError("");
    if (!isPdfFile(f)) return setError(`"${f.name}" isn't a PDF.`);
    if (f.size > MAX_BYTES) return setError(`"${f.name}" is larger than ${MAX_BYTES / 1048576} MB.`);
    const bytes = new Uint8Array(await f.arrayBuffer());
    const { isEncrypted } = await import("../../../lib/pdf/qpdf.js");
    const enc = isEncrypted(bytes);
    if (lock && enc) return setError(`"${f.name}" already has a password. Unlock it first, then protect it again.`);
    if (!lock && !enc) return setError(`"${f.name}" has no password, so there is nothing to unlock.`);
    setFile({ f, bytes });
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

  return <Workspace key={file.f.name + file.f.size} file={file} lock={lock} input={input} drag={drag} pick={pick} />;
}

function Workspace({ file, lock, input, drag, pick }) {
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [show, setShow] = useState(false);
  const [noPrint, setNoPrint] = useState(false);
  const [noCopy, setNoCopy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [thumbs, setThumbs] = useState(/** @type {Array<{ w: number, h: number, src: string }>} */ ([]));
  const [unlockedBuf, setUnlockedBuf] = useState(/** @type {Uint8Array | null} */ (null));
  const [page, setPage] = useState(1);

  // Pages to show: the PDF itself when protecting; after a successful unlock, the unlocked copy.
  const showBuf = lock ? file.bytes : unlockedBuf;
  useEffect(() => {
    if (!showBuf) return;
    const ac = new AbortController();
    let made = [];
    import("../../../lib/pdf/render.js").then(({ renderPages }) => renderPages(showBuf, { signal: ac.signal, onPage: (_i, p) => { made = [...made, p]; if (!ac.signal.aborted) setThumbs(made); } })).catch(() => {});
    return () => { ac.abort(); setTimeout(() => made.forEach((p) => URL.revokeObjectURL(p.src)), 0); };
  }, [showBuf]);

  const mismatch = lock && pw2 && pw !== pw2;
  const canGo = !busy && pw && (!lock || pw === pw2);
  const outName = `${baseName(file.f.name)}_${lock ? "protected" : "unlocked"}.pdf`;

  async function run() {
    if (!canGo) return;
    setBusy(true); setError(""); setDone("");
    try {
      const { protectPdf, unlockPdf, wasmUrl } = await loadQpdf();
      const out = lock
        ? await protectPdf(file.bytes, { password: pw, allowPrint: !noPrint, allowCopy: !noCopy, wasmUrl })
        : await unlockPdf(file.bytes, { password: pw, wasmUrl });
      downloadBlob(pdfBlob(out), outName);
      setDone(`Saved ${outName} (${fmtBytes(out.length)}).`);
      if (!lock) setUnlockedBuf(out);
    } catch (e) {
      setError(e?.code === "wrong-password" ? "That password isn't right. Check caps lock and try again." : `Couldn't finish: ${e?.message || e}`);
    } finally { setBusy(false); }
  }

  const vpages = thumbs.map((t, i) => ({ key: i, w: t.w, h: t.h, content: <img src={t.src} alt={`Page ${i + 1}`} /> }));
  const total = thumbs.length;

  return (
    <div className={`p2h done ws stp pw${drag ? " drag" : ""}`}>
      {input}
      <aside className="side">
        <div className="side-head">
          <a className="label crumb" href="/tools/pdf">PDF tools / {lock ? "Protect PDF" : "Unlock PDF"}</a>
          <h1 title={file.f.name}>{baseName(file.f.name)}</h1>
          <p className="stat"><b>{fmtBytes(file.f.size).split(" ")[0]}</b><span>{fmtBytes(file.f.size).split(" ")[1]}{total ? ` · ${plural(total, "page")}` : ""}{lock ? "" : " · locked"}</span></p>
        </div>

        <form className="opts" onSubmit={(e) => { e.preventDefault(); run(); }}>
          <label className="opt">
            <span className="label">{lock ? "New password" : "Password"}</span>
            <input className="range" type={show ? "text" : "password"} autoComplete={lock ? "new-password" : "current-password"} value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
          </label>
          {lock && (
            <label className="opt">
              <span className="label">Type it again</span>
              <input className="range" type={show ? "text" : "password"} autoComplete="new-password" value={pw2} aria-invalid={!!mismatch} onChange={(e) => setPw2(e.target.value)} />
              {mismatch && <small className="rerr" role="alert">The passwords don't match.</small>}
            </label>
          )}
          <label className="stp-check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show password</label>
          {lock && (
            <div className="opt">
              <span className="label">Also block</span>
              <label className="stp-check"><input type="checkbox" checked={noPrint} onChange={(e) => setNoPrint(e.target.checked)} /> Printing</label>
              <label className="stp-check"><input type="checkbox" checked={noCopy} onChange={(e) => setNoCopy(e.target.checked)} /> Copying text</label>
            </div>
          )}

          <div className="get">
            <button type="submit" className="btn primary dl" disabled={!canGo}>
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              <span>{busy ? (lock ? "Encrypting…" : "Unlocking…") : lock ? "Protect and download" : "Unlock and download"}<small>{outName}</small></span>
            </button>
          </div>
          {error && <p className="warn" role="alert">{error}</p>}
          {done && <p className="warn ok" role="status">{done}</p>}
          {lock && <p className="pw-note">AES-256 encryption. Keep the password safe: if it's lost, the PDF can't be opened again.</p>}
        </form>

        <button type="button" className={`another${drag ? " hot" : ""}`} onClick={pick}>
          <strong>{drag ? "Drop to open this PDF" : "Open another PDF"}</strong>
          <small>Click or drop a file anywhere</small>
        </button>
      </aside>

      {showBuf && total ? (
        <PageViewer pages={vpages} page={Math.min(page, total)} onPage={setPage} dropLabel="Drop to open" label="Pages" initialFit="page" />
      ) : (
        <section className="viewer pw-locked" aria-label="Locked PDF">
          <div className="pw-card">
            <span className="pw-ic" aria-hidden="true" dangerouslySetInnerHTML={{ __html: LOCK_SVG }} />
            <h2>{lock ? "Loading pages…" : "This PDF is locked"}</h2>
            <p>{lock ? "" : "Type its password to unlock it. The pages appear here once it opens."}</p>
          </div>
        </section>
      )}
    </div>
  );
}

const LOCK_SVG = `<svg viewBox="0 0 96 96" width="120" height="120"><ellipse cx="48" cy="88" rx="30" ry="4.5" fill="#1F2A14" opacity=".18"/><path d="M30 44V32a18 18 0 0 1 36 0v12" fill="none" stroke="#1F2A14" stroke-width="6"/><rect x="20" y="42" width="56" height="40" rx="8" fill="#9DB83A" stroke="#1F2A14" stroke-width="2.5" transform="translate(3 3)"/><rect x="20" y="42" width="56" height="40" rx="8" fill="#D7F35B" stroke="#1F2A14" stroke-width="2.5"/><circle cx="48" cy="58" r="5" fill="#1F2A14"/><path d="M48 61v9" stroke="#1F2A14" stroke-width="3" stroke-linecap="round"/><path d="M26 48h12" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".8"/></svg>`;
