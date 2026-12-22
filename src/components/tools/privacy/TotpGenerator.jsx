// 2FA code generator (Veilmend): time-based codes from a setup key, an otpauth:// link or a picture of the QR code.
// For testing and recovery. The key lives in memory only, is hidden by default and is cleared when the page closes.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Eye, EyeOff, OctagonAlert, QrCode, X } from "lucide-react";
import { Button } from "../../ui/Button.jsx";
import { Progress } from "../Progress.jsx";
import { useFileDrop } from "../pdf/useFileDrop.js";
import { CopyButton } from "./shared/CopyButton.jsx";
import { checkFile, explainDecodeError, IMAGE_ACCEPT } from "../../../lib/image/errors.js";
import { ALGORITHMS, codeFor, DEFAULTS, importKey, parseSetup, PERIOD_MAX, PERIOD_MIN, SetupError, timeStep } from "../../../lib/privacy/totp/totp.js";
import "../veilmend.css";
import "./2fa-code-generator.css";

const ERRORS = {
  chars: "Setup keys use only the letters A to Z and the numbers 2 to 7. Check for a 0 that should be an O, a 1 that should be an I or L, or an 8 that should be a B.",
  hotp: "This is a counter-based (HOTP) key. Its codes change each time one is used, not with the clock, so this tool can't make them.",
  migration: "This is a Google Authenticator export code, which can hold several accounts at once. This tool reads one account's setup key. Import the code into an authenticator app instead.",
  link: "This setup link is incomplete. It should start with otpauth://totp/.",
  type: "This link isn't a time-based setup link. It should start with otpauth://totp/.",
  nokey: "This setup link has no key in it.",
  algorithm: "This link asks for a hash this tool doesn't have. It works with SHA-1, SHA-256 and SHA-512.",
  digits: "This link asks for a code length this tool doesn't make. It makes codes with 6 or 8 digits.",
  period: `This link asks for a period outside ${PERIOD_MIN} to ${PERIOD_MAX} seconds.`,
};
const NOT_LINK = "This isn't a setup key or a setup link. A setup link starts with otpauth://totp/.";
const split = (code) => [code.slice(0, code.length / 2), code.slice(code.length / 2)];

function parse(text) {
  if (!text.trim()) return {};
  try { return { setup: parseSetup(text) }; }
  catch (e) {
    const code = e instanceof SetupError ? e.code : "link";
    if (code === "short") return {}; // still typing
    return { error: code === "link" && !/^\s*otpauth:/i.test(text) ? NOT_LINK : ERRORS[code] };
  }
}

/** The code for now and the one after it. Only recalculated when the step or the key changes. */
function useCodes(bytes, { algorithm, digits, period }) {
  const [now, setNow] = useState(Date.now);
  const [held, setHeld] = useState(/** @type {{ bytes: Uint8Array, algorithm: string, key: CryptoKey }|null} */ (null));
  const [made, setMade] = useState(/** @type {{ key: CryptoKey, step: number, digits: number, list: string[] }|null} */ (null));
  const { step, left } = timeStep(now, period || 1);
  const active = !!bytes && !!period;

  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    tick();
    const t = setInterval(tick, 250);
    return () => clearInterval(t);
  }, [active]);
  // Both effects also run with no key, which drops the old key and codes from memory.
  useEffect(() => {
    let live = true;
    (bytes ? importKey(bytes, algorithm) : Promise.resolve(null)).then((key) => { if (live) setHeld(key && { bytes, algorithm, key }); }, () => {});
    return () => { live = false; };
  }, [bytes, algorithm]);
  const key = active && held?.bytes === bytes && held.algorithm === algorithm ? held.key : null;
  useEffect(() => {
    let live = true;
    (key ? Promise.all([codeFor(key, step, digits), codeFor(key, step + 1, digits)]) : Promise.resolve(null))
      .then((list) => { if (live) setMade(list && { key, step, digits, list }); }, () => {});
    return () => { live = false; };
  }, [key, step, digits]);

  const fresh = key && made?.key === key && made.step === step && made.digits === digits;
  return { codes: fresh ? made.list : null, left, now };
}

export default function TotpGenerator() {
  const uid = useId();
  const file = useRef(/** @type {HTMLInputElement|null} */ (null));
  const reading = useRef(0);
  const [text, setText] = useState("");
  const [show, setShow] = useState(false);
  const [algorithm, setAlgorithm] = useState(DEFAULTS.algorithm);
  const [digits, setDigits] = useState(DEFAULTS.digits);
  const [periodText, setPeriodText] = useState(String(DEFAULTS.period));
  const [fromLink, setFromLink] = useState(false);
  const [picError, setPicError] = useState("");
  const [busy, setBusy] = useState(false);

  const { setup, error } = useMemo(() => parse(text), [text]);
  const n = /^\s*\d{1,4}\s*$/.test(periodText) ? Number(periodText) : 0;
  const period = n >= PERIOD_MIN && n <= PERIOD_MAX ? n : 0;
  const { codes, left, now } = useCodes(setup?.bytes, { algorithm, digits, period });

  const settings = (s) => { setAlgorithm(s.algorithm); setDigits(s.digits); setPeriodText(String(s.period)); };
  const change = (value) => {
    setText(value); setPicError("");
    const s = parse(value).setup?.settings;
    if (s) { settings(s); setFromLink(true); }
    else if (fromLink) { settings(DEFAULTS); setFromLink(false); } // a link's settings don't belong to the next key
  };
  const clear = () => {
    reading.current++;
    setText(""); setShow(false); settings(DEFAULTS); setFromLink(false); setPicError(""); setBusy(false);
  };
  useEffect(() => {
    const hide = () => flushSync(clear);
    addEventListener("pagehide", hide);
    return () => removeEventListener("pagehide", hide);
  }, []);

  const readPicture = async (f) => {
    if (!f) return;
    const bad = checkFile(f);
    if (bad) return setPicError(bad);
    const id = ++reading.current;
    setPicError(""); setBusy(true);
    let message = "", found = "";
    try {
      const { readCodesFromFile } = await import("../../../lib/privacy/codes.js");
      const all = (await readCodesFromFile(f, { qrOnly: true })).map((c) => c.text.trim());
      const links = [...new Set(all.filter((t) => /^otpauth(-migration)?:/i.test(t)))];
      if (links.length > 1) message = "This picture has more than one setup code. Crop it to the one you need.";
      else if (links.length) found = links[0];
      else message = all.length ? "The QR code in this picture isn't a two-step login setup code." : "No QR code found in this picture. Try a sharper or closer one.";
    } catch (e) { message = explainDecodeError(e, f); }
    if (id !== reading.current) return;
    setBusy(false);
    if (found) { setShow(false); change(found); } else setPicError(message);
  };
  const drag = useFileDrop(readPicture);
  const problem = picError || error;
  const who = [setup?.issuer, setup?.account].filter(Boolean).join(" · ");

  return (
    <div className={`tgx vmx tk${drag ? " drag" : ""}`}>
      <p className="vm-review" role="note"><span><b>For testing and recovery.</b> For daily use, choose a proper authenticator app. Keeping your password and your codes in the same place weakens two-step login.</span></p>

      <div className="tgx-grid">
        <section className="wb-panel tgx-card" aria-labelledby={`${uid}-s`}>
          <header>
            <h2 id={`${uid}-s`}>Setup key</h2>
            {(text || problem) && <Button size="sm" variant="ghost" onClick={clear}><X size={15} aria-hidden="true" />Clear</Button>}
          </header>
          <div>
            <label htmlFor={`${uid}-k`}>Setup key or otpauth:// link</label>
            <div className="tgx-key">
              <input id={`${uid}-k`} type={show ? "text" : "password"} value={text} onChange={(e) => change(e.target.value)} spellCheck={false} autoComplete="off" autoCapitalize="none" autoCorrect="off" translate="no"
                data-1p-ignore="" data-lpignore="true" data-bwignore="true" aria-invalid={!!error} aria-describedby={`${uid}-kh`}
                onPaste={(e) => { const f = [...e.clipboardData.files].find((x) => x.type.startsWith("image/")); if (f) { e.preventDefault(); readPicture(f); } }} />
              <button type="button" className="wb-btn" onClick={() => setShow((s) => !s)} aria-pressed={show} aria-label="Show setup key">{show ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}</button>
            </div>
            <span className="hint" id={`${uid}-kh`}>The site shows it when you turn on two-step login, often as "can't scan the code?".</span>
          </div>
          <div className="tgx-acts">
            <Button onClick={() => file.current?.click()} disabled={busy}><QrCode size={17} aria-hidden="true" />Open a QR code picture</Button>
            <input ref={file} type="file" accept={IMAGE_ACCEPT} hidden onChange={(e) => { readPicture(e.target.files?.[0]); e.target.value = ""; }} />
          </div>
          {busy && <Progress label="Reading the picture" />}
          {problem && <p className="tk-alert danger" role="alert"><OctagonAlert size={18} aria-hidden="true" /><span><b>Can't use that.</b> {problem}</span></p>}

          <fieldset className="tgx-set">
            <legend>Settings <span>Leave these alone unless the site says otherwise.</span></legend>
            <div role="group" aria-labelledby={`${uid}-d`}>
              <span className="tgx-l" id={`${uid}-d`}>Digits</span>
              <div className="wb-seg tgx-seg">{[6, 8].map((d) => <button key={d} type="button" aria-pressed={digits === d} aria-label={`${d} digits`} onClick={() => setDigits(d)}>{d}</button>)}</div>
            </div>
            <div>
              <label htmlFor={`${uid}-a`}>Hash</label>
              <select id={`${uid}-a`} value={algorithm} onChange={(e) => setAlgorithm(e.target.value)} autoComplete="off">{ALGORITHMS.map((a) => <option key={a}>{a}</option>)}</select>
            </div>
            <div>
              <label htmlFor={`${uid}-p`}>Seconds<span className="ui-sr-only"> per code</span></label>
              <input id={`${uid}-p`} type="text" inputMode="numeric" autoComplete="off" value={periodText} onChange={(e) => setPeriodText(e.target.value)} aria-invalid={!period} aria-describedby={period ? undefined : `${uid}-pe`} />
            </div>
            {!period && <p className="hint warn" id={`${uid}-pe`} role="alert">Use a whole number from {PERIOD_MIN} to {PERIOD_MAX}. Most sites use 30.</p>}
          </fieldset>
        </section>

        <section className="wb-panel lift tgx-card tgx-out" aria-labelledby={`${uid}-c`}>
          <h2 id={`${uid}-c`}>Code</h2>
          {codes ? (
            <>
              {who && <p className="tgx-who"><bdi>{who}</bdi></p>}
              <p className={`tgx-code${digits === 8 ? " long" : ""}`} translate="no" data-testid="code">{split(codes[0]).map((p, i) => <span key={i}>{p}</span>)}</p>
              <div className="tgx-bar" aria-hidden="true"><i style={{ transform: `scaleX(${Math.min(1, left / period)})` }} /></div>
              <p className="tgx-left">Changes in <b>{Math.ceil(left)} second{Math.ceil(left) === 1 ? "" : "s"}</b></p>
              <div className="tgx-acts"><CopyButton variant="primary" value={codes[0]} label="Copy code" /></div>
              <p className="tgx-next">Next code <code translate="no" data-testid="next">{split(codes[1]).map((p, i) => <span key={i}>{p}</span>)}</code></p>
              {setup?.odd && <p className="tk-alert warn"><OctagonAlert size={18} aria-hidden="true" /><span><b>Check the key.</b> It has an unusual length, so a character may be missing.</span></p>}
            </>
          ) : <p className="tgx-empty">{setup && period ? "Working it out…" : setup ? "Fix the seconds per code to see the code." : "Your code appears here once you add a setup key."}</p>}
          <p className="ui-sr-only" role="status">{codes ? "Code ready" : ""}</p>
          <p className="hint">The code depends on the time. Your device's clock {codes ? <>says <b>{new Date(now).toLocaleTimeString("en-GB")}</b>. If it's wrong, the code will be too.</> : "must be right, or the code won't work."}</p>
          <p className="hint">Your key is kept in memory only and is cleared when you close or leave this page.</p>
        </section>
      </div>
    </div>
  );
}
