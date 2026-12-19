import { json, readBody, verifyTurnstile } from "../_lib.js";

// POST /api/subscribe  { email, source?, "cf-turnstile-response"? }
export async function onRequestPost({ request, env }) {
  const body = await readBody(request);
  const email = String(body.email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) return json({ ok: false, error: "Please enter a valid email." }, 400);
  const ok = await verifyTurnstile(env, body["cf-turnstile-response"], request.headers.get("CF-Connecting-IP"));
  if (!ok) return json({ ok: false, error: "Bot check failed. Please try again." }, 403);
  const source = String(body.source || "").slice(0, 120);
  await env.DB.prepare(
    "INSERT INTO subscribers (email, source) VALUES (?1, ?2) ON CONFLICT(email) DO UPDATE SET unsubscribed_at = NULL"
  ).bind(email, source).run();
  return json({ ok: true });
}
