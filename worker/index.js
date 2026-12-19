// Cloudflare Worker entry. Static files in ./dist are served by Workers Assets;
// only /api/* reaches this code (see run_worker_first in wrangler.toml).
import * as subscribe from "./subscribe.js";
import * as feedback from "./feedback.js";
import * as views from "./views.js";
import { json } from "./lib.js";

const ROUTES = [
  [/^\/api\/subscribe$/, subscribe],
  [/^\/api\/feedback$/, feedback],
  [/^\/api\/views\/([^/]+)$/, views, (m) => ({ slug: m[1] })],
];

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    for (const [re, mod, getParams] of ROUTES) {
      const m = url.pathname.match(re);
      if (!m) continue;
      const handler = mod[`onRequest${request.method[0]}${request.method.slice(1).toLowerCase()}`];
      if (!handler) return json({ error: "method not allowed" }, 405);
      try {
        return await handler({ request, env, ctx, params: getParams ? getParams(m) : {} });
      } catch (e) {
        console.error(e);
        return json({ ok: false, error: "server error" }, 500);
      }
    }
    if (url.pathname.startsWith("/api/")) return json({ error: "not found" }, 404);
    return env.ASSETS.fetch(request);
  },
};
