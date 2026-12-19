// Tiny static server for dist/ (clean URLs like Cloudflare). Avoids clashing with a running `astro preview`.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";

const root = path.resolve("dist"), port = Number(process.argv[2] || 4410);
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".woff": "font/woff", ".json": "application/json", ".xml": "application/xml", ".txt": "text/plain", ".wasm": "application/wasm", ".ico": "image/x-icon" };
const isFile = (p) => stat(p).then((s) => s.isFile(), () => false);

createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const base = path.join(root, path.normalize(url));
  if (!base.startsWith(root)) return res.writeHead(403).end();
  for (const p of [base, base + ".html", path.join(base, "index.html")]) {
    if (await isFile(p)) { res.writeHead(200, { "content-type": types[path.extname(p)] || "application/octet-stream" }); return res.end(await readFile(p)); }
  }
  res.writeHead(404, { "content-type": "text/html" }).end(await readFile(path.join(root, "404.html")).catch(() => "404"));
}).listen(port, () => console.log(`serving dist on ${port}`));
