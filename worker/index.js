// Cloudflare Worker entry. Static files in ./dist are served by Workers Assets;
// only /api/* reaches this code (see run_worker_first in wrangler.toml).
import * as subscribe from "./subscribe.js";
import * as feedback from "./feedback.js";
import * as views from "./views.js";
import * as auth from "./auth.js";
import * as admin from "./admin.js";
import { json } from "./lib.js";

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

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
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
    return env.ASSETS.fetch(request);
  },
};
