import { useMemo, useState } from "react";
import { Check, Copy, Download, FolderTree } from "lucide-react";
import { CONNECTORS, LENGTHS, NICHES, RULES, SCENE_SWATCHES } from "./data";
import { buildPlan, useCopy } from "./utils.js";

export default function Builder({ onDone }) {
  const [o, setO] = useState({
    niche: "Tech explainers", custom: "", dark: true, color: "#CBF53D", length: "60 seconds",
    rules: Object.fromEntries(RULES.map((r) => [r.id, r.on])), extra: "", conns: { opusclip: true },
  });
  const [copied, copy] = useCopy();
  const set = (k, v) => setO((x) => ({ ...x, [k]: v }));
  const flip = (k, id) => setO((x) => ({ ...x, [k]: { ...x[k], [id]: !x[k][id] } }));
  const plan = useMemo(() => buildPlan(o), [o]);
  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([plan.skill], { type: "text/markdown" }));
    a.download = "SKILL.md"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    onDone();
  };

  return (
    <div className="builder">
      <form className="b-form" onSubmit={(e) => e.preventDefault()}>
        <fieldset><legend>1. Your niche</legend>
          <div className="chips small-chips">{NICHES.map((n) => <button type="button" key={n} aria-pressed={o.niche === n} className={o.niche === n ? "sel" : ""} onClick={() => set("niche", n)}>{n}</button>)}</div>
          {o.niche === "Custom" && <input className="tok-in" placeholder="e.g. Gardening" value={o.custom} maxLength={30} onChange={(e) => set("custom", e.target.value)} aria-label="Your niche" />}
        </fieldset>
        <fieldset><legend>2. The look</legend>
          <div className="chips small-chips">
            <button type="button" aria-pressed={o.dark} className={o.dark ? "sel" : ""} onClick={() => set("dark", true)}>Dark</button>
            <button type="button" aria-pressed={!o.dark} className={!o.dark ? "sel" : ""} onClick={() => set("dark", false)}>Light</button>
          </div>
          <div className="swatches">
            {SCENE_SWATCHES.map((c) => <button type="button" key={c} className={`sw ${o.color === c ? "on" : ""}`} style={{ background: c }} aria-label={`Accent ${c}`} aria-pressed={o.color === c} onClick={() => set("color", c)} />)}
            <label className="sw-custom">Custom <input type="color" value={o.color} onChange={(e) => set("color", e.target.value.toUpperCase())} /></label>
          </div>
        </fieldset>
        <fieldset><legend>3. Video length</legend>
          <div className="chips small-chips">{LENGTHS.map((l) => <button type="button" key={l} aria-pressed={o.length === l} className={o.length === l ? "sel" : ""} onClick={() => set("length", l)}>{l}</button>)}</div>
        </fieldset>
        <fieldset><legend>4. Your rules</legend>
          {RULES.map((r) => <label key={r.id} className="check"><input type="checkbox" checked={!!o.rules[r.id]} onChange={() => flip("rules", r.id)} /> {r.text}</label>)}
          <label className="field">Your own rules (one per line)
            <textarea className="tok-in" rows={3} placeholder={"e.g. Never use more than 2 fonts\nKeep my intro under 3 seconds"} value={o.extra} onChange={(e) => set("extra", e.target.value)} />
          </label>
        </fieldset>
        <fieldset><legend>5. Connectors you'll use</legend>
          {CONNECTORS.map((c) => <label key={c.id} className="check"><input type="checkbox" checked={!!o.conns[c.id]} onChange={() => flip("conns", c.id)} /> {c.name} <span className="muted">({c.for})</span></label>)}
        </fieldset>
      </form>

      <div className="b-out">
        <div className="out-head"><b>SKILL.md</b>
          <span className="row tight">
            <button className="btn ghost tiny" onClick={() => { copy(plan.skill, "skill"); onDone(); }}>{copied === "skill" ? <><Check size={16} aria-hidden="true" className="ic" /> Copied</> : <><Copy size={16} aria-hidden="true" className="ic" /> Copy SKILL.md</>}</button>
            <button className="btn ghost tiny" onClick={download}><Download size={16} aria-hidden="true" className="ic" /> Download</button>
          </span>
        </div>
        <pre className="code tall" tabIndex={0} aria-label="Your SKILL.md" aria-live="polite">{plan.skill}</pre>

        <b className="out-title">Your crew</b>
        <ol className="crew small">
          {plan.agents.map((a, i) => <li key={a.file} className="crew-row"><span className="crew-n">{i + 1}</span><span className="crew-txt"><b>{a.file}</b><small>{a.job}</small></span><span className="when">{a.when}</span></li>)}
        </ol>

        <div className="out-head"><b>Plugin folder</b>
          <button className="btn ghost tiny" onClick={() => { copy(plan.tree, "tree"); onDone(); }}>{copied === "tree" ? <><Check size={16} aria-hidden="true" className="ic" /> Copied</> : <><FolderTree size={16} aria-hidden="true" className="ic" /> Copy folder tree</>}</button>
        </div>
        <pre className="code" tabIndex={0} aria-label="Plugin folder tree">{plan.tree}</pre>
        <details className="concept">
          <summary>What goes in plugin.json{plan.mcp ? " and .mcp.json" : ""}?</summary>
          <pre className="code">{`// .claude-plugin/plugin.json\n${plan.manifest}${plan.mcp ? `\n\n// .mcp.json\n${plan.mcp}` : ""}`}</pre>
          <p>Only <code>plugin.json</code> sits inside <code>.claude-plugin/</code>. Everything else goes at the plugin root. Each file in <code>agents/</code> describes one crew member.{plan.mcp ? " Connectors may ask you to sign in the first time." : ""} Check it with <code>claude plugin validate ./{plan.name}</code>.</p>
        </details>
      </div>

      <div className="howto">
        <b>How to use this</b>
        <ol>
          <li>Save the file as <code>.claude/skills/{plan.name}/SKILL.md</code> in your project.</li>
          <li>Drop your raw clips in a folder called <code>raw/</code>.</li>
          <li>Open Claude Code and say: <i>“Edit the clips in raw/ with the {plan.name} skill.”</i></li>
        </ol>
      </div>
    </div>
  );
}
