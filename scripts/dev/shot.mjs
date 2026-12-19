// Dev helper: screenshot pages at desktop and mobile widths. Optional per-URL action: "url|click:Text".
import { chromium } from "@playwright/test";
const b = await chromium.launch(); const [,, ...urls] = process.argv;
for (const [w, tag] of [[1440, "d"], [390, "m"]]) { const p = await b.newPage({ viewport: { width: w, height: 900 } });
for (const spec of urls) { const [u, act] = spec.split("|"); await p.goto("http://localhost:4410" + u); await p.waitForTimeout(500);
  if (act?.startsWith("upload:")) { await p.locator(`input[type="file"]`).first().setInputFiles(act.slice(7).split(",")); await p.waitForTimeout(800); }
  if (act?.startsWith("click:")) { await p.getByText(act.slice(6)).first().click(); await p.waitForTimeout(500); }
  await p.screenshot({ path: `${process.env.JCODE_SCRATCH_DIR}/${tag}${u.replaceAll("/", "_")}.png`, fullPage: true }); } }
await b.close();
