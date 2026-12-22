import { useState } from "react";
import { AI_USE, AREAS, COPY, DAY_CATEGORIES, LADDER_2016, LADDER_2036, PICKERS, ROLES, SIDE_DOORS, SLUG, TITLE, YEARS, dayFor, rungName } from "./data";
import { renderRungCard } from "./shareCard";
import TopicOutro from "../../components/TopicOutro.jsx";
import "../how-rare-are-you/styles.css";
import "./styles.css";

const OPTIONS = { role: ROLES, area: AREAS, ai: AI_USE };
const EARLY_ROLES = ["mid", "senior", "lead"];

function Head({ eyebrow, pre, it, post }) {
  return (
    <header className="rung-sec-head">
      <span className="label">{eyebrow}</span>
      <h2>{pre} <span className="it">{it}</span>{post ? ` ${post}` : ""}</h2>
    </header>
  );
}

function Ladder({ title, rungs, youId, roleKey, side }) {
  return (
    <div className="ladder-card">
      <span className="label">{title}</span>
      <ol className="ladder" key={roleKey}>
        {[...rungs].reverse().map((r, i) => {
          const you = r.id === youId, fading = r.tag === "FADING";
          return (
            <li key={r.id} className={`rung ${fading ? "fading" : ""} ${r.tag === "NEW" ? "new" : ""} ${you ? "you" : ""}`} style={{ "--d": `${(rungs.length - i) * 70}ms` }}>
              <div><b>{r.name}</b><span>{r.line}</span></div>
              {(you || r.tag) && <em>{you ? (fading ? `${COPY.ladder.you} · FADING` : COPY.ladder.you) : r.tag}</em>}
            </li>
          );
        })}
      </ol>
      {side && (
        <>
          <p className="side-label">{COPY.ladder.side}</p>
          <ol className="ladder side" key={`${roleKey}-side`}>
            {side.map((r) => (
              <li key={r.id} className={`rung new ${r.id === youId ? "you" : ""}`} style={{ "--d": "0ms" }}>
                <div><b>{r.name}</b><span>{r.line}</span></div>
                <em>{r.id === youId ? COPY.ladder.you : r.tag}</em>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}

export default function YourRung() {
  const [pick, setPick] = useState({});
  const role = ROLES.find((r) => r.id === pick.role);
  const area = AREAS.find((a) => a.id === pick.area);
  const ai = AI_USE.find((a) => a.id === pick.ai);
  const left = PICKERS.filter((p) => !pick[p.id]).length;
  const rung = role ? rungName(role.rung2036) : "?";
  const days = role ? Object.fromEntries(YEARS.map((y) => [y, dayFor(role, y, pick.ai)])) : null;
  const deciding = (d) => d[2] + d[3];
  const note = !ai ? null : ai.id === "agents" ? (EARLY_ROLES.includes(pick.role) ? COPY.aiNote.agentsEarly : COPY.aiNote.agentsAhead) : COPY.aiNote[ai.id];
  const shareText = role ? COPY.shareText(`${role.label} (${role.sub})`, area?.label, rung) : "";

  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(shareText); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* blocked */ }
  };
  const download = async () => {
    setBusy(true);
    try {
      const blob = await renderRungCard({ from: `${role.label}${area ? ` · ${area.label}` : ""}`, rung, nextRung: role.next.title, url: location.host || "vshnoooooo.uk" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = "my-rung-2036.png"; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } finally { setBusy(false); }
  };

  const skills = role ? [...role.skills, area ? area.skill : null] : [];
  const preview = role ? "" : "preview";

  return (
    <main className="page rare rung-page">
      <header className="rare-head">
        <span className="label">{COPY.eyebrow}</span>
        <h1>{COPY.headline.a} <span className="it">{COPY.headline.it}</span> {COPY.headline.b} <span className="hl">{COPY.headline.hl}</span></h1>
        <p className="muted">{COPY.intro}</p>
      </header>

      <div className="rare-layout">
        <aside className="result" aria-live="polite">
          <span className="label">{COPY.resultLabel}</span>
          <div className="count rung-value">{rung}</div>
          {role && <div className="count-sub">from {role.label}{area ? ` · ${area.label}` : ""}</div>}
          <div className="verdict"><i className="dot" /> {COPY.tapsLeft(left)}</div>
          {days && (
            <div className="rung-stats">
              <div><span>{COPY.statTyping}</span><b>{days[2016][0]}% → {days[2036][0]}%</b></div>
              <div><span>{COPY.statDeciding}</span><b>{deciding(days[2016])}% → {deciding(days[2036])}%</b></div>
            </div>
          )}
          {note && <div className="rung-note">{note}</div>}
          <div className="result-actions">
            <button className="btn primary" onClick={copy} disabled={!role}>{copied ? COPY.copied : COPY.copyBtn}</button>
            {role && <button className="btn ghost" onClick={download} disabled={busy}>{busy ? COPY.imageBusy : COPY.imageBtn}</button>}
          </div>
          {left < 3 && <button className="reset" onClick={() => setPick({})}>{COPY.reset}</button>}
        </aside>

        <section className="questions rung-questions">
          {PICKERS.map((p) => (
            <div key={p.id} className={`q ${pick[p.id] ? "done" : ""}`}>
              <h3>{p.q}</h3>
              <p className="q-hint">{p.hint}</p>
              <div className="opts" role="radiogroup" aria-label={p.q}>
                {OPTIONS[p.id].map((o) => (
                  <button key={o.id} role="radio" aria-checked={pick[p.id] === o.id} className={pick[p.id] === o.id ? "on" : ""} onClick={() => setPick((s) => ({ ...s, [p.id]: o.id }))}>
                    {o.label}{o.sub && <small>{o.sub}</small>}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </section>
      </div>

      <section className={`rung-sec ${preview}`} aria-hidden={!role || undefined}>
        <Head {...COPY.ladder} eyebrow={COPY.ladder.eyebrow} />
        <div className="ladders">
          <Ladder title={COPY.ladder.old} rungs={LADDER_2016} youId={role?.rung2016} roleKey={pick.role} />
          <Ladder title={COPY.ladder.neu} rungs={LADDER_2036} youId={role?.rung2036} roleKey={pick.role} side={SIDE_DOORS} />
        </div>
      </section>

      <section className={`rung-sec ${preview}`} aria-hidden={!role || undefined}>
        <Head {...COPY.day} />
        <div className="days">
          {YEARS.map((y) => {
            const d = days ? days[y] : ROLES[2].day[y];
            const sub = y === 2026 ? (ai ? COPY.day.you : "") : y === 2036 ? COPY.day.guess : "";
            return (
              <details key={y} className="day-detail">
              <summary className="day-row">
                <div className="day-year"><b>{y}</b>{sub && <small>{sub}</small>}</div>
                <div className="day-bar">
                  {DAY_CATEGORIES.map((c, i) => (
                    <i key={c.id} style={{ width: `${d[i]}%`, background: c.color }} title={`${c.label}: ${d[i]}%`}>{d[i] >= 9 ? `${d[i]}%` : ""}</i>
                  ))}
                </div>
              </summary>
              <p>{DAY_CATEGORIES.map((c, i) => `${c.label} ${d[i]}%`).join(" · ")}</p>
              </details>
            );
          })}
          <ul className="legend day-legend">
            {DAY_CATEGORIES.map((c) => <li key={c.id}><i style={{ background: c.color }} />{c.label}</li>)}
          </ul>
        </div>
      </section>

      <section className={`rung-sec ${preview}`} aria-hidden={!role || undefined}>
        <Head {...COPY.next} />
        <div className="next-grid">
          <div className="next-card">
            <span className="label">{COPY.next.label}</span>
            <h3>{role ? role.next.title : "?"}</h3>
            <p>{role ? role.next.line : ""}</p>
          </div>
          <ol className="skills">
            {(role ? skills : [null, null, null]).map((s, i) => {
              const sk = s ?? COPY.next.noArea;
              return (
                <li key={i} className={s ? "" : "empty"}>
                  <span className="mono">{String(i + 1).padStart(2, "0")}</span>
                  <div><b>{role ? sk.title : ""}</b><span>{role ? (s ? sk.line : `: ${sk.line}`) : ""}</span></div>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      <section className="rung-sec">
        <Head {...COPY.entry} />
        <div className="entry-grid">
          {COPY.entryCards.map((c) => <div key={c.title} className="entry-card"><h3>{c.title}</h3><p>{c.line}</p></div>)}
        </div>
        <div className="warn-strip">
          <b className="mono">{COPY.warning.stat}</b>
          <p><strong>{COPY.warning.lead}</strong> {COPY.warning.text}</p>
        </div>
      </section>

      <section className="link-banner">
        <p>{COPY.link.pre} <strong>{COPY.link.job}</strong> {COPY.link.mid} <span className="it">{COPY.link.it}</span> {COPY.link.post}</p>
        <a href={COPY.link.to} className="btn ghost">{COPY.link.btn}</a>
      </section>

      <TopicOutro slug={SLUG} title={TITLE} />

      <footer className="foot">
        <b>Just for fun:</b> {COPY.privacy.replace(/^Just for fun:\s*/, "")}<br />
        {COPY.method}
      </footer>
    </main>
  );
}
