import { useEffect, useMemo, useRef, useState } from "react";
import { CATEGORIES, CHECKED, CURRENCIES, EQUIVALENTS, PRESETS, TOOLS } from "./data";
import TopicOutro from "../../components/TopicOutro.jsx";
import "./styles.css";

function useTween(target) {
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const a = from.current, t0 = performance.now();
    let raf;
    const step = (t) => {
      const k = Math.min(1, (t - t0) / 600), e = 1 - Math.pow(1 - k, 3);
      setV(a + (target - a) * e);
      if (k < 1) raf = requestAnimationFrame(step);
      else from.current = target;
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); from.current = target; };
  }, [target]);
  return v;
}

export default function AiToolsCost() {
  const [pick, setPick] = useState({});
  const [yearly, setYearly] = useState(false);
  const [cur, setCur] = useState(0);
  const { symbol, rate } = CURRENCIES[cur];
  const money = (usd, dp = 0) => `${symbol}${(usd * rate).toLocaleString("en", { minimumFractionDigits: dp, maximumFractionDigits: dp })}`;

  const lines = useMemo(() => TOOLS.filter((t) => pick[t.id]).map((t) => {
    const p = t.plans.find((x) => x.name === pick[t.id]);
    return { tool: t, plan: p, monthly: yearly && p.annual ? p.annual : p.price };
  }), [pick, yearly]);

  const total = lines.reduce((s, l) => s + l.monthly, 0);
  const listTotal = lines.reduce((s, l) => s + l.plan.price, 0);
  const shown = useTween(total);
  const byCat = Object.keys(CATEGORIES).map((c) => ({ c, v: lines.filter((l) => l.tool.cat === c).reduce((s, l) => s + l.monthly, 0) })).filter((x) => x.v);
  const toggle = (id, name) => setPick((p) => { const n = { ...p }; if (n[id] === name) delete n[id]; else n[id] = name; return n; });

  return (
    <main className="page cost">
      <header className="cost-head">
        <span className="label">Finding #003 · Money and AI</span>
        <h1>What does your <span className="it">AI stack</span> <span className="hl">really cost?</span></h1>
        <p className="muted">Tap the plans you pay for (or want to). See your monthly bill, what it adds up to over a year and five years, and what else that money could buy.</p>
        <div className="presets">
          {PRESETS.map((p) => (
            <button key={p.name} onClick={() => setPick(p.pick)}><b>{p.name}</b><small>{p.desc}</small></button>
          ))}
        </div>
      </header>

      <div className="cost-layout">
        <aside className="bill">
          <div className="seg">
            <button className={!yearly ? "on" : ""} onClick={() => setYearly(false)}>Pay monthly</button>
            <button className={yearly ? "on" : ""} onClick={() => setYearly(true)}>Pay yearly</button>
          </div>
          <div className="seg small">
            {CURRENCIES.map((c, i) => <button key={c.code} className={cur === i ? "on" : ""} onClick={() => setCur(i)}>{c.code}</button>)}
          </div>

          <span className="label">{lines.length ? `${lines.length} tool${lines.length > 1 ? "s" : ""}` : "Nothing picked yet"}</span>
          <div className="total">{money(shown, total % 1 && total < 100 ? 2 : 0)}<span>/mo</span></div>
          <div className="sub-totals">
            <div><b>{money(total * 12)}</b><small>per year</small></div>
            <div><b>{money(total * 60)}</b><small>in 5 years</small></div>
          </div>
          {yearly && listTotal > total && <div className="saving">Yearly billing saves you {money((listTotal - total) * 12)} a year</div>}

          {total > 0 && (
            <>
              <div className="stack" aria-hidden="true">
                {byCat.map((x) => <i key={x.c} style={{ flex: x.v, background: CATEGORIES[x.c].color }} />)}
              </div>
              <ul className="legend">
                {byCat.map((x) => <li key={x.c}><i style={{ background: CATEGORIES[x.c].color }} />{CATEGORIES[x.c].label}<span>{money(x.v)}</span></li>)}
              </ul>
              <div className="equiv">
                <span className="label">Every month, that's the same as</span>
                {EQUIVALENTS.map((e) => <div key={e.label}><b>{(total / e.usd).toFixed(1)}</b> {e.label}</div>)}
              </div>
              <button className="reset" onClick={() => setPick({})}>Clear all</button>
            </>
          )}
        </aside>

        <section className="tools">
          {Object.entries(CATEGORIES).map(([c, meta]) => (
            <div key={c} className="cat">
              <h2><i style={{ background: meta.color }} />{meta.label}</h2>
              <div className="tool-grid">
                {TOOLS.filter((t) => t.cat === c).map((t) => (
                  <div key={t.id} className={`tool ${pick[t.id] ? "on" : ""}`}>
                    <div className="tool-top"><h3>{t.name}</h3><small>{t.by}</small></div>
                    <div className="plans">
                      {t.plans.map((p) => {
                        const v = yearly && p.annual ? p.annual : p.price;
                        return (
                          <button key={p.name} className={pick[t.id] === p.name ? "on" : ""} onClick={() => toggle(t.id, p.name)}>
                            {p.name}<small>{money(v, v % 1 ? 2 : 0)}{yearly && p.annual ? "*" : ""}</small>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>
      </div>

      <TopicOutro slug="ai-tools-cost" title="What does your AI stack really cost?" />

      <footer className="foot">
        <b>Prices:</b> US list prices per month before tax, checked {CHECKED} from each company's pricing page. * means the yearly-billing price, shown per month. Plans without yearly billing stay at the monthly price.<br />
        <b>Currencies:</b> GBP and INR are rough conversions for comparison. Local prices are often set separately (ChatGPT Plus is ₹1,999 in India, for example), and prices change often, so check before you buy.<br />
        <b>Just for fun:</b> nothing you pick is saved or sent anywhere. All the maths runs in your browser.
      </footer>
    </main>
  );
}
