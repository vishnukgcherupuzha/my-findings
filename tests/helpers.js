import path from "node:path";
import { expect } from "@playwright/test";
export const fixture = (name) => path.join(import.meta.dirname, "fixtures", name);

/** Open a page in a fixed theme and wait until fonts and lazy content have settled. */
export async function openStable(page, url, theme = "light") {
  await page.addInitScript((t) => { try { localStorage.setItem("theme", t); } catch {} }, theme);
  await page.goto(url + (url.includes("?") ? "&" : "?") + "theme=" + theme, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  // content-visibility:auto lays off-screen cards out only when the full-page capture reaches them, so the page height
  // depended on timing (/articles came out 23 px shorter in some runs). Lay everything out up front.
  await page.addStyleTag({ content: "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important;content-visibility:visible!important} .dot{animation:none!important}" });
}

/** Set a file on the (hidden) file input of the current tool. */
export const upload = (page, files, sel = 'input[type="file"]') => page.locator(sel).first().setInputFiles(files);

/**
 * Flow tests download several files in a row. The post-download feedback modal (ToolEngage,
 * tested on its own in tool-engage.spec.js) would otherwise pop up between steps and block clicks.
 */
export const hideDoneModal = (page) => page.addInitScript(() => { try { localStorage.setItem("te-done-hide", "1"); } catch {} });

/** Google Tag Manager / Analytics hosts. */
export const ANALYTICS = /^https:\/\/([a-z0-9-]+\.)*(googletagmanager|google-analytics|doubleclick)\.(com|net)\//;

/** Abort analytics requests so tests never hit (or wait on) third-party analytics. They never leave the browser. */
export async function blockAnalytics(page) {
  await page.route(ANALYTICS, (r) => r.abort());
}

/** Collects every request the page makes from now on. Call before page.goto; set `reqs.length = 0` to start counting later. */
export function watchRequests(page) {
  const reqs = [];
  page.on("request", (r) => {
    const body = r.postDataBuffer();
    reqs.push({ url: r.url(), method: r.method(), headers: r.headers(), body: body ? body.toString("latin1") : "", size: body ? body.length : 0 });
  });
  return reqs;
}

/**
 * Proves nothing the user gave the page left it. Fails if any file name or text sample (as typed, URL-encoded,
 * or for names also base64) appears in a request URL, header or body; if any request body is over 4 KB;
 * or if any request goes to a host other than the page origin. Analytics is ignored: the test fixture aborts it.
 */
export function expectNoUserDataLeaves(page, reqs, { names = [], text = [] } = {}) {
  const origin = new URL(page.url()).origin;
  const b64 = (s) => Buffer.from(s, "utf8").toString("base64");
  const needles = [...new Set([
    ...[...names, ...text].flatMap((n) => [n, encodeURIComponent(n), encodeURIComponent(n).replace(/%20/g, "+")]),
    ...names.map(b64),
  ])].filter(Boolean);
  const bad = [];
  for (const r of reqs) {
    if (/^(data|blob):/.test(r.url) || ANALYTICS.test(r.url)) continue;
    const where = [r.url, JSON.stringify(r.headers), r.body];
    for (const n of needles) if (where.some((s) => s.includes(n))) bad.push(`${r.method} ${r.url}: contains ${JSON.stringify(n)}`);
    if (r.size > 4096) bad.push(`${r.method} ${r.url}: body is ${r.size} bytes`);
    if (new URL(r.url).origin !== origin) bad.push(`${r.method} ${r.url}: leaves the origin ${origin}`);
  }
  expect(bad, "requests carrying user data or leaving the site").toEqual([]);
}

/** Makes a large JPEG in the browser (too big to commit as a fixture). Returns a Buffer for setInputFiles. */
export async function makeBigJpeg(page, w, h, quality = 0.85) {
  const b64 = await page.evaluate(async ([w, h, q]) => {
    const c = new OffscreenCanvas(w, h), x = c.getContext("2d");
    const g = x.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, "#2a6"); g.addColorStop(0.5, "#fc3"); g.addColorStop(1, "#36c");
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = "#fff"; x.fillRect(0, 0, Math.ceil(w / 20), Math.ceil(h / 20)); // top-left marker
    const blob = await c.convertToBlob({ type: "image/jpeg", quality: q });
    const u = new Uint8Array(await blob.arrayBuffer());
    let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
    return btoa(s);
  }, [w, h, quality]);
  return Buffer.from(b64, "base64");
}

/** Collects console text and blocked-by-policy errors from now on. Call before page.goto. */
export function watchConsole(page) {
  const lines = [];
  page.on("console", (m) => lines.push(m.text()));
  page.on("pageerror", (e) => lines.push(String(e)));
  return lines;
}

/**
 * Proves secrets were not kept or shown where they shouldn't be: storage, IndexedDB, Cache Storage, cookies, URL, history
 * state, title and console. Also fails on any Content-Security-Policy violation. Pair it with expectNoUserDataLeaves.
 * @param {import("@playwright/test").Page} page @param {string[]} lines from watchConsole @param {string[]} secrets
 */
export async function expectNothingKept(page, lines, secrets) {
  const state = await page.evaluate(async () => {
    const dbs = (await indexedDB.databases?.().catch(() => [])) ?? [];
    const cached = [];
    if ("caches" in window) for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) cached.push(r.url);
    let opfs = [];
    try { for await (const n of (await navigator.storage.getDirectory()).keys()) opfs.push(n); } catch { opfs = []; }
    return { text: JSON.stringify({ ls: { ...localStorage }, ss: { ...sessionStorage }, cookie: document.cookie, url: location.href, history: history.state, title: document.title, cached, dbs }), dbs: dbs.length, opfs };
  });
  const seen = `${state.text}\n${lines.join("\n")}`;
  for (const s of secrets) for (const v of [s, encodeURIComponent(s)]) expect(seen.includes(v), `"${v}" found in storage, URL, title or console`).toBe(false);
  expect(state.dbs, "IndexedDB databases").toBe(0);
  expect(state.opfs, "private file system entries").toEqual([]);
  expect(lines.filter((l) => /Content.Security.Policy|Refused to/i.test(l)), "security policy violations").toEqual([]);
}
