// Cloudflare Worker entry. Static files in ./dist are served by Workers Assets;
// only /api/*, /ai/* and the brand pages reach this code (see run_worker_first in wrangler.toml).
import * as subscribe from "./subscribe.js";
import * as feedback from "./feedback.js";
import * as views from "./views.js";
import * as auth from "./auth.js";
import * as admin from "./admin.js";
import { json } from "./lib.js";
import { brandRouter } from "./brands.js";
import build from "../dist/_brand/build.mjs"; // written by npm run build (scripts/brand-build.mjs)

const brands = brandRouter(build);

// [path regex, method, handler, params from match]
const ROUTES = [
  [/^\/api\/subscribe$/, "POST", subscribe.onRequestPost],
  [/^\/api\/feedback$/, "POST", feedback.onRequestPost],
  [/^\/api\/views\/([^/]+)$/, "GET", views.onRequestGet, (m) => ({ slug: m[1] })],
  [/^\/api\/views\/([^/]+)$/, "POST", views.onRequestPost, (m) => ({ slug: m[1] })],

  [/^\/api\/auth\/login$/, "POST", auth.login],
  [/^\/api\/auth\/logout$/, "POST", auth.logout],
  [/^\/api\/auth\/me$/, "GET", auth.me],

  [/^\/api\/admin\/stats$/, "GET", admin.stats],
  [/^\/api\/admin\/subscribers$/, "GET", admin.subscribers],
  [/^\/api\/admin\/subscribers\.csv$/, "GET", admin.subscribersCsv],
  [/^\/api\/admin\/subscribers\/(\d+)\/remove$/, "POST", admin.removeSubscriber, (m) => ({ id: m[1] })],
];

// Picmend AI models and ONNX Runtime wasm (src/lib/ai/assets.js), served same-origin from the R2 bucket "picmend-ai".
// The key is the path without "/ai/". Files never change under the same name, so they are cached for a year.
const AI_TYPES = { wasm: "application/wasm", mjs: "text/javascript", js: "text/javascript", json: "application/json" };
async function aiAsset(request, env, url) {
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("method not allowed", { status: 405, headers: { allow: "GET, HEAD" } });
  let key;
  try { key = decodeURIComponent(url.pathname.slice("/ai/".length)); } catch { return new Response("not found", { status: 404 }); } // malformed %-escape
  if (!key || key.includes("..") || !env.AI_ASSETS) return new Response("not found", { status: 404 });
  const obj = request.method === "HEAD" ? await env.AI_ASSETS.head(key) : await env.AI_ASSETS.get(key, { range: request.headers, onlyIf: request.headers });
  if (!obj) return new Response("not found", { status: 404 });
  const headers = new Headers({
    "content-type": AI_TYPES[key.split(".").pop()] ?? "application/octet-stream",
    "cache-control": "public, max-age=31536000, immutable",
    "cross-origin-resource-policy": "same-origin",
    "accept-ranges": "bytes",
    etag: obj.httpEtag,
  });
  if (request.method === "HEAD") return new Response(null, { headers: { ...Object.fromEntries(headers), "content-length": String(obj.size) } });
  if (!("body" in obj)) return new Response(null, { status: 304, headers }); // If-None-Match matched
  const r = obj.range;
  if (r && request.headers.has("range")) {
    const start = r.offset ?? (r.suffix != null ? obj.size - r.suffix : 0), len = r.length ?? (r.suffix ?? obj.size - start);
    headers.set("content-range", `bytes ${start}-${start + len - 1}/${obj.size}`);
    headers.set("content-length", String(len));
    return new Response(obj.body, { status: 206, headers });
  }
  headers.set("content-length", String(obj.size));
  return new Response(obj.body, { headers });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/ai/")) return aiAsset(request, env, url);
    if (url.pathname.startsWith("/api/")) {
      // Basic CSRF guard: state-changing requests must come from this site.
      const origin = request.headers.get("Origin");
      if (request.method !== "GET" && origin && origin !== url.origin) return json({ ok: false, error: "bad origin" }, 403);
      let pathMatched = false;
      for (const [re, method, handler, getParams] of ROUTES) {
        const m = url.pathname.match(re);
        if (!m) continue;
        pathMatched = true;
        if (method !== request.method) continue;
        try {
          return await handler({ request, env, ctx, params: getParams ? getParams(m) : {} });
        } catch (e) {
          console.error(e);
          return json({ ok: false, error: "server error" }, 500);
        }
      }
      return json({ error: pathMatched ? "method not allowed" : "not found" }, pathMatched ? 405 : 404);
    }
    return brands.respond(request, env, url);
  },
};
