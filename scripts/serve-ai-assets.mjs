// Local stand-in for the Worker's /ai/* route (worker/index.js): serves .ai-assets/ (from `npm run ai:fetch`) with the
// same headers, including Range, which transformers.js uses to read file sizes. Used by `astro dev` and tests/serve.mjs.
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(".ai-assets");
const TYPES = { ".wasm": "application/wasm", ".mjs": "text/javascript", ".js": "text/javascript", ".json": "application/json" };

/** Handles GET/HEAD /ai/* on a Node request. Returns false for other paths so the caller can carry on. */
export async function serveAiAsset(req, res) {
  const u = new URL(req.url, "http://x");
  if (!u.pathname.startsWith("/ai/")) return false;
  const file = path.join(root, path.normalize(decodeURIComponent(u.pathname.slice(4))));
  const st = file.startsWith(root + path.sep) ? await stat(file).catch(() => null) : null;
  if (!st?.isFile()) { res.writeHead(404, { "content-type": "text/plain" }).end("not found (run npm run ai:fetch)"); return true; }
  const headers = {
    "content-type": TYPES[path.extname(file)] ?? "application/octet-stream",
    "cache-control": "public, max-age=31536000, immutable",
    "cross-origin-resource-policy": "same-origin",
    "accept-ranges": "bytes",
    etag: `"${st.size}-${st.mtimeMs}"`,
  };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
  let start = 0, end = st.size - 1, status = 200;
  if (m && (m[1] || m[2])) {
    start = m[1] ? Number(m[1]) : Math.max(0, st.size - Number(m[2]));
    end = m[1] && m[2] ? Math.min(Number(m[2]), st.size - 1) : st.size - 1;
    if (start > end) { res.writeHead(416, { "content-range": `bytes */${st.size}` }).end(); return true; }
    status = 206;
    headers["content-range"] = `bytes ${start}-${end}/${st.size}`;
  }
  headers["content-length"] = String(end - start + 1);
  res.writeHead(status, headers);
  if (req.method === "HEAD") res.end();
  else createReadStream(file, { start, end }).pipe(res);
  return true;
}
