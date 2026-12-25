// Tiny static server for dist/ (clean URLs like Cloudflare). Avoids clashing with a running `astro preview`.
// localhost serves dist (tools switches off). site.localhost, linemend.site.localhost and so on serve dist-brands (switches
// as committed) through the Worker's own routing, as vshnoooooo.uk and its subdomains would be.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { serveAiAsset } from "../scripts/serve-ai-assets.mjs";
import { BRANDS } from "../src/brands.js";
import { SITE } from "../src/site.js";
import { brandRouter, REDIRECT_CACHE } from "../worker/brands.js";

const port = Number(process.argv[2] || 4410);
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".woff": "font/woff", ".json": "application/json", ".xml": "application/xml", ".txt": "text/plain", ".wasm": "application/wasm", ".ico": "image/x-icon" };
const isFile = (p) => stat(p).then((s) => s.isFile(), () => false);
const pattern = (p) => new RegExp(`^${p.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`);

/** Cloudflare's asset server for one build: (path, query) -> { status, headers, body }. */
async function assets(root) {
  // Honour _redirects like Cloudflare does ("from to status" per line).
  const redirects = new Map((await readFile(path.join(root, "_redirects"), "utf8").catch(() => "")).split("\n").filter(Boolean).map((l) => { const [f, t, s] = l.split(/\s+/); return [f, [t, Number(s) || 302]]; }));

  // Honour _headers too, so tests run under the real Content-Security-Policy. A path line, then indented "Name: value" lines.
  const headerRules = [];
  for (const l of (await readFile(path.join(root, "_headers"), "utf8").catch(() => "")).split("\n")) {
    if (/^\//.test(l)) headerRules.push({ re: pattern(l.trim()), set: [] });
    else if (/^\s+\S/.test(l) && headerRules.length) { const i = l.indexOf(":"); headerRules.at(-1).set.push([l.slice(0, i).trim().toLowerCase(), l.slice(i + 1).trim()]); }
  }
  const headersFor = (p) => { const h = {}; for (const r of headerRules) if (r.re.test(p)) for (const [k, v] of r.set) h[k] = h[k] ? `${h[k]}, ${v}` : v; return h; };

  return async (pathname, search) => {
    const r = redirects.get(pathname);
    if (r) return { status: r[1], headers: { location: r[0] + search } };
    const url = decodeURIComponent(pathname);
    if (/.\.html$/.test(url) && url !== "/404.html") return { status: 307, headers: { location: pathname.replace(/(?:\/index)?\.html$/, "") + search } }; // Cloudflare sends .html to the clean address
    const base = path.join(root, path.normalize(url));
    if (!base.startsWith(root)) return { status: 403, headers: {} };
    for (const p of [base, base + ".html", path.join(base, "index.html")]) {
      if (await isFile(p)) return { status: 200, headers: { "content-type": types[path.extname(p)] || "application/octet-stream", ...headersFor(pathname) }, body: await readFile(p) };
    }
    return { status: 404, headers: { "content-type": "text/html" }, body: await readFile(path.join(root, "404.html")).catch(() => "404") };
  };
}

/** The Worker in front of the dist-brands build. The host is turned into the live one for the routing, and the live addresses
 *  back into local ones in the answer. HTMLRewriter only exists on Cloudflare, so two regexes stand in for it here. */
async function brandSite() {
  const root = path.resolve("dist-brands"), asset = await assets(root);
  const router = brandRouter((await import(path.join(root, "_brand/build.mjs"))).default);
  const workerFirst = [...(await readFile("wrangler.toml", "utf8")).match(/^run_worker_first = \[([\s\S]*?)^\]/m)[1].matchAll(/"([^"]+)"/g)].map((m) => pattern(m[1]));
  const site = new URL(SITE.url);
  const origins = [...BRANDS.map((b) => [`https://${b.host}`, `http://${b.id}.site.localhost:${port}`]), [SITE.url, `http://site.localhost:${port}`]];
  const local = (s) => origins.reduce((out, [from, to]) => out.replaceAll(from, to), s);
  const answer = async (u) => {
    if (!workerFirst.some((re) => re.test(u.pathname))) return asset(u.pathname, u.search);
    const to = router.route(u);
    if (to?.redirect) return { status: to.status, headers: { location: to.redirect, ...REDIRECT_CACHE } };
    const p = to?.serve ?? to?.file ?? u.pathname, res = await asset(p, u.search), type = res.headers["content-type"];
    const { set, refuse } = router.headers(p, res.status, type);
    if (refuse) return { status: 500, headers: { "cache-control": "no-store" }, body: "refused" };
    Object.assign(res.headers, set);
    if (u.hostname !== site.hostname && type === "text/html") res.body = String(res.body)
      .replace(/(<a\s(?:[^>"']|"[^"]*"|'[^']*')*?\shref=|<a\shref=)"([^"]*)"/g, (all, before, href) => { const l = router.link(href); return l ? `${before}"${l}"` : all; })
      .replace(/(<link rel="manifest" href=)"[^"]*"/, '$1"/manifest.webmanifest"');
    return res;
  };
  return async (host, u) => {
    const res = await answer(new URL(u.pathname + u.search, `https://${host.replace("site.localhost", site.hostname)}`));
    if (/^text\/(html|javascript)$/.test(res.headers["content-type"])) res.body = local(String(res.body));
    for (const k of Object.keys(res.headers)) res.headers[k] = local(res.headers[k]);
    return res;
  };
}

const main = await assets(path.resolve("dist"));
const brands = (await isFile("dist-brands/_brand/build.mjs")) ? await brandSite() : null;

createServer(async (req, res) => {
  if (await serveAiAsset(req, res)) return; // Picmend AI files from .ai-assets/, like the Worker's /ai/* route
  const u = new URL(req.url, "http://x"), host = (req.headers.host ?? "").replace(/:\d+$/, "");
  const out = /(^|\.)site\.localhost$/.test(host) ? await brands?.(host, u) ?? { status: 503, headers: {}, body: "No dist-brands build" } : await main(u.pathname, u.search);
  res.writeHead(out.status, out.headers).end(out.body);
}).listen(port, () => console.log(`serving dist on ${port}`));
