import { useState } from "react";

// Typical long-run yearly returns, used only for a rough "if invested instead" comparison.
const MARKET = {
  USD: { rate: 0.07, name: "a US index fund (~7% a year)", hourly: 30 },
  GBP: { rate: 0.06, name: "a global index fund in an ISA (~6% a year)", hourly: 20 },
  INR: { rate: 0.11, name: "a Nifty 50 index SIP (~11% a year)", hourly: 400 },
};

// Future value of investing `m` every month for `years` at yearly rate `r` (monthly compounding).
const fv = (m, r, years) => {
  const i = r / 12, n = years * 12;
  return m * ((Math.pow(1 + i, n) - 1) / i) * (1 + i);
};

export default function PayingBack({ total, code, money }) {
  const mk = MARKET[code];
  const [hourly, setHourly] = useState({});
  const [hours, setHours] = useState(5);
  const [extra, setExtra] = useState({});
  const rateHr = hourly[code] ?? mk.hourly;
  const extraEarn = extra[code] ?? 0;

  const value = hours * rateHr + extraEarn;
  const roi = total ? ((value - total) / total) * 100 : 0;
  const breakEvenHrs = rateHr ? Math.max(0, (total - extraEarn) / rateHr) : 0;
  const v = roi >= 300 ? ["great", "Paying for itself many times over"] : roi >= 100 ? ["good", "Worth it, it more than doubles back"] : roi >= 0 ? ["ok", "Just about paying for itself"] : ["bad", "Costing you more than it gives back"];
  const yrs = [1, 5, 10];

  return (
    <section className="payback">
      <header>
        <span className="label">Is it worth it?</span>
        <h2>Is your AI <span className="it">paying</span> for itself?</h2>
        <p className="muted">Spending {money(total)} a month only makes sense if AI gives you more than that back, in time saved or money earned. Be honest with the sliders.</p>
      </header>

      <div className="pb-grid">
        <div className="pb-card">
          <label>
            <span>Your time is worth</span>
            <div className="num-in">{money(0).replace(/[\d.,]+/, "")}<input type="number" min="0" value={rateHr} onChange={(e) => setHourly({ ...hourly, [code]: Math.max(0, +e.target.value) })} /><small>/hour</small></div>
          </label>
          <label>
            <span>AI saves you <b>{hours} hours</b> a month</span>
            <input type="range" min="0" max="80" value={hours} onChange={(e) => setHours(+e.target.value)} />
          </label>
          <label>
            <span>Extra money AI helps you earn</span>
            <div className="num-in">{money(0).replace(/[\d.,]+/, "")}<input type="number" min="0" value={extraEarn} onChange={(e) => setExtra({ ...extra, [code]: Math.max(0, +e.target.value) })} /><small>/month</small></div>
          </label>
          <p className="hint">You need to save at least <b>{breakEvenHrs.toFixed(1)} hours</b> a month just to break even.</p>
        </div>

        <div className={`pb-card verdict-card ${v[0]}`}>
          <span className="label">Return on your AI spend</span>
          <div className="roi">{roi > 0 ? "+" : ""}{Math.round(roi).toLocaleString("en")}%</div>
          <div className="roi-sub">You get back {money(value)} for every {money(total)} you spend</div>
          <div className="meter" aria-hidden="true"><i style={{ width: `${Math.max(2, Math.min(100, (value / Math.max(total, 1)) * 25))}%` }} /><b style={{ left: "25%" }} /></div>
          <div className="meter-scale"><span>0x</span><span>1x break-even</span><span>4x+</span></div>
          <p className="v-text">{v[1]}</p>
        </div>

        <div className="pb-card invest">
          <span className="label">Or, if you invested it instead</span>
          <p className="muted small">{money(total)} a month into {mk.name} could grow to:</p>
          <div className="inv-rows">
            {yrs.map((y) => (
              <div key={y}>
                <span>{y} year{y > 1 ? "s" : ""}</span>
                <b>{money(fv(total, mk.rate, y))}</b>
                <small>you put in {money(total * 12 * y)}</small>
              </div>
            ))}
          </div>
          <p className="hint">If AI isn't saving you at least that much time or money, the index fund wins.</p>
        </div>
      </div>
      <p className="pb-note">Rough guide only, not financial advice. Investment growth assumes the long-run average return shown and ignores fees, tax and inflation. Markets can fall.</p>
    </section>
  );
}
