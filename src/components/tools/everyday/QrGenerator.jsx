// QR code generator. Live preview as you type, PNG and SVG download. All in the browser: nothing is sent anywhere,
// the logo is read locally as a data: URL and embedded, and nothing is saved between visits.
import { useId, useMemo, useState } from "react";
import { Button } from "../../ui/Button.jsx";
import { Progress, Saved } from "../Progress.jsx";
import { Select } from "../../ui/Select.jsx";
import { Slider } from "../../ui/Slider.jsx";
import { SwitchRow } from "../../ui/Switch.jsx";
import { buildPayload, makeMatrix, qrGeometry, scanWarnings, toSvg } from "../../../lib/qr/qr.js";

const TYPES = [
  ["url", "Link"], ["text", "Text"], ["wifi", "Wi-Fi"], ["email", "Email"], ["phone", "Phone"], ["sms", "SMS"], ["vcard", "Contact"],
];
const FIELDS = {
  url: [["url", "Web address", "url", "https://example.com"]],
  text: [["text", "Text", "textarea", "Anything you like"]],
  wifi: [["ssid", "Network name (SSID)", "text", "MyHomeWiFi"], ["security", "Security", "select"], ["password", "Password", "password", ""], ["hidden", "Hidden network", "checkbox"]],
  email: [["to", "Email address", "email", "name@example.com"], ["subject", "Subject (optional)", "text", ""], ["body", "Message (optional)", "textarea", ""]],
  phone: [["phone", "Phone number", "tel", "+44 7700 900123"]],
  sms: [["phone", "Phone number", "tel", "+44 7700 900123"], ["message", "Message (optional)", "textarea", ""]],
  vcard: [["firstName", "First name", "text", ""], ["lastName", "Last name", "text", ""], ["org", "Company (optional)", "text", ""], ["title", "Job title (optional)", "text", ""], ["phone", "Phone (optional)", "tel", ""], ["email", "Email (optional)", "email", ""], ["website", "Website (optional)", "url", ""], ["address", "Address (optional)", "text", ""]],
};
const SIZES = [256, 512, 1024, 2048];

const loadImg = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
function save(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  dispatchEvent(new CustomEvent("tool:done", { detail: { file: name } }));
}

export default function QrGenerator() {
  const uid = useId();
  const [type, setType] = useState("url");
  const [vals, setVals] = useState({ security: "WPA" });
  const [fg, setFg] = useState("#14160f");
  const [bg, setBg] = useState("#ffffff");
  const [px, setPx] = useState(1024);
  const [margin, setMargin] = useState(4);
  const [style, setStyle] = useState("square");
  const [logo, setLogo] = useState(null); // data: URL
  const [logoScale, setLogoScale] = useState(0.22);
  const [busy, setBusy] = useState(false);

  const payload = buildPayload(type, vals);
  const ec = logo ? "H" : "M";
  const { geo, err } = useMemo(() => {
    if (!payload) return { geo: null, err: "" };
    try { return { geo: qrGeometry(makeMatrix(payload, ec), { margin, style, logoScale: logo ? logoScale : 0 }), err: "" }; }
    catch (e) { return { geo: null, err: e.message }; }
  }, [payload, ec, margin, style, logo, logoScale]);
  const svg = geo ? toSvg(geo, { fg, bg, px, logo }) : "";
  const previewSrc = useMemo(() => (svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : ""), [svg]);
  const warnings = scanWarnings({ fg, bg, margin, logoScale, hasLogo: !!logo });
  const base = `qr-${type}`;

  // Switching Wi-Fi to an open network also drops the password, so it can't end up in the code.
  const set = (k, v) => setVals((s) => ({ ...s, [k]: v, ...(k === "security" && v === "nopass" ? { password: "" } : {}) }));

  async function onLogo(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!f.type.startsWith("image/")) return;
    const r = new FileReader();
    r.onload = () => setLogo(String(r.result));
    r.readAsDataURL(f);
  }

  async function downloadPng() {
    if (!geo) return;
    setBusy(true);
    try {
      const c = document.createElement("canvas");
      c.width = c.height = px;
      const ctx = c.getContext("2d");
      const k = px / geo.total;
      ctx.fillStyle = bg; ctx.fillRect(0, 0, px, px);
      ctx.save(); ctx.scale(k, k); ctx.fillStyle = fg; ctx.fill(new Path2D(geo.d)); ctx.restore();
      if (logo && geo.logo) {
        const b = geo.logo, img = await loadImg(logo);
        ctx.fillStyle = bg;
        ctx.beginPath(); ctx.roundRect((b.x - b.pad + 0.25) * k, (b.y - b.pad + 0.25) * k, (b.size + b.pad * 2 - 0.5) * k, (b.size + b.pad * 2 - 0.5) * k, k); ctx.fill();
        const s = Math.min((b.size * k) / img.width, (b.size * k) / img.height);
        const w = img.width * s, h = img.height * s;
        ctx.drawImage(img, b.x * k + (b.size * k - w) / 2, b.y * k + (b.size * k - h) / 2, w, h);
      }
      const blob = await new Promise((res) => c.toBlob(res, "image/png"));
      save(blob, `${base}.png`);
    } finally { setBusy(false); }
  }
  const downloadSvg = () => svg && save(new Blob([svg], { type: "image/svg+xml" }), `${base}.svg`);

  return (
    <div className="tk qrg">
      <div className="qrg-form tk-card">
        <fieldset className="qrg-types">
          <legend className="label">What's it for?</legend>
          <div className="qrg-chips wb-seg">
            {TYPES.map(([k, l]) => (
              <label key={k} className={type === k ? "on" : ""}>
                <input type="radio" name={`${uid}-type`} value={k} checked={type === k} onChange={() => setType(k)} />{l}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="qrg-fields">
          {FIELDS[type].map(([k, label, kind, ph]) => {
            const id = `${uid}-${k}`;
            if (kind === "checkbox") return <div key={k} className="qrg-check"><SwitchRow checked={!!vals[k]} onChange={(v) => set(k, v)}>{label}</SwitchRow></div>;
            return (
              <div key={k} className={kind === "textarea" || FIELDS[type].length === 1 ? "wide" : ""}>
                {kind === "select" ? <span className="label">{label}</span> : <label className="label" htmlFor={id}>{label}</label>}
                {kind === "textarea" ? <textarea id={id} rows={3} value={vals[k] || ""} placeholder={ph} onChange={(e) => set(k, e.target.value)} />
                  : kind === "select" ? (
                    <Select label={label} value={vals[k] || "WPA"} onChange={(v) => set(k, v)} options={[{ value: "WPA", label: "WPA / WPA2 / WPA3" }, { value: "WEP", label: "WEP (old)" }, { value: "nopass", label: "None (open network)" }]} />
                  ) : <input id={id} type={kind} value={vals[k] || ""} placeholder={ph} autoComplete="off" disabled={k === "password" && vals.security === "nopass"} onChange={(e) => set(k, e.target.value)} />}
              </div>
            );
          })}
        </div>

        <h2 className="qrg-h">Style</h2>
        <div className="qrg-opts">
          <div><label className="label" htmlFor={`${uid}-fg`}>Code colour</label><span className="qrg-color"><input id={`${uid}-fg`} type="color" className="wb-swatch" value={fg} onChange={(e) => setFg(e.target.value)} /><code>{fg}</code></span></div>
          <div><label className="label" htmlFor={`${uid}-bg`}>Background</label><span className="qrg-color"><input id={`${uid}-bg`} type="color" className="wb-swatch" value={bg} onChange={(e) => setBg(e.target.value)} /><code>{bg}</code></span></div>
          <div>
            <span className="label">Shape</span>
            <div className="qrg-seg wb-seg" role="radiogroup" aria-label="Shape">
              {[["square", "Square"], ["rounded", "Rounded"], ["dots", "Dots"]].map(([v, l]) => (
                <button key={v} type="button" role="radio" aria-checked={style === v} className={style === v ? "on" : ""} onClick={() => setStyle(v)}>{l}</button>
              ))}
            </div>
          </div>
          <div>
            <span className="label">Download size</span>
            <Select label="Download size" value={String(px)} onChange={(v) => setPx(+v)} options={SIZES.map((n) => ({ value: String(n), label: `${n} × ${n} px` }))} />
          </div>
          <div>
            <span className="label">Margin: {margin}</span>
            <Slider label="Margin" value={margin} min={0} max={10} step={1} onChange={setMargin} />
          </div>
          <div>
            <span className="label">Logo (optional)</span>
            {logo ? (
              <span className="qrg-logo"><img src={logo} alt="Your logo" /><button type="button" className="linkish" onClick={() => setLogo(null)}>Remove</button></span>
            ) : (
              <label className="qrg-file wb-drop"><input type="file" accept="image/*" onChange={onLogo} /> Add a logo</label>
            )}
          </div>
          {logo && (
            <div className="wide">
              <span className="label">Logo size: {Math.round(logoScale * 100)}% of the width</span>
              <Slider label="Logo size" value={logoScale} min={0.1} max={0.35} step={0.01} onChange={setLogoScale} />
              <small className="hint">With a logo, error correction is set to High so the code still scans with part of it covered.</small>
            </div>
          )}
        </div>
      </div>

      <div className="qrg-out tk-card wb-panel lift">
        <div className="qrg-preview" style={{ background: bg }}>
          {previewSrc ? <img src={previewSrc} alt="QR code preview" /> : <p className="hint">{err || "Fill in the details and your QR code appears here."}</p>}
        </div>
        {err && <div className="tk-alert danger" role="alert">{err}</div>}
        {warnings.map((w, i) => <div key={i} className={`tk-alert ${w.level}`} role={w.level === "danger" ? "alert" : undefined}>{w.text}</div>)}
        <div className="qrg-dl">
          <button type="button" className="btn primary" disabled={!geo || busy} onClick={downloadPng}>Download PNG</button>
          <Button variant="outline" disabled={!geo} onClick={downloadSvg}>Download SVG</Button>
        </div>
        {busy && <Progress label="Making the picture" />}
        <Saved busy={busy} />
        <small className="hint">Error correction: {ec === "H" ? "High (logo)" : "Medium"}. Always test with your phone before printing.</small>
      </div>
    </div>
  );
}
