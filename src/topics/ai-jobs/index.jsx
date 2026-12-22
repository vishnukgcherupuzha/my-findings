import { Bot, Handshake, ShieldCheck, TriangleAlert, Wrench } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { JOBS, SKILLS } from "./data";
import TopicOutro from "../../components/TopicOutro.jsx";
import CountUp from "../CountUp.jsx";
import "./styles.css";

const STOPS = [[0, [26, 152, 80]], [25, [145, 207, 96]], [50, [254, 224, 139]], [75, [252, 141, 89]], [100, [232, 82, 68]]];
function color(v) {
  for (let i = 1; i < STOPS.length; i++) {
    if (v <= STOPS[i][0]) {
      const [a, ca] = STOPS[i - 1], [b, cb] = STOPS[i], f = (v - a) / (b - a);
      return `rgb(${ca.map((x, k) => Math.round(x + (cb[k] - x) * f)).join(",")})`;
    }
  }
  return "rgb(232,82,68)";
}
const verdict = (v) => v >= 80 ? ["Very likely replaced", Bot] : v >= 60 ? ["Likely replaced", TriangleAlert] : v >= 40 ? ["Partly automated", Wrench] : v >= 20 ? ["AI helps, you stay", Handshake] : ["Very safe", ShieldCheck];
const avg = (l) => (l.length ? l.reduce((a, j) => a + j.score, 0) / l.length : 0);
const CATS = [...new Set(JOBS.map((j) => j.category))];
const SORTS = [["risk", "Riskiest"], ["low", "Safest"], ["name", "A-Z"]];

export default function AiJobs() {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [skill, setSkill] = useState(0);
  const [sort, setSort] = useState("risk");
  const [view, setView] = useState("cat");
  const [sel, setSel] = useState(null);
  // Phones collapse the sectors. False on the server and without JS, so every job stays visible there.
  const [phone, setPhone] = useState(false);
  const [open, setOpen] = useState({});
  useEffect(() => {
    const m = matchMedia("(max-width: 600px)");
    const sync = () => setPhone(m.matches);
    sync();
    m.addEventListener("change", sync);
    return () => m.removeEventListener("change", sync);
  }, []);
  // Searching or filtering reopens every sector that has a match.
  useEffect(() => { setOpen({}); }, [q, cat, skill]);

  const filtered = useMemo(() => {
    const r = JOBS.filter((j) => (!q || j.title.toLowerCase().includes(q.toLowerCase())) && (!cat || j.category === cat) && (!skill || j.skill === skill));
    return r.sort(sort === "name" ? (a, b) => a.title.localeCompare(b.title) : sort === "low" ? (a, b) => a.score - b.score : (a, b) => b.score - a.score);
  }, [q, cat, skill, sort]);

  const matrixRows = useMemo(() => CATS.map((c) => ({ c, avg: avg(JOBS.filter((j) => j.category === c)) })).sort((a, b) => b.avg - a.avg), []);
  const groups = CATS.map((c) => ({ c, list: filtered.filter((j) => j.category === c) })).filter((g) => g.list.length).map((g) => ({ ...g, avg: avg(g.list) })).sort((a, b) => b.avg - a.avg);
  const suggestions = q.length >= 2 ? filtered.slice(0, 6) : [];

  const choose = (j) => { setSel(j); setQ(""); };
  const pickCell = (c, s) => { setCat(c); setSkill(s || 0); document.getElementById("jobs")?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const reset = () => { setQ(""); setCat(""); setSkill(0); setSort("risk"); };
  const peers = sel ? JOBS.filter((j) => j.category === sel.category && j !== sel) : [];
  const saferPeers = sel ? peers.filter((j) => j.score < sel.score - 15).sort((a, b) => a.score - b.score).slice(0, 3) : [];
  const [vText, VIcon] = sel ? verdict(sel.score) : ["", null];
  const stats = [
    [filtered.length, "jobs shown"],
    [`${Math.round(avg(filtered))}%`, "average risk"],
    [filtered.filter((j) => j.score >= 70).length, "high risk (70%+)"],
    [filtered.filter((j) => j.score < 30).length, "safe (under 30%)"],
  ];
  const filtering = q || cat || skill;

  return (
    <main className="page ai-jobs">
      <header className="jobs-head">
        <span className="label">Finding #001 · AI and work</span>
        <h1>Which human jobs can <span className="hl">AI replace?</span></h1>
        <p className="muted">{JOBS.length} jobs, {CATS.length} sectors, from cleaners to surgeons. Find yours, then explore the heatmap. Green is safe, red is replaceable.</p>
      </header>

      <div className="jobs-layout">
        <aside className="your-job">
          <span className="label">Check your job</span>
          <div className="search">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type a job, e.g. teacher" aria-label="Search job title" />
            {suggestions.length > 0 && (
              <ul className="sugg">
                {suggestions.map((j) => (
                  <li key={j.title}><button onClick={() => choose(j)}><span>{j.title}</span><b style={{ background: color(j.score) }}>{j.score}%</b></button></li>
                ))}
              </ul>
            )}
          </div>

          {sel ? (
            <div className="verdict-card" key={sel.title}>
              <h2>{sel.title}</h2>
              <p className="muted small">{sel.category} · {SKILLS[sel.skill]}</p>
              <div className="big-score" style={{ color: color(sel.score) }}><CountUp n={sel.score} /><span className="pc">%</span></div>
              <p className="v-line">{VIcon && <VIcon size={18} aria-hidden="true" style={{ verticalAlign: "-3px" }} />} {vText}</p>
              <div className="gauge"><i style={{ left: `${sel.score}%` }} /></div>
              <div className="gauge-lbl"><span>Safe</span><span>Replaceable</span></div>
              <p className="small">Sector average: <b>{Math.round(avg([sel, ...peers]))}%</b>. {sel.score > avg([sel, ...peers]) ? "Riskier than most jobs in your sector." : "Safer than most jobs in your sector."}</p>
              {saferPeers.length > 0 && (
                <div className="safer">
                  <span className="label">Safer moves in {sel.category}</span>
                  {saferPeers.map((j) => <button key={j.title} onClick={() => setSel(j)}><span>{j.title}</span><b style={{ background: color(j.score) }}>{j.score}%</b></button>)}
                </div>
              )}
              <button className="link" onClick={() => setSel(null)}>Clear</button>
            </div>
          ) : (
            <p className="muted small hint">Or tap any tile in the heatmap to see its score here.</p>
          )}

          <div className="stats">{stats.map(([a, b]) => <div key={b} className="stat"><b>{a}</b><span>{b}</span></div>)}</div>
          <div className="legend"><span>Safe</span><div className="bar" /><span>Replaceable</span></div>
        </aside>

        <section className="jobs-main">
          <div className="filters">
            <div className="chips" role="group" aria-label="Sector">
              <button className={!cat ? "on" : ""} onClick={() => setCat("")}>All sectors</button>
              {CATS.map((c) => <button key={c} className={cat === c ? "on" : ""} onClick={() => setCat(cat === c ? "" : c)}>{c}</button>)}
            </div>
            <div className="seg-row">
              <div className="seg" role="group" aria-label="Skill level">
                {SKILLS.map((s, i) => <button key={i} className={skill === i ? "on" : ""} onClick={() => setSkill(i)}>{i ? s : "All skills"}</button>)}
              </div>
              <div className="seg" role="group" aria-label="Sort">
                {SORTS.map(([k, l]) => <button key={k} className={sort === k ? "on" : ""} onClick={() => setSort(k)}>{l}</button>)}
              </div>
              {filtering ? <button className="link" onClick={reset}>Reset filters</button> : null}
            </div>
          </div>

          <div className="card">
            <h2>Sector × skill level</h2>
            <p className="muted small">Average risk. Tap a cell to see those jobs.</p>
            <div className="matrix-wrap">
              <table className="matrix">
                <thead><tr><th />{SKILLS.slice(1).map((s) => <th key={s}>{s}</th>)}<th>All</th></tr></thead>
                <tbody>
                  {matrixRows.map(({ c, avg: a }) => (
                    <tr key={c}>
                      <th>{c}</th>
                      {[1, 2, 3, 4, 5].map((s) => {
                        const l = JOBS.filter((j) => j.category === c && j.skill === s);
                        if (!l.length) return <td key={s} className="empty">·</td>;
                        const v = Math.round(avg(l));
                        return <td key={s} className={cat === c && skill === s ? "on" : ""} style={{ background: color(v) }} title={l.map((j) => `${j.title} ${j.score}%`).join("\n")} onClick={() => pickCell(c, s)}>{v}%<small>{l.length} job{l.length > 1 ? "s" : ""}</small></td>;
                      })}
                      <td className={cat === c && !skill ? "on" : ""} style={{ background: color(a) }} onClick={() => pickCell(c)}>{Math.round(a)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="heat-head" id="jobs">
            <h2>Job heatmap</h2>
            <div className="seg">
              <button className={view === "cat" ? "on" : ""} onClick={() => setView("cat")}>By sector</button>
              <button className={view === "flat" ? "on" : ""} onClick={() => setView("flat")}>All in one</button>
            </div>
          </div>
          {filtered.length === 0 && <p className="muted">No jobs match. <button className="link" onClick={reset}>Reset filters</button></p>}
          {(view === "flat" ? [{ c: null, list: filtered }] : groups).map((g, n) => {
            const fold = phone && g.c;
            const isOpen = !fold || (open[g.c] ?? Boolean(filtering));
            const meta = g.c && <>{g.c} <span>avg {Math.round(g.avg)}% · {g.list.length} jobs</span></>;
            return (
            <div key={g.c || "all"} className="cat-block">
              {g.c && <h3>{fold ? <button type="button" className="cat-toggle" aria-expanded={isOpen} aria-controls={`sector-${n}`} onClick={() => setOpen((o) => ({ ...o, [g.c]: !isOpen }))}>{meta}</button> : meta}</h3>}
              <div className="grid" id={`sector-${n}`} hidden={!isOpen}>
                {g.list.map((j) => (
                  <button key={j.title} className={`tile ${sel === j ? "on" : ""}`} style={{ background: color(j.score) }} onClick={() => { setSel(j); if (innerWidth < 1000) document.querySelector(".your-job")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>
                    <span className="t">{j.title}</span>
                    <span className="s"><span>{SKILLS[j.skill]}</span><b>{j.score}%</b></span>
                  </button>
                ))}
              </div>
            </div>
            );
          })}
        </section>
      </div>

      <TopicOutro slug="ai-jobs" title="Which Human Jobs Can AI Replace?" />

      <footer className="foot">
        <b>Score:</b> estimated probability (0 to 100%) that most of a job's tasks can be automated by AI or AI-driven robots within about 10 years.<br />
        <b>Method:</b> each job scored on task mix: routine digital/text work (high), pattern-based analysis and code (high), creative generation (medium-high), physical dexterity in unstructured settings (low), human trust, empathy, accountability, live presence and licensing (low). Most scores are estimates informed by the research, not direct figures.<br />
        <b>Sources:</b> Anthropic Economic Index (Mar 2026), Pew Research AI exposure, EDsmart 784-occupation report, aiexposure.org, Coface/OEM task study, arXiv 2510.13369. Exposure is not guaranteed job loss: many high-exposure jobs will be augmented, not eliminated.
      </footer>
    </main>
  );
}
