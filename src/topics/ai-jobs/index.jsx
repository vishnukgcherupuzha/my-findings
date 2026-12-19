import { useMemo, useState } from "react";
import { JOBS, SKILLS } from "./data";
import TopicOutro from "../../components/TopicOutro.jsx";
import "./styles.css";

const STOPS = [[0, [26, 152, 80]], [25, [145, 207, 96]], [50, [254, 224, 139]], [75, [252, 141, 89]], [100, [215, 48, 39]]];
function color(v) {
  for (let i = 1; i < STOPS.length; i++) {
    if (v <= STOPS[i][0]) {
      const [a, ca] = STOPS[i - 1], [b, cb] = STOPS[i], f = (v - a) / (b - a);
      return `rgb(${ca.map((x, k) => Math.round(x + (cb[k] - x) * f)).join(",")})`;
    }
  }
  return "rgb(215,48,39)";
}
const label = (v) => v >= 80 ? "Very likely replaced" : v >= 60 ? "Likely replaced" : v >= 40 ? "Partially automated" : v >= 20 ? "Augmented, mostly safe" : "Very safe";
const avg = (l) => l.reduce((a, j) => a + j.score, 0) / l.length;
const CATS = [...new Set(JOBS.map((j) => j.category))];

function Tile({ job, onTip }) {
  return (
    <div className="tile" style={{ background: color(job.score) }}
      onMouseMove={(e) => onTip({ job, x: e.clientX, y: e.clientY })} onMouseLeave={() => onTip(null)}>
      <div className="t">{job.title}</div>
      <div className="s"><span>{SKILLS[job.skill]}</span><b>{job.score}%</b></div>
    </div>
  );
}

function Grid({ jobs, onTip }) {
  return <div className="grid">{jobs.map((j) => <Tile key={j.title} job={j} onTip={onTip} />)}</div>;
}

export default function AiJobs() {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [skill, setSkill] = useState(0);
  const [sort, setSort] = useState("risk");
  const [view, setView] = useState("cat");
  const [tip, setTip] = useState(null);

  const filtered = useMemo(() => {
    const r = JOBS.filter((j) => (!q || j.title.toLowerCase().includes(q.toLowerCase())) && (!cat || j.category === cat) && (!skill || j.skill === skill));
    return r.sort(sort === "name" ? (a, b) => a.title.localeCompare(b.title) : sort === "low" ? (a, b) => a.score - b.score : (a, b) => b.score - a.score);
  }, [q, cat, skill, sort]);

  const matrixRows = useMemo(() => CATS.map((c) => ({ c, avg: avg(JOBS.filter((j) => j.category === c)) })).sort((a, b) => b.avg - a.avg), []);
  const groups = CATS.map((c) => ({ c, list: filtered.filter((j) => j.category === c) })).filter((g) => g.list.length).map((g) => ({ ...g, avg: avg(g.list) })).sort((a, b) => b.avg - a.avg);

  const pick = (c, s) => { setCat(c); setSkill(s || 0); document.getElementById("jobs")?.scrollIntoView({ behavior: "smooth" }); };
  const stats = [
    [filtered.length, "jobs shown"],
    [(filtered.length ? Math.round(avg(filtered)) : 0) + "%", "average replacement probability"],
    [filtered.filter((j) => j.score >= 70).length, "high risk (≥70%)"],
    [filtered.filter((j) => j.score < 30).length, "safe (<30%)"],
  ];

  return (
    <main className="page ai-jobs">
      <h1>Which Human Jobs Can AI Replace?</h1>
      <p className="muted sub">Heatmap of {JOBS.length} occupations across {CATS.length} sectors, from unskilled labour to elite professionals and entertainment. Score = estimated probability (0-100%) that most of the job's tasks can be automated by AI / AI-driven robotics within ~10 years.</p>

      <div className="stats">{stats.map(([a, b]) => <div key={b} className="stat"><b>{a}</b><span>{b}</span></div>)}</div>

      <div className="controls">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search job title..." />
        <select value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">All categories</option>
          {CATS.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select value={skill} onChange={(e) => setSkill(+e.target.value)}>
          <option value={0}>All skill levels</option>
          {SKILLS.slice(1).map((s, i) => <option key={s} value={i + 1}>{s}</option>)}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="risk">Sort: highest risk</option>
          <option value="low">Sort: lowest risk</option>
          <option value="name">Sort: A-Z</option>
        </select>
        <div className="tabs">
          <button className={view === "cat" ? "on" : ""} onClick={() => setView("cat")}>Group by category</button>
          <button className={view === "flat" ? "on" : ""} onClick={() => setView("flat")}>Flat heatmap</button>
        </div>
        <div className="legend">Safe <div className="bar" /> Replaceable</div>
      </div>

      <h2>Category × Skill level (average replacement probability)</h2>
      <div style={{ overflowX: "auto" }}>
        <table className="matrix">
          <thead><tr><th />{SKILLS.slice(1).map((s) => <th key={s}>{s}</th>)}<th>All</th></tr></thead>
          <tbody>
            {matrixRows.map(({ c, avg: a }) => (
              <tr key={c}>
                <th>{c}</th>
                {[1, 2, 3, 4, 5].map((s) => {
                  const l = JOBS.filter((j) => j.category === c && j.skill === s);
                  if (!l.length) return <td key={s} className="empty">-</td>;
                  const v = Math.round(avg(l));
                  return <td key={s} style={{ background: color(v) }} title={l.map((j) => `${j.title} ${j.score}%`).join("\n")} onClick={() => pick(c, s)}>{v}%<br /><small>{l.length} job{l.length > 1 ? "s" : ""}</small></td>;
                })}
                <td style={{ background: color(a) }} onClick={() => pick(c)}>{Math.round(a)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 id="jobs">Job heatmap</h2>
      {view === "flat" ? <Grid jobs={filtered} onTip={setTip} /> : groups.map((g) => (
        <div key={g.c} className="cat-block">
          <h3>{g.c} · avg {Math.round(g.avg)}% · {g.list.length} jobs</h3>
          <Grid jobs={g.list} onTip={setTip} />
        </div>
      ))}

      {tip && (
        <div className="tip" style={{ left: Math.min(tip.x + 14, window.innerWidth - 300), top: tip.y + 14 }}>
          <b>{tip.job.title}</b><br />{tip.job.category} · {SKILLS[tip.job.skill]}<br />
          Replacement probability: <b>{tip.job.score}%</b><br />{label(tip.job.score)}
        </div>
      )}

      <TopicOutro slug="ai-jobs" title="Which Human Jobs Can AI Replace?" />

      <footer className="foot">
        <b>Method:</b> each job scored on task mix: routine digital/text work (high), pattern-based analysis and code (high), creative generation (medium-high), physical dexterity in unstructured settings (low), human trust, empathy, accountability, live presence and licensing (low). Most scores are estimates informed by the research, not direct figures.<br />
        <b>Sources:</b> Anthropic Economic Index (Mar 2026), Pew Research AI exposure, EDsmart 784-occupation report, aiexposure.org, Coface/OEM task study, arXiv 2510.13369. Exposure is not guaranteed job loss: many high-exposure jobs will be augmented, not eliminated.
      </footer>
    </main>
  );
}
