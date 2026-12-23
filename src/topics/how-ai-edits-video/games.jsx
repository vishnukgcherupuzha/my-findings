import { useState } from "react";
import {
  ArrowDown, ArrowUp, MousePointer2, PenLine, BookOpen, Check, ChefHat, CircleCheck, CircleX, Copy, ExternalLink, Hand, MessageCircleQuestion, Package, Pause, Play, Scissors, Timer,
} from "lucide-react";
import ClipFrame from "./ClipFrame.jsx";
import {
  BRIEFS, BUCKETS, COMPARE, CREW, CREW_SHUFFLED, FRAMES, JOBS, KITCHEN, KITCHEN_JOBS, LEARN_MORE, PARALLEL, REASONS,
  SCENE_DEFAULT, SCENE_QUIZ, SCENE_SWATCHES, TOOL_QUIZ, TOOLS, TRANSCRIPT,
} from "./data";
import { fmt, useCopy } from "./utils.js";

const ok = <CircleCheck size={18} aria-hidden="true" className="ic ok" />;
const no = <CircleX size={18} aria-hidden="true" className="ic no" />;
const ext = { target: "_blank", rel: "noopener noreferrer" };


function Quiz({ q, options, answer, picked, onPick }) {
  return (
    <div className="quiz">
      <p className="quiz-q"><MessageCircleQuestion size={18} aria-hidden="true" className="ic" /> {q}</p>
      <div className="chips">
        {options.map((o) => (
          <button key={o} disabled={!!picked} className={picked ? (o === answer ? "right" : o === picked ? "wrong" : "dim") : ""} onClick={() => onPick(o)}>{o}</button>
        ))}
      </div>
      {picked && <p className="quiz-res" role="status">{picked === answer ? <>{ok} Spot on. +1</> : <>{no} Not quite. It's “{answer}”.</>}</p>}
    </div>
  );
}
function useQuiz(key, answer, record) {
  const [picked, setPicked] = useState(null);
  return [picked, (o) => { if (picked) return; setPicked(o); record(key, o === answer); }];
}
const Next = ({ onDone, children = "Next step →" }) => <button className="btn primary go" onClick={onDone}>{children}</button>;

/* ---------- 1. Two editors ---------- */
export function SortJobs({ record, onDone }) {
  const [pick, setPick] = useState({});
  const choose = (j, b) => {
    if (pick[j.id]) return;
    setPick((p) => ({ ...p, [j.id]: b }));
    record(j.id, j.taste ? true : b === "Needs words");
  };
  const all = JOBS.every((j) => pick[j.id]);
  return (
    <>
      <p className="ask">Here's my raw clip. Sort each job: does it need someone dragging a mouse, or can you just say it in words?</p>
      <ul className="sort-list">
        {JOBS.map((j) => {
          const p = pick[j.id];
          const right = p && (j.taste || p === "Needs words");
          return (
            <li key={j.id} className={p ? (j.taste ? "taste" : right ? "right" : "wrong") : ""}>
              <span className="sort-job">{j.text}</span>
              <span className="sort-btns" role="group" aria-label={`Sort: ${j.text}`}>
                {BUCKETS.map((b) => (
                  <button key={b} disabled={!!p} aria-pressed={p === b} className={p === b ? "sel" : ""} onClick={() => choose(j, b)}>
                    {b === "Needs a mouse" ? <><MousePointer2 size={16} aria-hidden="true" className="ic" /> Mouse</> : <><PenLine size={16} aria-hidden="true" className="ic" /> Words</>}
                  </button>
                ))}
              </span>
              {p && <span className="sort-why">{j.taste ? <><Hand size={16} aria-hidden="true" className="ic" /> Both count. </> : right ? <>{ok} </> : <>{no} Words can do it. </>}{j.why}</span>}
            </li>
          );
        })}
      </ul>
      {all && (
        <>
          <p className="callout"><b>Plot twist:</b> almost everything can be done with words now. Taste is the bit that still needs you.</p>
          <div className="table-wrap">
            <table className="compare">
              <caption className="sr-only">Traditional editing compared with AI editing</caption>
              <thead><tr><th scope="col"></th><th scope="col">Traditional</th><th scope="col">AI editing</th></tr></thead>
              <tbody>{COMPARE.map(([k, a, b]) => <tr key={k}><th scope="row">{k}</th><td>{a}</td><td>{b}</td></tr>)}</tbody>
            </table>
          </div>
          <Next onDone={onDone} />
        </>
      )}
    </>
  );
}

/* ---------- 2. What the AI sees ---------- */
function mergeCuts(lines) {
  const out = [];
  for (const l of lines) {
    const last = out[out.length - 1];
    if (last && Math.abs(last.e - l.s) < 0.01) { last.e = l.e; last.why.push(l.why); } else out.push({ s: l.s, e: l.e, why: [l.why] });
  }
  return out;
}
export function SilenceBar({ cuts }) {
  return (
    <div className="silence" aria-label="Silence map: where the clip has talking, filler and silence">
      {TRANSCRIPT.map((l) => (
        <i key={l.id} className={`${l.kind} ${cuts?.has(l.id) ? "cut" : ""}`} style={{ flexGrow: l.e - l.s }} title={`${fmt(l.s)}–${fmt(l.e)} ${l.kind}`} />
      ))}
    </div>
  );
}
export function Transcript({ record, onDone }) {
  const [sel, setSel] = useState(new Set());
  const [checked, setChecked] = useState(false);
  const toggle = (id) => { if (checked) return; const n = new Set(sel); if (n.has(id)) n.delete(id); else n.add(id); setSel(n); };
  const answer = TRANSCRIPT.filter((l) => l.cut);
  const check = () => {
    setChecked(true);
    record("cut", answer.length === sel.size && answer.every((l) => sel.has(l.id)));
  };
  const hits = answer.filter((l) => sel.has(l.id)).length;
  const wrong = [...sel].filter((id) => !TRANSCRIPT.find((l) => l.id === id).cut).length;
  const kept = TRANSCRIPT.filter((l) => !l.cut).reduce((s, l) => s + l.e - l.s, 0);
  const plan = mergeCuts(answer);
  return (
    <>
      <p className="ask">This is <b>everything</b> the AI gets. Tap every line that should be cut.</p>
      <div className="frames" aria-label="Five sample frames">
        {FRAMES.map((f) => <ClipFrame key={f.t} src={f.src} pose={f.pose} t={f.t} label={f.note} />)}
      </div>
      <p className="mini-label">Silence map <span className="legend"><i className="speech" /> talking <i className="filler" /> filler <i className="silence" /> silence</span></p>
      <SilenceBar cuts={checked ? new Set(answer.map((l) => l.id)) : sel} />
      <ol className="transcript">
        {TRANSCRIPT.map((l) => {
          const on = sel.has(l.id);
          const state = checked ? (l.cut && on ? "hit" : l.cut ? "miss" : on ? "oops" : "") : "";
          return (
            <li key={l.id}>
              <button aria-pressed={on} className={`line ${l.kind} ${on ? "on" : ""} ${state}`} onClick={() => toggle(l.id)} disabled={checked}>
                <span className="ts">{fmt(l.s)}</span>
                <span className="tx">{l.text}</span>
                {checked && l.cut && <span className="why">{state === "hit" ? "✓ " : "missed: "}{l.why}</span>}
                {state === "oops" && <span className="why">keep this one</span>}
              </button>
            </li>
          );
        })}
      </ol>
      {!checked ? (
        <button className="btn primary go" onClick={check} disabled={!sel.size}><Scissors size={18} aria-hidden="true" className="ic" /> Cut {sel.size || ""} line{sel.size === 1 ? "" : "s"}</button>
      ) : (
        <>
          <p className="verdict-line" role="status">{hits === answer.length && !wrong ? <>{ok} Perfect cut. +1</> : `You found ${hits} of ${answer.length} cuts${wrong ? ` and cut ${wrong} good line${wrong === 1 ? "" : "s"}` : ""}.`}</p>
          <p className="callout"><b>You just edited a video without watching it. So did the AI.</b> 60 seconds became {Math.round(kept)} seconds.</p>
          <p className="mini-label">The cut plan (what the AI hands to FFmpeg)</p>
          <pre className="code" tabIndex={0}>{plan.map((c) => `cut ${fmt(c.s)} → ${fmt(c.e)}   # ${c.why.join(", ").toLowerCase()}`).join("\n")}</pre>
          <Next onDone={onDone} />
        </>
      )}
    </>
  );
}

/* ---------- 3. Video is code ---------- */
export function SceneCode({ record, onDone }) {
  const [s, setS] = useState(SCENE_DEFAULT);
  const [t, setT] = useState(3);
  const [playing, setPlaying] = useState(false);
  const [picked, pick] = useQuiz(SCENE_QUIZ.key, SCENE_QUIZ.answer, record);
  const set = (k, v) => setS((x) => ({ ...x, [k]: v }));
  const play = () => {
    if (playing) return;
    setPlaying(true); setT(0);
    const start = performance.now();
    const tick = () => {
      const now = (performance.now() - start) / 1000;
      setT(Math.min(5, Math.round(now * 10) / 10));
      if (now < 5) requestAnimationFrame(tick); else setPlaying(false);
    };
    requestAnimationFrame(tick);
  };
  const shown = t >= s.at;
  const file = `// scene-01.jsx  (a scene is just a text file)
<Scene clip="what-is-mcp.mp4" length={5}>
  <Title
    word="${s.word}"
    colour="${s.color}"
    appearsAt={${s.at}}  // seconds
  />
</Scene>`;
  return (
    <>
      <p className="ask">Change the 3 values. Watch the frame change. No timeline, no mouse dragging.</p>
      <div className="scene-grid">
        <div className="scene-controls">
          <label className="field">Headline word
            <input className="tok-in" value={s.word} maxLength={14} onChange={(e) => set("word", e.target.value)} />
          </label>
          <fieldset className="field">
            <legend>Accent colour</legend>
            <div className="swatches">
              {SCENE_SWATCHES.map((c) => (
                <button key={c} className={`sw ${s.color === c ? "on" : ""}`} style={{ background: c }} aria-label={`Colour ${c}`} aria-pressed={s.color === c} onClick={() => set("color", c)} />
              ))}
            </div>
          </fieldset>
          <label className="field">Title appears at <b>{s.at}s</b>
            <input type="range" min="0" max="4" step="0.5" value={s.at} onChange={(e) => set("at", Number(e.target.value))} />
          </label>
        </div>
        <div className="scene-preview">
          <ClipFrame pose="talk" t={t} accent={s.color} className="big">
            <div className={`scene-title ${shown ? "on" : ""}`} style={{ "--acc": s.color }} aria-hidden={!shown}>
              <small>What is</small><b>{s.word || "…"}</b>
            </div>
          </ClipFrame>
          <div className="knob">
            <button className="btn ghost tiny" onClick={play} aria-label="Play 5 seconds">{playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}</button>
            <input type="range" min="0" max="5" step="0.1" value={t} onChange={(e) => setT(Number(e.target.value))} aria-label="Scrub time" />
            <span>{t.toFixed(1)}s</span>
          </div>
          <p className="muted small" aria-live="polite">{shown ? `Title is on screen (since ${s.at}s).` : `Title appears in ${(s.at - t).toFixed(1)}s.`}</p>
        </div>
      </div>
      <pre className="code" tabIndex={0} aria-label="The scene file">{file}</pre>
      <Quiz {...SCENE_QUIZ} picked={picked} onPick={pick} />
      {picked && <Next onDone={onDone} />}
    </>
  );
}

/* ---------- 4. Kitchen ---------- */
const K_ICON = { Skill: BookOpen, Connector: Hand, Agent: ChefHat, Hook: Timer, Plugin: Package };
export function Kitchen({ record, onDone }) {
  const [pick, setPick] = useState({});
  const choose = (j, o) => { if (pick[j.key]) return; setPick((p) => ({ ...p, [j.key]: o })); record(j.key, o === j.answer); };
  const all = KITCHEN_JOBS.every((j) => pick[j.key]);
  return (
    <>
      <div className="kitchen">
        {KITCHEN.map((k) => {
          const I = K_ICON[k.id];
          return <div key={k.id} className="k-card"><I size={22} aria-hidden="true" /><b>{k.id}</b><span className="k-short">{k.short}</span><span className="k-body">{k.body}</span></div>;
        })}
      </div>
      <p className="ask">Match each job to the right bit of the kitchen.</p>
      <ul className="match">
        {KITCHEN_JOBS.map((j) => {
          const p = pick[j.key];
          return (
            <li key={j.key}>
              <p className="quiz-q">“{j.text}”</p>
              <div className="chips small-chips" role="group" aria-label={j.text}>
                {KITCHEN.map((k) => (
                  <button key={k.id} disabled={!!p} className={p ? (k.id === j.answer ? "right" : k.id === p ? "wrong" : "dim") : ""} onClick={() => choose(j, k.id)}>{k.id}</button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
      {all && <><p className="verdict-line" role="status">{ok} {KITCHEN_JOBS.filter((j) => pick[j.key] === j.answer).length} of {KITCHEN_JOBS.length} right.</p><Next onDone={onDone} /></>}
    </>
  );
}

/* ---------- 5. Crew ---------- */
const crewOf = (id) => CREW.find((c) => c.id === id);
export function Crew({ record, onDone }) {
  const [order, setOrder] = useState(CREW_SHUFFLED);
  const [drag, setDrag] = useState(null);
  const [checked, setChecked] = useState(false);
  const [par, setPar] = useState(new Set());
  const [parChecked, setParChecked] = useState(false);
  const correct = CREW.map((c) => c.id);
  const move = (i, d) => {
    const j = i + d; if (j < 0 || j >= order.length || checked) return;
    const n = [...order]; [n[i], n[j]] = [n[j], n[i]]; setOrder(n);
  };
  const drop = (i) => {
    if (drag == null || checked) return;
    const n = [...order]; const [x] = n.splice(drag, 1); n.splice(i, 0, x); setOrder(n); setDrag(null);
  };
  const checkOrder = () => { setChecked(true); record("order", order.every((id, i) => id === correct[i])); };
  const rightCount = order.filter((id, i) => id === correct[i]).length;
  const togglePar = (id) => { if (parChecked) return; const n = new Set(par); if (n.has(id)) n.delete(id); else n.add(id); setPar(n); };
  const checkPar = () => { setParChecked(true); record("parallel", par.size === PARALLEL.length && PARALLEL.every((id) => par.has(id))); };
  return (
    <>
      <p className="ask"><b>Game A.</b> Put the crew in order, first to last. Drag them, or use the arrows.</p>
      <ol className="crew">
        {(checked ? correct : order).map((id, i) => {
          const c = crewOf(id);
          const state = checked ? (order[i] === id ? "right" : "fixed") : "";
          return (
            <li key={id} className={`crew-row ${state}`} draggable={!checked} onDragStart={() => setDrag(i)} onDragOver={(e) => e.preventDefault()} onDrop={() => drop(i)}>
              <span className="crew-n">{i + 1}</span>
              <span className="crew-txt"><b>{c.name}</b><small>{c.job}</small></span>
              {!checked && (
                <span className="crew-move">
                  <button onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${c.name} up`}><ArrowUp size={16} aria-hidden="true" /></button>
                  <button onClick={() => move(i, 1)} disabled={i === order.length - 1} aria-label={`Move ${c.name} down`}><ArrowDown size={16} aria-hidden="true" /></button>
                </span>
              )}
            </li>
          );
        })}
      </ol>
      {!checked ? <button className="btn primary go" onClick={checkOrder}>Check the order</button> : (
        <p className="verdict-line" role="status">{rightCount === correct.length ? <>{ok} Perfect pipeline. +1</> : `${rightCount} of 6 in the right spot. Here's the real order.`}</p>
      )}
      {checked && (
        <div className="try">
          <p className="ask"><b>Game B.</b> I've got 5 clips, all transcribed. Which crew members can work on all 5 clips <b>at the same time</b>? Tick them.</p>
          <div className="chips">
            {CREW.map((c) => {
              const on = par.has(c.id), good = PARALLEL.includes(c.id);
              return <button key={c.id} aria-pressed={on} disabled={parChecked} className={parChecked ? (good ? "right" : on ? "wrong" : "dim") : on ? "sel" : ""} onClick={() => togglePar(c.id)}>{on && !parChecked ? "✓ " : ""}{c.name}</button>;
            })}
          </div>
          {!parChecked ? <button className="btn primary go" onClick={checkPar} disabled={!par.size}>Check</button> : (
            <>
              <p className="callout">
                <b>Cut planner and scene designer</b> run side by side, one per clip.<br />
                <b>Renderer</b> goes one at a time. It uses the whole CPU (the computer's brain).<br />
                <b>Reviewer</b> must never be the agent that designed the scene. Fresh eyes.
              </p>
              <Next onDone={onDone} />
            </>
          )}
        </div>
      )}
    </>
  );
}

/* ---------- 6. Tools ---------- */
export function Tools({ record, onDone }) {
  const [copied, copy] = useCopy();
  const [picked, pick] = useQuiz(TOOL_QUIZ.key, TOOL_QUIZ.answer, record);
  return (
    <>
      <p className="note-chip">Checked December 2026. Tools change fast.</p>
      <div className="tools">
        {TOOLS.map((t) => {
          const cmd = t.install?.join("\n");
          return (
            <article key={t.name} className="tool">
              <header><h3>{t.name}</h3><span className={`badge b-${t.type.split(" ")[0].toLowerCase()}`}>{t.type}</span></header>
              <p className="tool-what">{t.what}</p>
              <p><b>Use it for:</b> {t.use}</p>
              <p><b>Don't use it for:</b> {t.dont}</p>
              {cmd && (
                <div className="cmd">
                  <pre tabIndex={0}>{cmd}</pre>
                  <button className="copy" onClick={() => copy(cmd, t.name)} aria-label={`Copy install command for ${t.name}`}>{copied === t.name ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}</button>
                </div>
              )}
              {t.alt && <p className="muted small">Or: <code>{t.alt}</code></p>}
              {t.installNote && <p className="muted small">{t.installNote}</p>}
              {t.server && <p className="muted small">Hosted server: <code>{t.server}</code></p>}
              {t.later && <p>{t.later[0]} <a href={t.later[2]}>{t.later[1]}</a></p>}
              <p className="tool-links">{t.links.map(([l, u]) => <a key={u} href={u} {...ext}>{l} <ExternalLink size={13} aria-hidden="true" /></a>)}</p>
            </article>
          );
        })}
      </div>
      <aside className="learn">
        <b>Learn more</b>
        <ul>{LEARN_MORE.map(([l, u]) => <li key={u}><a href={u} {...ext}>{l} <ExternalLink size={13} aria-hidden="true" /></a></li>)}</ul>
      </aside>
      <Quiz {...TOOL_QUIZ} picked={picked} onPick={pick} />
      {picked && <Next onDone={onDone} />}
    </>
  );
}

/* ---------- 7. Briefs ---------- */
export function Briefs({ record, onDone }) {
  const [round, setRound] = useState(0);
  const [pick, setPick] = useState(null);
  const [finished, setFinished] = useState(false);
  const r = BRIEFS[round];
  const choose = (i) => { if (pick != null) return; setPick(i); record(r.key, i === r.best); };
  const next = () => { if (round + 1 < BRIEFS.length) { setRound(round + 1); setPick(null); } else setFinished(true); };
  const label = (i) => (i === r.best ? "Specific" : r.options[i].length < 60 ? "Vague" : "Over-stuffed");
  return (
    <>
      {!finished && (
        <>
          <div className="round-dots">{BRIEFS.map((x, i) => <i key={x.key} className={i < round || (i === round && pick != null) ? "on" : ""} />)}<span>Round {round + 1}/3</span></div>
          <p className="ask">Goal: <b>{r.goal}</b>. Which brief gets the best video?</p>
          <div className="briefs">
            {r.options.map((o, i) => (
              <button key={o} className={`brief ${pick == null ? "" : i === r.best ? "right" : i === pick ? "wrong" : "dim"}`} disabled={pick != null} onClick={() => choose(i)}>
                {pick != null && <span className="brief-tag">{label(i)}</span>}
                “{o}”
              </button>
            ))}
          </div>
          {pick != null && (
            <>
              <p className="verdict-line" role="status">{pick === r.best ? <>{ok} That's the one. +1</> : <>{no} The specific one wins: audience, pace, what to cut, a look, and a check.</>}</p>
              <button className="btn primary go" onClick={next}>{round + 1 < BRIEFS.length ? "Next round →" : "Show me the 7 reasons →"}</button>
            </>
          )}
        </>
      )}
      {finished && (
        <>
          <p className="ask">7 real reasons your AI edit looks meh, and the fix for each.</p>
          <ol className="reasons">
            {REASONS.map((x, i) => <li key={x.title}><span className="r-n">{i + 1}</span><b>{x.title}</b><span><b className="fix">Fix:</b> {x.fix}</span></li>)}
          </ol>
          <Next onDone={onDone} />
        </>
      )}
    </>
  );
}
