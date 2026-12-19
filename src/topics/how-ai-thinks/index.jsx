import { Play, Bird, Blocks, Brain, Camera, Cat, Check, CircleCheck, CircleX, Crown, Dice5, Flashlight, Gift, Hand, Hash, Link as LinkIcon, Map as MapIcon, MessageCircleQuestion, Moon, Palette, Pencil, Shield, SlidersHorizontal, Smartphone, Smile, Sparkles, Target, VenetianMask, Volume2, VolumeX, Zap } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ATTN_GUESS, COMMON, DISTRICTS, LEVELS, LIAR, MAP_GUESS, NEXT_ROUNDS, SCORE_KEYS, SENTENCE, SENTENCE_TOKENS,
  SUBJECTS, TEMP_GUESS, TEMP_LOGITS, TOKEN_GUESS, WORDS,
} from "./data";
import { renderScoreCard } from "./shareCard";
import TopicOutro from "../../components/TopicOutro.jsx";
import "./styles.css";

const SLUG = "how-ai-thinks";
const TITLE = "How Does AI Actually Think?";
const STORE = "how-ai-thinks:v2";
const pct = (p) => (p < 0.01 ? "<1%" : `${Math.round(p * 100)}%`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- rewards ---------- */
function confetti() {
  if (typeof window === "undefined" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const box = document.createElement("div");
  box.className = "think-confetti";
  const colors = ["#CBF53D", "#7FB7A4", "#E8B04B", "#C9B6F2", "#F4A3A3", "#9FD0F0"];
  for (let i = 0; i < 44; i++) {
    const s = document.createElement("i");
    s.style.left = `${Math.random() * 100}%`;
    s.style.background = colors[i % colors.length];
    s.style.setProperty("--dx", `${(Math.random() - 0.5) * 200}px`);
    s.style.setProperty("--r", `${Math.random() * 720 - 360}deg`);
    s.style.animationDelay = `${Math.random() * 0.25}s`;
    box.appendChild(s);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 2200);
}
function chime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [660, 880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.value = f;
      const t = ctx.currentTime + i * 0.09;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.4);
    });
    setTimeout(() => ctx.close(), 900);
  } catch { /* no audio */ }
}

/* ---------- shared bits ---------- */
function Bars({ options, highlight, note = true }) {
  const max = Math.max(...options.map((o) => o[1]));
  return (
    <div className="bars-wrap">
      <div className="bars">
        {options.map(([w, p], i) => (
          <div key={w} className={`bar ${highlight === w ? "me" : ""} ${i === 0 ? "top" : ""}`} style={{ "--d": `${i * 70}ms` }}>
            <span className="bar-w">{w}</span>
            <span className="bar-track"><i style={{ width: `${Math.max(1.5, (p / max) * 100)}%` }} /></span>
            <span className="bar-p">{pct(p)}</span>
          </div>
        ))}
      </div>
      {note && <p className="illus">Illustrative numbers, not from a real model.</p>}
    </div>
  );
}

function Quiz({ q, options, answer, picked, onPick }) {
  return (
    <div className="quiz">
      <p className="quiz-q"><MessageCircleQuestion size={18} aria-hidden="true" className="ic" /> {q}</p>
      <div className="chips">
        {options.map((o) => (
          <button key={o} disabled={!!picked}
            className={picked ? (o === answer ? "right" : o === picked ? "wrong" : "dim") : ""}
            onClick={() => onPick(o)}>{o}</button>
        ))}
      </div>
      {picked && <p className="quiz-res">{picked === answer ? <><CircleCheck size={18} aria-hidden="true" className="ic ok" /> Spot on. +1</> : <><CircleX size={18} aria-hidden="true" className="ic no" /> Nope, it's “{answer}”.</>}</p>}
    </div>
  );
}

// Local quiz state + record the first answer into the global score.
function useQuiz(key, answer, record) {
  const [picked, setPicked] = useState(null);
  const pick = (o) => { if (picked) return; setPicked(o); record(key, o === answer); };
  return [picked, pick];
}

/* ---------- Level 1: next word ---------- */
function NextWord({ record, onDone }) {
  const [round, setRound] = useState(0);
  const [pick, setPick] = useState(null);
  const r = NEXT_ROUNDS[round];
  const top = r.options[0][0];
  const choose = (w) => { if (pick) return; setPick(w); record(r.key, w === top); };
  const next = () => { if (round + 1 < NEXT_ROUNDS.length) { setRound(round + 1); setPick(null); } else onDone(); };
  return (
    <>
      <div className="round-dots">{NEXT_ROUNDS.map((x, i) => <i key={x.key} className={i < round || (i === round && pick) ? "on" : ""} />)}<span>Round {round + 1}/3</span></div>
      <p className="ask">You're the AI. Pick the word you think it would pick.</p>
      <div className="sentence">{r.prompt} <span className="blank">{pick || "____"}</span></div>
      {!pick ? (
        <div className="chips">{[...r.options].sort((a, b) => a[0].localeCompare(b[0])).map(([w]) => <button key={w} onClick={() => choose(w)}>{w}</button>)}</div>
      ) : (
        <>
          <p className="verdict-line">{pick === top ? <><Target size={18} aria-hidden="true" className="ic ok" /> Same as the AI! +1</> : `The AI's top pick: “${top}”.`}</p>
          <Bars options={r.options} highlight={pick} />
          <p className="callout">{r.note}</p>
          <button className="btn primary go" onClick={next}>{round + 1 < NEXT_ROUNDS.length ? "Next round →" : "Finish level →"}</button>
        </>
      )}
    </>
  );
}

/* ---------- Level 2: tokens ---------- */
function tokenize(text) {
  const out = [];
  for (const m of text.matchAll(/\s*[A-Za-z]+|\s*\d|\s*[^\sA-Za-z\d]/g)) {
    const raw = m[0], word = raw.trim();
    if (COMMON.has(word.toLowerCase()) || word.length <= 3 || !/[A-Za-z]/.test(word)) { out.push(raw); continue; }
    const lead = raw.slice(0, raw.length - word.length);
    let i = 0, first = true;
    while (i < word.length) {
      const n = word.length - i <= 4 ? word.length - i : (i + word.length) % 2 ? 3 : 4;
      out.push((first ? lead : "") + word.slice(i, i + n)); i += n; first = false;
    }
  }
  return out;
}
const tokId = (t) => { let h = 7; for (const c of t) h = (h * 31 + c.charCodeAt(0)) % 50000; return h; };
const Bricks = ({ toks, ids }) => (
  <div className="toks">{toks.map((t, i) => <span key={`${i}${t}`} className={`tok c${tokId(t) % 6}`} style={{ "--d": `${i * 60}ms` }}>{ids ? tokId(t) : t.replace(/ /g, "·")}</span>)}</div>
);
function Tokens({ record, onDone }) {
  const [picked, pick] = useQuiz(TOKEN_GUESS.key, TOKEN_GUESS.answer, record);
  const [name, setName] = useState("");
  const [ids, setIds] = useState(false);
  const toks = useMemo(() => tokenize(name), [name]);
  const straw = name.trim().toLowerCase() === "strawberry";
  return (
    <>
      <div className="sentence">{SENTENCE} ____</div>
      <Quiz q={`How many bricks is “${SENTENCE}”?`} options={TOKEN_GUESS.options} answer={TOKEN_GUESS.answer} picked={picked} onPick={pick} />
      {picked && (
        <>
          <Bricks toks={SENTENCE_TOKENS} ids={ids} />
          <p className="muted small">18 letters, but just 5 bricks. Common words are one brick each. The · is a space.</p>
          <div className="try">
            <label htmlFor="tok-name"><Pencil size={16} aria-hidden="true" className="ic" /> Now type your name. How many bricks are you?</label>
            <input id="tok-name" className="tok-in" value={name} maxLength={60} placeholder="Your name…" autoComplete="off" onChange={(e) => setName(e.target.value)} />
            {name && <><Bricks toks={toks} ids={ids} /><p className="muted small"><b>{toks.length} brick{toks.length === 1 ? "" : "s"}</b>{toks.length > 2 ? ". Rare names get chopped into pieces." : ". A popular one!"}</p></>}
            <div className="row">
              <button className="link" onClick={() => setIds(!ids)}>{ids ? "Show text" : <><Hash size={15} aria-hidden="true" className="ic" /> Show what the AI actually sees</>}</button>
              <button className="link" onClick={() => setName("strawberry")}><Sparkles size={15} aria-hidden="true" className="ic" /> Try “strawberry”</button>
            </div>
            {straw && <p className="callout">The AI sees <b>{tokenize("strawberry").map((t) => `[${t}]`).join(" ")}</b>, not s-t-r-a-w… So when asked “how many r's?”, it had to guess.</p>}
          </div>
          <button className="btn primary go" onClick={onDone}>Finish level →</button>
        </>
      )}
    </>
  );
}

/* ---------- Level 3: meaning city ---------- */
// Why embeddings matter: the AI can handle sentences it has never seen by borrowing from neighbours.
const DISTRICT_OF = (word) => DISTRICTS.find((d) => {
  const [x, y] = WORDS[word]; return x >= d.x && x <= d.x + d.w && y >= d.y && y <= d.y + d.h;
});
function MeaningMap({ record, onDone }) {
  const [picked, pick] = useQuiz(MAP_GUESS.key, MAP_GUESS.answer, record);
  const [subject, setSubject] = useState("kitten");
  const [tries, setTries] = useState(new Set(["kitten"]));
  const [bonus, setBonus] = useState(false);
  const d = DISTRICT_OF(subject);
  const guess = d.guess;
  const neighbours = Object.keys(WORDS).filter((w) => w !== subject && DISTRICT_OF(w) === d);
  const lit = new Set(picked ? [subject, ...neighbours] : ["cat", "kitten"]);
  const [m, w, k, q] = [WORDS.man, WORDS.woman, WORDS.king, WORDS.queen];
  const tap = (word) => { if (!picked) return; setSubject(word); setTries((t) => new Set(t).add(word)); };
  return (
    <>
      <Quiz q={MAP_GUESS.q} options={MAP_GUESS.options} answer={MAP_GUESS.answer} picked={picked} onPick={pick} />
      {picked && <p className="callout">How? On the AI's map, <b>kitten</b> lives right next to <b>cat</b>. So it borrows everything it knows about cats. That's the whole point of the map: <b>it lets the AI handle sentences it has never seen.</b></p>}
      <svg className={`map ${picked ? "live" : ""}`} viewBox="0 0 100 100" role="img" aria-label="A city map of word meanings">
        <defs><marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" className="arr" /></marker></defs>
        {DISTRICTS.map((x) => (
          <g key={x.name} className={`district ${picked && x === d ? "here" : ""}`}><rect x={x.x} y={x.y} width={x.w} height={x.h} rx="4" /><text x={x.x + 2} y={x.y + 4.5}>{x.name}</text></g>
        ))}
        <path className="road" d="M50 0V100M0 50H100" />
        {Object.entries(WORDS).map(([word, [x, y]]) => (
          <g key={word} className={`pin ${lit.has(word) ? "lit" : ""} ${picked && word === subject ? "hero" : ""}`} onClick={() => tap(word)} role={picked ? "button" : undefined}>
            <circle cx={x} cy={y} r="4.5" className="hit" />
            <circle cx={x} cy={y} r={picked && word === subject ? 2.2 : lit.has(word) ? 1.8 : 1.2} />
            <text x={x} y={word === "woman" || word === "queen" ? y + 5 : y - 2.6} textAnchor="middle">{word}</text>
          </g>
        ))}
        {bonus && <>
          <line className="vec" x1={m[0]} y1={m[1] + 2} x2={w[0]} y2={w[1] - 2.5} markerEnd="url(#arr)" />
          <line className="vec two" x1={k[0]} y1={k[1] + 2} x2={q[0]} y2={q[1] - 2.5} markerEnd="url(#arr)" />
        </>}
      </svg>
      {picked && <>
        <p className="ask"><Hand size={18} aria-hidden="true" className="ic" /> <b>Tap any word on the map</b> to put it in the sentence:</p>
        <div className="sentence live-sentence">The <span className="sub">{subject}</span> sat on the <span className="blank">{guess}</span></div>
        <p className="muted small">{subject} lives in <b>{d.name}</b> with {neighbours.join(", ")}, so the AI guesses like it would for them.</p>
        {!bonus ? (
          <button className="link" onClick={() => setBonus(true)}><Gift size={15} aria-hidden="true" className="ic" /> Bonus: directions on the map mean something too</button>
        ) : (
          <p className="callout">See the two arrows? Walking from <b>man</b> to <b>woman</b> is the same step as <b>king</b> to <b>queen</b>. So the AI can even do “king − man + woman = queen”.</p>
        )}
        {tries.size >= 2 && <button className="btn primary go" onClick={onDone}>Finish level →</button>}
        {tries.size < 2 && <p className="muted small">Try at least one more word to continue.</p>}
      </>}
    </>
  );
}

/* ---------- Level 4: torch ---------- */
function Attention({ record, onDone }) {
  const [picked, pick] = useQuiz(ATTN_GUESS.key, ATTN_GUESS.answer, record);
  const [subject, setSubject] = useState("cat");
  const [swapped, setSwapped] = useState(false);
  const s = SUBJECTS[subject];
  const words = ["The", subject, "sat", "on", "the"];
  return (
    <>
      <Quiz q="To guess the blank, which word matters most?" options={ATTN_GUESS.options} answer={ATTN_GUESS.answer} picked={picked} onPick={pick} />
      {picked && <>
        <div className="attn">
          {words.map((t, i) => {
            const a = s.weights[t] || 0;
            return <span key={i} className="word" style={{ "--a": a }}>{t}<sup>{pct(a)}</sup></span>;
          })}
          <span className="word torch"><Flashlight size={16} aria-hidden="true" className="ic" /> {s.next}</span>
        </div>
        <p className="illus">Illustrative numbers, not from a real model.</p>
        <p className="ask">Now swap the animal and watch the torch move:</p>
        <div className="chips">
          {Object.keys(SUBJECTS).map((x) => (
            <button key={x} className={subject === x ? "sel" : ""} onClick={() => { setSubject(x); if (x !== subject) setSwapped(true); }}>
              {{ cat: <><Cat size={15} aria-hidden="true" className="ic" /> cat</>, king: <><Crown size={15} aria-hidden="true" className="ic" /> king</>, bird: <><Bird size={15} aria-hidden="true" className="ic" /> bird</> }[x]}
            </button>
          ))}
        </div>
        {swapped && <>
          <p className="callout">One word changed, the torch swung, and the guess jumped to “{s.next}”. Same trick as “river bank” → fish in level 1.</p>
          <button className="btn primary go" onClick={onDone}>Finish level →</button>
        </>}
      </>}
    </>
  );
}

/* ---------- Level 5: creativity knob ---------- */
function sample(probs) {
  let r = Math.random();
  for (const p of probs) { r -= p[1]; if (r <= 0) return p; }
  return probs[0];
}
function Creativity({ record, onDone }) {
  const [picked, pick] = useQuiz(TEMP_GUESS.key, TEMP_GUESS.answer, record);
  const [t, setT] = useState(1);
  const [rolls, setRolls] = useState([]);
  const probs = useMemo(() => {
    if (t < 0.05) return TEMP_LOGITS.map((x, i) => [x[0], i === 0 ? 1 : 0, x[2]]);
    const ex = TEMP_LOGITS.map(([w, l, tail]) => [w, Math.exp(l / t), tail]);
    const sum = ex.reduce((a, b) => a + b[1], 0);
    return ex.map(([w, e, tail]) => [w, e / sum, tail]);
  }, [t]);
  const roll = () => setRolls(Array.from({ length: 3 }, () => sample(probs)));
  const [MoodIcon, mood] = t < 0.05 ? [Moon, "Boring"] : t < 0.6 ? [Shield, "Safe"] : t < 1.2 ? [Smile, "Normal"] : t < 1.8 ? [Palette, "Creative"] : [Zap, "Unhinged"];
  return (
    <>
      <Quiz q="With the knob turned all the way down, what does it pick?" options={TEMP_GUESS.options} answer={TEMP_GUESS.answer} picked={picked} onPick={pick} />
      {picked && <>
        <div className="knob">
          <span>boring</span>
          <input type="range" min="0" max="2.5" step="0.05" value={t} aria-label="Creativity" onChange={(e) => setT(+e.target.value)} />
          <span>unhinged</span>
        </div>
        <p className="mood"><MoodIcon size={18} aria-hidden="true" className="ic" /> {mood}</p>
        <Bars options={probs.slice(0, 6).map(([w, p]) => [w, p])} />
        <button className="btn primary big-tap" onClick={roll}><Dice5 size={18} aria-hidden="true" className="ic" /> Write 3 endings</button>
        {rolls.length > 0 && <ul className="samples" key={rolls.map((r) => r[0]).join()}>{rolls.map(([w, , tail], i) => <li key={i} style={{ "--d": `${i * 120}ms` }}>{SENTENCE} <b>{w}</b> {tail}</li>)}</ul>}
        {rolls.length > 0 && <button className="btn ghost go" onClick={onDone}>Finish level →</button>}
      </>}
    </>
  );
}

/* ---------- Level 6: spot the liar ---------- */
function Liar({ record, onDone }) {
  const [picked, setPicked] = useState(null);
  const choose = (i) => { if (picked !== null) return; setPicked(i); record(LIAR.key, LIAR.answers[i].fake); };
  return (
    <>
      <p className="ask">Three answers. One is made up. Tap the liar.</p>
      <div className="chat">
        <div className="msg user">{LIAR.q}</div>
        {LIAR.answers.map((a, i) => (
          <button key={i} className={`msg bot ${picked !== null ? (a.fake ? "fake" : "real") : ""} ${picked === i ? "picked" : ""}`} onClick={() => choose(i)} disabled={picked !== null}>
            {a.text}
            <span className="conf">
              AI felt: {picked === null ? "??%" : <b>{pct(a.conf)} sure</b>}
              {picked !== null && <span className="conf-bar"><i style={{ width: `${a.conf * 100}%` }} /></span>}
              {picked !== null && <em>{a.fake ? <> <VenetianMask size={14} aria-hidden="true" className="ic" /> MADE UP</> : <> <Check size={14} aria-hidden="true" className="ic" /> true</>}</em>}
            </span>
          </button>
        ))}
      </div>
      {picked !== null && <>
        <p className="verdict-line">{LIAR.answers[picked].fake ? <><CircleCheck size={18} aria-hidden="true" className="ic ok" /> You caught it! +1</> : <><CircleX size={18} aria-hidden="true" className="ic no" /> Fooled you.</>}</p>
        <p className="callout twist"><Zap size={18} aria-hidden="true" className="ic" /> <b>The twist:</b> the made-up one was the one the AI felt <b>most</b> sure about. {LIAR.reveal}</p>
        <p className="illus">Illustrative numbers, not from a real model.</p>
        <button className="btn primary go" onClick={onDone}>Finish level →</button>
      </>}
    </>
  );
}

const LEVEL_ICONS = { smartphone: Smartphone, blocks: Blocks, map: MapIcon, flashlight: Flashlight, sliders: SlidersHorizontal, "venetian-mask": VenetianMask };
function LevelIcon({ name }) {
  const C = LEVEL_ICONS[name];
  return C ? <C size={18} aria-hidden="true" className="ic" /> : null;
}

/* ---------- Recap: the whole journey ---------- */
const JOURNEY = [
  { icon: <Blocks size={22} />, title: "Snap into bricks", body: <span className="mini-toks">{SENTENCE_TOKENS.map((t, i) => <i key={i}>{t.trim()}</i>)}</span> },
  { icon: <MapIcon size={22} />, title: "Find each brick on the map", body: <>cat lives in Animal Town, next to kitten and dog, so it can borrow what it knows about them.</> },
  { icon: <Flashlight size={22} />, title: "Shine the torch back", body: <>sat 38% · on 27% · cat 22%</> },
  { icon: <Smartphone size={22} />, title: "Score every possible next word", body: <>mat 52% · floor 17% · sofa 12% · …</> },
  { icon: <Dice5 size={22} />, title: "Roll the creativity dice", body: <>Landed on <b>mat</b></> },
  { icon: <Sparkles size={22} />, title: "Say it", body: <b>{SENTENCE} mat.</b> },
];
function Journey() {
  const [step, setStep] = useState(JOURNEY.length);
  const running = useRef(false);
  const play = async () => {
    if (running.current) return;
    running.current = true;
    for (let i = 0; i <= JOURNEY.length; i++) { setStep(i); await wait(i === 0 ? 150 : 900); }
    running.current = false;
  };
  return (
    <section className="journey" id="recap">
      <span className="label">The whole journey</span>
      <h2>What just happened to “{SENTENCE} ___”</h2>
      <ol>
        {JOURNEY.map((j, i) => (
          <li key={j.title} className={i < step ? "on" : ""}>
            <span className="j-icon">{j.icon}</span>
            <div><b>{j.title}</b><div className="j-body">{j.body}</div></div>
          </li>
        ))}
      </ol>
      <button className="btn ghost" onClick={play}><Play size={16} aria-hidden="true" className="ic" /> Replay the journey</button>
      <p className="punch">That's all ChatGPT is doing. Thousands of times a second, one brick at a time: add “mat” to the sentence, then do it all again for the next word.</p>
      <p className="muted small">Notice what's missing: no step checks whether it's true. That's level 6.</p>
    </section>
  );
}

/* ---------- Score + share ---------- */
const verdict = (p) => (p >= 85 ? "Basically a language model" : p >= 60 ? "Half human, half autocomplete" : p >= 35 ? "Mostly human, a bit of robot" : "Proudly, gloriously human");
function ScoreCard({ answers, onReset }) {
  const answered = SCORE_KEYS.filter((k) => k in answers).length;
  const right = SCORE_KEYS.filter((k) => answers[k]).length;
  const p = Math.round((right / SCORE_KEYS.length) * 100);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const url = typeof location !== "undefined" ? `${location.origin}/${SLUG}` : `/${SLUG}`;
  const card = () => renderScoreCard({ pct: p, verdict: verdict(p), right, total: SCORE_KEYS.length, url: (typeof location !== "undefined" && location.host) || "vshnoooooo.uk" });
  const share = async () => {
    setBusy(true);
    try {
      const blob = await card();
      const file = new File([blob], "i-think-like-an-ai.png", { type: "image/png" });
      const text = `I think ${p}% like an AI. How about you?`;
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text, url });
      else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      }
    } catch { /* cancelled */ } finally { setBusy(false); }
  };
  const copy = async () => { try { await navigator.clipboard.writeText(`I think ${p}% like an AI. ${url}`); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* blocked */ } };
  return (
    <section className="score" id="score">
      {answered < SCORE_KEYS.length ? (
        <>
          <span className="label">Your score so far</span>
          <div className="score-big">{right}/{SCORE_KEYS.length}</div>
          <p>Answer {SCORE_KEYS.length - answered} more question{SCORE_KEYS.length - answered === 1 ? "" : "s"} to unlock your result.</p>
        </>
      ) : (
        <>
          <span className="label">Your result</span>
          <div className="score-big">You think <span>{p}%</span> like an AI</div>
          <p className="score-verdict">{verdict(p)}</p>
          <p className="muted small">{right} of {SCORE_KEYS.length} guesses matched what an AI would do.</p>
          <div className="row">
            <button className="btn primary big-tap" onClick={share} disabled={busy}>{busy ? "Making card…" : <><Camera size={18} aria-hidden="true" className="ic" /> Share my score card</>}</button>
            <button className="btn ghost big-tap" onClick={copy}>{copied ? <><Check size={18} aria-hidden="true" className="ic" /> Copied</> : <><LinkIcon size={18} aria-hidden="true" className="ic" /> Copy text + link</>}</button>
          </div>
        </>
      )}
      <button className="link reset" onClick={onReset}>Start over</button>
    </section>
  );
}

/* ---------- Page ---------- */
const COMPONENTS = [NextWord, Tokens, MeaningMap, Attention, Creativity, Liar];
const load = () => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } };

export default function HowAiThinks() {
  const [done, setDone] = useState({});
  const [answers, setAnswers] = useState({});
  const [sound, setSound] = useState(true);
  const [run, setRun] = useState(0); // bump to remount levels on reset
  const ready = useRef(false);

  useEffect(() => {
    const s = load();
    setDone(s.done || {}); setAnswers(s.answers || {}); setSound(s.sound !== false);
    ready.current = true;
    const id = decodeURIComponent(location.hash.slice(1));
    if (id) setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
  }, []);
  useEffect(() => { if (ready.current) localStorage.setItem(STORE, JSON.stringify({ done, answers, sound })); }, [done, answers, sound]);

  const record = (key, ok) => setAnswers((a) => (key in a ? a : { ...a, [key]: ok }));
  const complete = (i) => {
    const id = LEVELS[i].id;
    if (!done[id]) { confetti(); if (sound) chime(); }
    setDone((d) => ({ ...d, [id]: true }));
    const next = LEVELS.slice(i + 1).find((l) => !done[l.id])?.id || "recap";
    setTimeout(() => document.getElementById(next)?.scrollIntoView({ behavior: "smooth", block: "start" }), 700);
  };
  const reset = () => { setDone({}); setAnswers({}); setRun((r) => r + 1); history.replaceState(null, "", location.pathname); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const count = LEVELS.filter((l) => done[l.id]).length;
  const nextUp = LEVELS.find((l) => !done[l.id])?.id;

  return (
    <main className="page think">
      <header className="think-head">
        <span className="label">Finding #005 · Learn by playing</span>
        <h1>How does AI <span className="hl">actually</span> think?</h1>
        <p className="muted">Follow one sentence through an AI's brain: <b>“{SENTENCE} ___”</b>. Six tiny games, no essays.</p>
      </header>

      <nav className="progress" aria-label="Levels">
        {LEVELS.map((l, i) => (
          <a key={l.id} href={`#${l.id}`} className={done[l.id] ? "done" : nextUp === l.id ? "now" : ""} title={l.name}>
            {done[l.id] ? <Check size={14} strokeWidth={3} aria-hidden="true" /> : i + 1}
          </a>
        ))}
        <span className="p-count">{count}/6</span>
        <button className="snd" onClick={() => setSound(!sound)} aria-label={sound ? "Mute sounds" : "Unmute sounds"}>{sound ? <Volume2 size={18} aria-hidden="true" /> : <VolumeX size={18} aria-hidden="true" />}</button>
      </nav>

      {LEVELS.map((l, i) => {
        const C = COMPONENTS[i];
        return (
          <section key={`${l.id}-${run}`} id={l.id} className={`level ${done[l.id] ? "is-done" : ""} ${nextUp === l.id ? "is-next" : ""}`}>
            <div className="lvl-side">
            <div className="lvl-top">
              <span className="lvl-n">{done[l.id] ? <Check size={16} strokeWidth={3} aria-hidden="true" /> : i + 1}</span>
              <h2><span className="tech">{l.realName}</span><span className="fun">{l.name}</span></h2>
              {nextUp === l.id && count > 0 && <span className="up-next">Up next</span>}
            </div>
            <p className="analogy"><LevelIcon name={l.icon} /> {l.analogy}</p>
            <details className="concept">
              <summary><Brain size={16} aria-hidden="true" className="ic" /> What's really happening?</summary>
              <p>{l.concept}{l.realNote && <> <i>Fun fact: attention is {l.realNote}.</i></>}</p>
            </details>
            {done[l.id] && (
              <div className="takeaway">
                <p><b>So what?</b> {l.soWhat}</p>
                <span className="realname">You just learned: <b>{l.realName}</b></span>
              </div>
            )}
            </div>
            <div className="lvl-play"><C record={record} onDone={() => complete(i)} /></div>
          </section>
        );
      })}

      <Journey />
      <ScoreCard answers={answers} onReset={reset} />
      <p className="foot">All numbers on this page are simplified illustrations of how large language models behave, not outputs from a real model. Progress is saved only in your browser.</p>
      <TopicOutro slug={SLUG} title={TITLE} />
    </main>
  );
}
