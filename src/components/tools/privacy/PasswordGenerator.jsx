// Password generator (Veilmend): random passwords, or passphrases from the EFF large word list.
// Privacy rules: the result lives in React state only. It is never stored, logged, sent or put in the URL, and it is
// shown as plain text, not in a form field, so spellcheckers and writing assistants leave it alone.
import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Minus, OctagonAlert, Plus, RefreshCw, ShieldCheck } from "lucide-react";
import { Button, Select, SwitchRow } from "../../ui/index.js";
import { CopyButton } from "./shared/CopyButton.jsx";
import { LENGTH, LOOKALIKES, SEPARATORS, SETS, WORDS, makePassphrase, makePassword, passphraseBits, passwordBits, strength } from "../../../lib/privacy/passwords/generate.js";
import { loadWords } from "../../../lib/privacy/passwords/words.js";
import "../veilmend.css";
import "./password-generator.css";

/** @typedef {import("../../../lib/privacy/passwords/generate.js").PasswordOptions} PasswordOptions */
/** @typedef {import("../../../lib/privacy/passwords/generate.js").PassphraseOptions} PassphraseOptions */
/** @typedef {import("../../../lib/privacy/passwords/generate.js").SetName} SetName */

/** @type {PasswordOptions} */
const PASSWORD = { length: LENGTH.start, sets: ["upper", "lower", "digits", "symbols"], noLookalikes: false };
/** @type {PassphraseOptions} */
const PHRASE = { words: WORDS.start, separator: "-", capitals: false, number: false };
/** @type {[SetName, string, string][]} */
const SET_ROWS = [["upper", "Capital letters", "A to Z"], ["lower", "Small letters", "a to z"], ["digits", "Numbers", "0 to 9"], ["symbols", "Symbols", SETS.symbols]];

/** Letters, digits and symbols in different colours, so 0 and O are easier to tell apart. Copies as plain text. */
function Coloured({ text }) {
  return (text.match(/\d+|[A-Za-z]+|[^A-Za-z\d]+/g) || []).map((run, i) =>
    <span key={i} className={/\d/.test(run) ? "is-digit" : /[A-Za-z]/.test(run) ? undefined : "is-symbol"}>{run}</span>);
}

/** Slider with minus and plus buttons for exact steps. */
function Amount({ label, unit, value, min, max, onChange }) {
  const id = useId();
  return (
    <div className="pgx-amount">
      <label htmlFor={id}>{label}</label>
      <div className="pgx-step">
        <button type="button" className="wb-btn" aria-label={`Fewer ${unit}`} aria-disabled={value <= min} onClick={() => value > min && onChange(value - 1)}><Minus size={16} aria-hidden="true" /></button>
        <output htmlFor={id}>{value}</output>
        <button type="button" className="wb-btn" aria-label={`More ${unit}`} aria-disabled={value >= max} onClick={() => value < max && onChange(value + 1)}><Plus size={16} aria-hidden="true" /></button>
      </div>
      <input id={id} type="range" min={min} max={max} value={value} aria-valuetext={`${value} ${unit}`} style={{ "--v": `${((value - min) / (max - min)) * 100}%` }} onChange={(e) => onChange(+e.target.value)} />
    </div>
  );
}

export default function PasswordGenerator() {
  const uid = useId();
  const [mode, setMode] = useState(/** @type {"password"|"passphrase"} */ ("password"));
  const [pw, setPw] = useState(PASSWORD);
  const [phrase, setPhrase] = useState(PHRASE);
  const [password, setPassword] = useState(() => makePassword(PASSWORD));
  const [passphrase, setPassphrase] = useState("");
  const [made, setMade] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [lastSet, setLastSet] = useState(false);
  const words = useRef(/** @type {string[] | null} */ (null));
  const now = useRef({ pw, phrase }); // current settings, for the page cache and the word list arriving late

  const changePw = (patch) => { const o = now.current.pw = { ...now.current.pw, ...patch }; setPw(o); setLastSet(false); setPassword(makePassword(o)); };
  const changePhrase = (patch) => { const o = now.current.phrase = { ...now.current.phrase, ...patch }; setPhrase(o); if (words.current) setPassphrase(makePassphrase(o, words.current)); };

  const openPhrase = async () => {
    setMode("passphrase"); setMade(0); setLoadError(false);
    if (words.current) return;
    try {
      words.current = await loadWords();
      setPassphrase(makePassphrase(now.current.phrase, words.current));
    } catch { setLoadError(true); }
  };
  const again = () => {
    setMade((n) => n + 1);
    if (mode === "password") changePw({}); else changePhrase({});
  };
  const toggleSet = (name) => {
    const has = pw.sets.includes(name);
    if (has && pw.sets.length === 1) return setLastSet(true);
    changePw({ sets: has ? pw.sets.filter((s) => s !== name) : [...pw.sets, name] });
  };

  // Leaving the page clears the result before the browser can keep a copy of the page. Coming back makes a new one.
  useEffect(() => {
    const clear = () => flushSync(() => { setPassword(""); setPassphrase(""); });
    const fresh = (e) => {
      if (!e.persisted) return;
      setPassword(makePassword(now.current.pw));
      if (words.current) setPassphrase(makePassphrase(now.current.phrase, words.current));
    };
    addEventListener("pagehide", clear); addEventListener("pageshow", fresh);
    return () => { removeEventListener("pagehide", clear); removeEventListener("pageshow", fresh); };
  }, []);

  const isPw = mode === "password", noun = isPw ? "password" : "passphrase", secret = isPw ? password : passphrase;
  const bits = Math.floor(isPw ? passwordBits(pw) : passphraseBits(phrase)), s = strength(bits);

  return (
    <div className="pgx vmx tk">
      <section className="pgx-out tk-card wb-panel lift" aria-labelledby={`${uid}-out`}>
        <div className="pgx-modes wb-seg" role="group" aria-label="What to make">
          <button type="button" aria-pressed={isPw} onClick={() => { setMode("password"); setMade(0); }}>Password</button>
          <button type="button" aria-pressed={!isPw} onClick={openPhrase}>Passphrase</button>
        </div>
        <h2 id={`${uid}-out`} className="ui-sr-only">Your {noun}</h2>
        {!isPw && loadError ? (
          <p className="tk-alert danger" role="alert"><OctagonAlert size={18} aria-hidden="true" /><span><b>The word list didn't load.</b> Check your connection, then <button type="button" className="linkish" onClick={openPhrase}>try again</button>. If it still fails, reload the page.</span></p>
        ) : (
          <div className={`pgx-secret${secret.length > 60 ? " is-long" : ""}`} role="group" aria-label={`Your ${noun}`} tabIndex={0} translate="no" spellCheck={false}
            onFocus={(e) => { if (e.currentTarget.firstElementChild) getSelection()?.selectAllChildren(e.currentTarget.firstElementChild); }}>
            {/* One inner block, so the coloured runs flow and copy as a single line. */}
            <p>{secret ? <Coloured text={secret} /> : <span className="pgx-wait">{isPw ? "" : "Loading the word list…"}</span>}</p>
          </div>
        )}
        <div className="pgx-acts">
          <CopyButton key={mode} variant="primary" value={() => secret} label={`Copy ${noun}`} disabled={!secret} />
          <Button onClick={again} disabled={!secret}><RefreshCw size={16} aria-hidden="true" />Make another</Button>
          <p className="ui-sr-only" role="status">{made ? `New ${noun} made.${made % 2 ? "" : "\u00a0"}` : ""}</p>
        </div>
        <div className={`pgx-strength l${s.level}`}>
          <span className="pgx-bars" aria-hidden="true">{[1, 2, 3, 4].map((n) => <i key={n} className={n <= s.level ? "on" : undefined} />)}</span>
          <p role="status"><b>{s.name}, {bits} bits.</b> {s.advice}</p>
          <p className="pgx-fine">These settings can make about 2<sup>{bits}</sup> different {noun}s, all equally likely. That only describes a {noun} made here. If you change it yourself, the figure no longer applies.</p>
        </div>
      </section>

      <section className="pgx-opts tk-card wb-panel" aria-labelledby={`${uid}-opts`}>
        <h2 id={`${uid}-opts`}>Settings</h2>
        {isPw ? (
          <>
            <Amount label="Length" unit="characters" value={pw.length} min={LENGTH.min} max={LENGTH.max} onChange={(length) => changePw({ length })} />
            <fieldset className="pgx-sets">
              <legend>Use these characters</legend>
              {SET_ROWS.map(([name, label, sample]) => (
                <label key={name}>
                  <input type="checkbox" className="tk-check" checked={pw.sets.includes(name)} onChange={() => toggleSet(name)} />
                  <span>{label}<small translate="no">{sample}</small></span>
                </label>
              ))}
            </fieldset>
            {lastSet && <p className="pgx-warn" role="alert">Keep at least one kind of character.</p>}
            <SwitchRow checked={!!pw.noLookalikes} onChange={(noLookalikes) => changePw({ noLookalikes })} hint={<>Leaves out <span className="pgx-chars" translate="no">{[...LOOKALIKES].join(" ")}</span></>}>Skip lookalikes</SwitchRow>
            <p className="pgx-fine">You get at least one of each kind you tick. If a site refuses a symbol, untick Symbols and add a few characters.</p>
          </>
        ) : (
          <>
            <Amount label="Words" unit="words" value={phrase.words} min={WORDS.min} max={WORDS.max} onChange={(n) => changePhrase({ words: n })} />
            <div className="pgx-sep">
              <span aria-hidden="true">Between words</span>
              <Select label="Between words" value={phrase.separator} onChange={(separator) => changePhrase({ separator })} options={SEPARATORS} />
            </div>
            <SwitchRow checked={!!phrase.capitals} onChange={(capitals) => changePhrase({ capitals })} hint="For sites that ask for one. Adds no strength">Start each word with a capital</SwitchRow>
            <SwitchRow checked={!!phrase.number} onChange={(number) => changePhrase({ number })} hint="One digit after one of the words">Add a number</SwitchRow>
            <p className="pgx-fine">Words come from the <a href="https://www.eff.org/dice" rel="noopener">EFF large word list</a> by the Electronic Frontier Foundation, <a href="https://creativecommons.org/licenses/by/4.0/" rel="noopener">CC BY 4.0</a>. We removed the dice numbers.</p>
          </>
        )}
      </section>

      <p className="pgx-note"><ShieldCheck size={18} aria-hidden="true" /><span><b>Save it before you leave.</b> We don't keep a copy, so close the page and it's gone. After you copy it, other apps, clipboard history and linked devices may be able to read it. This page can't clear your clipboard. Copy something else once you've pasted it.</span></p>
    </div>
  );
}
