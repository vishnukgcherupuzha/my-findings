import { json, SLUG_RE } from "../../_lib.js";

// GET  /api/views/:slug  -> { views }
// POST /api/views/:slug  -> increments, returns { views }
export async function onRequestGet({ params, env }) {
  if (!SLUG_RE.test(params.slug)) return json({ error: "bad slug" }, 400);
  const row = await env.DB.prepare("SELECT views FROM page_views WHERE slug = ?1").bind(params.slug).first();
  return json({ views: row?.views ?? 0 });
}

export async function onRequestPost({ params, env }) {
  if (!SLUG_RE.test(params.slug)) return json({ error: "bad slug" }, 400);
  const row = await env.DB.prepare(
    "INSERT INTO page_views (slug, views) VALUES (?1, 1) ON CONFLICT(slug) DO UPDATE SET views = views + 1 RETURNING views"
  ).bind(params.slug).first();
  return json({ views: row?.views ?? 1 });
}
