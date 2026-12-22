// Tiny static server for dist/ (clean URLs like Cloudflare). Avoids clashing with a running `astro preview`.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { serveAiAsset } from "../scripts/serve-ai-assets.mjs";

const root = path.resolve("dist"), port = Number(process.argv[2] || 4410);
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".woff": "font/woff", ".json": "application/json", ".xml": "application/xml", ".txt": "text/plain", ".wasm": "application/wasm", ".ico": "image/x-icon" };
const isFile = (p) => stat(p).then((s) => s.isFile(), () => false);

// Honour dist/_redirects like Cloudflare does ("from to status" per line).
const redirects = new Map((await readFile(path.join(root, "_redirects"), "utf8").catch(() => "")).split("\n").filter(Boolean).map((l) => { const [f, t, s] = l.split(/\s+/); return [f, [t, Number(s) || 302]]; }));

// Honour dist/_headers too, so tests run under the real Content-Security-Policy. A path line, then indented "Name: value" lines.
const headerRules = [];
for (const l of (await readFile(path.join(root, "_headers"), "utf8").catch(() => "")).split("\n")) {
  if (/^\//.test(l)) headerRules.push({ re: new RegExp(`^${l.trim().split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`), set: [] });
  else if (/^\s+\S/.test(l) && headerRules.length) { const i = l.indexOf(":"); headerRules.at(-1).set.push([l.slice(0, i).trim().toLowerCase(), l.slice(i + 1).trim()]); }
}
const headersFor = (p) => { const h = {}; for (const r of headerRules) if (r.re.test(p)) for (const [k, v] of r.set) h[k] = h[k] ? `${h[k]}, ${v}` : v; return h; };

createServer(async (req, res) => {
  if (await serveAiAsset(req, res)) return; // Picmend AI files from .ai-assets/, like the Worker's /ai/* route
  const u = new URL(req.url, "http://x");
  const r = redirects.get(u.pathname);
  if (r) return res.writeHead(r[1], { location: r[0] + u.search }).end();
  const url = decodeURIComponent(u.pathname);
  if (/.\.html$/.test(url) && url !== "/404.html") return res.writeHead(307, { location: u.pathname.replace(/(?:\/index)?\.html$/, "") + u.search }).end(); // Cloudflare sends .html to the clean address
  const base = path.join(root, path.normalize(url));
  if (!base.startsWith(root)) return res.writeHead(403).end();
  for (const p of [base, base + ".html", path.join(base, "index.html")]) {
    if (await isFile(p)) { res.writeHead(200, { "content-type": types[path.extname(p)] || "application/octet-stream", ...headersFor(u.pathname) }); return res.end(await readFile(p)); }
  }
  res.writeHead(404, { "content-type": "text/html" }).end(await readFile(path.join(root, "404.html")).catch(() => "404"));
}).listen(port, () => console.log(`serving dist on ${port}`));
