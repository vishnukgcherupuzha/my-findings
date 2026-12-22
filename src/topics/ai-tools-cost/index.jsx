import { useEffect, useMemo, useRef, useState } from "react";
import { CATEGORIES, CURRENCIES, EQUIVALENTS, PRESETS, TOOLS, UK_CHECKED, US_CHECKED } from "./data";

const DATES = { US_CHECKED, UK_CHECKED };
import PayingBack from "./PayingBack.jsx";
import TopicOutro from "../../components/TopicOutro.jsx";
import "./styles.css";
import { SR_ONLY } from "../CountUp.jsx";

function useTween(target) {
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { from.current = target; setV(target); return; }
    const a = from.current, t0 = performance.now();
    let raf;
    const step = (t) => {
      const k = Math.min(1, Math.max(0, t - t0) / 500), e = 1 - Math.pow(1 - k, 3);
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
  const C = CURRENCIES[cur];
  const { symbol, rate, tax } = C;
  // All maths in the chosen currency. Use the vendor's own local price when we have it, else estimate with tax.
  const priceOf = (p, yr) => {
    if (C.local && p[C.local] != null) {
      const local = yr && p[C.local + "Annual"] != null ? p[C.local + "Annual"] : yr && p.annual ? p[C.local] * (p.annual / p.price) : p[C.local];
      return { v: local, est: yr && p.annual && p[C.local + "Annual"] == null };
    }
    const usd = yr && p.annual ? p.annual : p.price;
    return { v: usd * rate * (1 + tax), est: cur !== 0 };
  };
  const money = (v, dp = 0) => `${symbol}${v.toLocaleString("en", { minimumFractionDigits: dp, maximumFractionDigits: dp })}`;
  const dp = (v) => (v % 1 && v < 100 ? 2 : 0);

  const lines = useMemo(() => TOOLS.filter((t) => pick[t.id]).map((t) => {
    const p = t.plans.find((x) => x.name === pick[t.id]);
    const { v, est } = priceOf(p, yearly);
    return { tool: t, plan: p, monthly: v, list: priceOf(p, false).v, est };
  }), [pick, yearly, cur]); // eslint-disable-line react-hooks/exhaustive-deps

  const total = lines.reduce((s, l) => s + l.monthly, 0);
  const listTotal = lines.reduce((s, l) => s + l.list, 0);
  const anyEst = lines.some((l) => l.est);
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
          <div className="total">{anyEst ? "~" : ""}<span aria-hidden="true">{money(shown, dp(total))}</span><span style={SR_ONLY}>{money(total, dp(total))}</span><span className="per">/mo</span></div>
          <div className="taxnote">{C.taxNote} · prices as of {DATES[C.date]}</div>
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
                {EQUIVALENTS[C.code].map((e) => <div key={e.label}><b>{(total / e.price).toFixed(1)}</b> {e.label} <small>({money(e.price, dp(e.price))} each)</small></div>)}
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
                        const { v, est } = priceOf(p, yearly);
                        return (
                          <button key={p.name} className={pick[t.id] === p.name ? "on" : ""} onClick={() => toggle(t.id, p.name)} title={est ? "Estimated from the US price" : "Official price"}>
                            {p.name}<small>{est ? "~" : ""}{money(v, dp(v))}{yearly && p.annual ? "*" : ""}</small>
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

      {total > 0 && <PayingBack total={total} code={C.code} money={(v) => money(v, dp(v))} />}

      <TopicOutro slug="ai-tools-cost" title="What does your AI stack really cost?" />

      <footer className="foot">
        <b>Prices:</b> US list prices are before sales tax, checked {US_CHECKED} on each company's pricing page. UK prices are each company's own pound price, checked {UK_CHECKED}. Anthropic says its UK prices include 20% VAT. OpenAI and Google don't say, but their pound prices are what UK cards are charged. * means the yearly-billing price, shown per month.<br />
        <b>~ means estimated:</b> where a company doesn't publish a local price, we convert the US price (£1 = $1.27, ₹85 = $1) and add tax (20% VAT for the UK, 18% GST for India). App Store and Play Store prices are often higher, and prices change often, so check before you buy.<br />
        <b>Just for fun:</b> nothing you pick is saved or sent anywhere. All the maths runs in your browser.
      </footer>
    </main>
  );
}
