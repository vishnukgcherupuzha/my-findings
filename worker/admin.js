// Admin-only API. Every handler is wrapped in requireRole("admin").
import { json } from "./lib.js";
import { requireRole } from "./auth.js";

const all = async (env, sql, ...args) => (await env.DB.prepare(sql).bind(...args).all()).results;

// GET /api/admin/stats
// "done-<tool>" rows are finished tasks (ToolEngage.astro), so they stay out of the page views.
export const stats = requireRole("admin", async ({ env }) => {
  const [subs, week, fb, views, done, bySource, topViews, finished, recentFeedback] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS n FROM subscribers WHERE unsubscribed_at IS NULL").first(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM subscribers WHERE unsubscribed_at IS NULL AND created_at > datetime('now','-7 days')").first(),
    env.DB.prepare("SELECT COUNT(*) AS n, SUM(helpful = 1) AS up, SUM(helpful = 0) AS down FROM feedback").first(),
    env.DB.prepare("SELECT COALESCE(SUM(views),0) AS n FROM page_views WHERE slug NOT LIKE 'done-%'").first(),
    env.DB.prepare("SELECT COALESCE(SUM(views),0) AS n FROM page_views WHERE slug LIKE 'done-%'").first(),
    all(env, "SELECT COALESCE(NULLIF(source,''),'(unknown)') AS source, COUNT(*) AS n FROM subscribers WHERE unsubscribed_at IS NULL GROUP BY 1 ORDER BY n DESC LIMIT 10"),
    all(env, "SELECT slug, views FROM page_views WHERE slug NOT LIKE 'done-%' ORDER BY views DESC LIMIT 10"),
    all(env, "SELECT substr(slug, 6) AS slug, views AS n FROM page_views WHERE slug LIKE 'done-%' ORDER BY n DESC LIMIT 100"),
    all(env, "SELECT slug, helpful, message, email, name, country, browser, created_at FROM feedback ORDER BY id DESC LIMIT 20"),
  ]);
  return json({
    ok: true,
    totals: { subscribers: subs.n, newThisWeek: week.n, feedback: fb.n, helpfulUp: fb.up || 0, helpfulDown: fb.down || 0, views: views.n, finished: done.n },
    bySource, topViews, finished, recentFeedback,
  });
});

// GET /api/admin/subscribers?q=&page=
export const subscribers = requireRole("admin", async ({ env, request }) => {
  const url = new URL(request.url);
  const q = `%${(url.searchParams.get("q") || "").toLowerCase()}%`;
  const page = Math.max(0, Number(url.searchParams.get("page")) || 0);
  const rows = await all(env,
    "SELECT id, email, source, created_at, unsubscribed_at FROM subscribers WHERE email LIKE ?1 ORDER BY id DESC LIMIT 50 OFFSET ?2", q, page * 50);
  const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM subscribers WHERE email LIKE ?1").bind(q).first();
  return json({ ok: true, rows, total: n, page });
});

// GET /api/admin/subscribers.csv
export const subscribersCsv = requireRole("admin", async ({ env }) => {
  const rows = await all(env, "SELECT email, source, created_at FROM subscribers WHERE unsubscribed_at IS NULL ORDER BY id");
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = ["email,source,created_at", ...rows.map((r) => [r.email, r.source, r.created_at].map(esc).join(","))].join("\n") + "\n";
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="subscribers.csv"', "Cache-Control": "no-store" } });
});

// POST /api/admin/subscribers/:id/remove  (soft unsubscribe)
export const removeSubscriber = requireRole("admin", async ({ env, params }) => {
  await env.DB.prepare("UPDATE subscribers SET unsubscribed_at = datetime('now') WHERE id = ?1").bind(Number(params.id)).run();
  return json({ ok: true });
});
