// Photo metadata remover. Byte-level stripping (see src/lib/metadata/strip.js), so photos are never re-encoded.
// Files are read with FileReader/arrayBuffer in the browser and never uploaded. Nothing is stored.
import { useEffect, useRef, useState } from "react";
import { Button } from "../../ui/Button.jsx";
import { useFileDrop } from "../pdf/useFileDrop.js";
import { stripMetadata } from "../../../lib/metadata/strip.js";

const kb = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB` : `${(n / 1048576).toFixed(1)} MB`);
const coord = (n) => n.toFixed(2).replace("-", "−");
const MIME = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
const cleanName = (name) => { const i = name.lastIndexOf("."); return i > 0 ? `${name.slice(0, i)}-clean${name.slice(i)}` : `${name}-clean`; };

function save(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  dispatchEvent(new CustomEvent("tool:done", { detail: { file: name } }));
}

let seq = 0;
async function processFile(file) {
  const id = ++seq;
  const input = new Uint8Array(await file.arrayBuffer());
  try {
    const out = stripMetadata(input);
    const { readSummary } = await import("../../../lib/metadata/read.js");
    const found = await readSummary(input).catch(() => null);
    const blob = new Blob([out.bytes], { type: MIME[out.format] });
    return { id, name: file.name, outName: cleanName(file.name), before: input.length, after: out.bytes.length, removed: out.removed, orientation: out.orientation, found, blob, url: URL.createObjectURL(blob) };
  } catch (e) {
    return { id, name: file.name, error: e.message, before: input.length };
  }
}

export default function MetadataRemover() {
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);
  const urls = useRef([]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  async function add(files) {
    if (!files?.length) return;
    setBusy(true);
    const done = await Promise.all([...files].map(processFile));
    urls.current.push(...done.filter((d) => d.url).map((d) => d.url));
    setItems((s) => [...s, ...done]);
    setBusy(false);
  }
  const drag = useFileDrop((_f, all) => add(all));
  const ok = items.filter((i) => !i.error);

  async function downloadAll() {
    const { makeZip } = await import("../../../lib/zip.js");
    const names = new Set();
    const files = ok.map((i) => { let n = i.outName, k = 2; while (names.has(n)) n = i.outName.replace(/(\.[^.]+)?$/, `-${k++}$1`); names.add(n); return { name: n, blob: i.blob }; });
    save(await makeZip(files), "photos-clean.zip");
  }
  function clear() { urls.current.forEach((u) => URL.revokeObjectURL(u)); urls.current = []; setItems([]); }

  const picker = <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp,.heic,.heif" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />;

  // Empty: the same full drop stage as the PDF tools. With photos: compact add bar + results.
  if (!items.length) {
    return (
      <div className={`p2h stage mdr-stage${drag ? " drag" : ""}${busy ? " busy" : ""}`}>
        {picker}
        <div className="sheet mdr-sheet" aria-hidden="true">
          <span className="corner" />
          <span className="mdr-photo"><i /></span>
          <span className="seam"><span>EXIF</span><span>removed</span></span>
          <code className="mdr-x">GPS 51.50, −0.12</code>
          <code className="mdr-x">iPhone 15 Pro</code>
          <code className="mdr-x">1 Jun 2024, 14:22</code>
        </div>
        <div className="copy">
          <h2>{drag ? "Drop them. Nothing leaves your device." : busy ? "Checking your photos…" : "Drop photos anywhere on this page"}</h2>
          <button type="button" className="btn primary pick" onClick={() => inputRef.current?.click()} disabled={busy}>Choose photos</button>
          <ul className="facts">
            <li><b>See what it gives away.</b> Location, camera and date, in plain English.</li>
            <li><b>No quality loss.</b> The picture isn't re-compressed.</li>
            <li><b>JPEG, PNG and WebP.</b> HEIC isn't supported yet.</li>
          </ul>
        </div>
      </div>
    );
  }

  return (
    <div className={`tk mdr${drag ? " drag" : ""}`}>
      {picker}
      <div className="mdr-bar tk-card">
        <span className="mdr-count"><b>{ok.length}</b> clean photo{ok.length === 1 ? "" : "s"} ready{drag ? ". Drop to add more" : ""}</span>
        <span className="mdr-bar-btns">
          {ok.length > 1 && <button type="button" className="btn primary" onClick={downloadAll}>Download all as ZIP</button>}
          <Button variant="outline" onClick={() => inputRef.current?.click()} disabled={busy}>{busy ? "Checking…" : "Add photos"}</Button>
          <Button variant="ghost" onClick={clear}>Clear</Button>
        </span>
      </div>
      <ul className="mdr-list">
        {items.map((it) => <li key={it.id}><Item it={it} /></li>)}
      </ul>
      <p className="hint mdr-review">This removes hidden data only. Faces, text and anything else you can see in the photo stay as they are, so check the result before sharing.</p>
    </div>
  );
}

function Item({ it }) {
  if (it.error) {
    return (
      <div className="mdr-item tk-card">
        <div className="mdr-head"><b className="mdr-name">{it.name}</b></div>
        <div className="tk-alert warn" role="alert">{it.error}</div>
      </div>
    );
  }
  const f = it.found || {};
  const facts = [
    f.camera && ["Camera", f.camera],
    f.lens && ["Lens", f.lens],
    f.date && ["Date taken", f.date],
    f.software && ["Software", f.software],
    f.author && ["Author", f.author],
    f.place && ["Place name", f.place],
  ].filter(Boolean);
  const saved = it.before - it.after;
  return (
    <div className="mdr-item tk-card">
      <div className="mdr-head">
        <img src={it.url} alt="" className="mdr-thumb" />
        <div className="mdr-meta">
          <b className="mdr-name">{it.name}</b>
          <span className="mdr-size">{kb(it.before)} → <b>{kb(it.after)}</b>{saved > 0 && <> ({kb(saved)} of hidden data removed)</>}</span>
        </div>
        <button type="button" className="btn primary mdr-dl" onClick={() => save(it.blob, it.outName)} aria-label={`Download clean copy of ${it.name}`}>Download</button>
      </div>

      {f.gps && (
        <div className="tk-alert danger mdr-gps" role="alert">
          <span aria-hidden="true">📍</span>
          <span><b>This photo shows where it was taken: {coord(f.gps.lat)}, {coord(f.gps.lon)}.</b> Anyone you send the original to can see this location. The clean copy doesn't include it.</span>
        </div>
      )}
      {facts.length > 0 ? (
        <dl className="mdr-facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      ) : !f.gps && <p className="hint">No location, camera or date found{it.removed.length ? ", but other hidden data was removed" : ""}.</p>}
      <p className="mdr-done">
        <span className="mdr-tick" aria-hidden="true">✓</span>
        {it.removed.length ? <>Removed: {[...new Set(it.removed.map((r) => r.name))].join(", ")}.</> : "Nothing to remove, this photo was already clean."}
        {it.orientation !== 1 && " Kept only the rotation setting, so it stays the right way up."}
      </p>
    </div>
  );
}
