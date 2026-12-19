import { json, readBody, SLUG_RE, verifyTurnstile } from "../_lib.js";

// POST /api/feedback  { slug, helpful: true|false, message? }
export async function onRequestPost({ request, env }) {
  const body = await readBody(request);
  const slug = String(body.slug || "");
  if (!SLUG_RE.test(slug)) return json({ ok: false, error: "bad slug" }, 400);
  const message = String(body.message || "").trim().slice(0, 2000) || null;
  if (message && !(await verifyTurnstile(env, body["cf-turnstile-response"], request.headers.get("CF-Connecting-IP"))))
    return json({ ok: false, error: "Bot check failed." }, 403);
  const helpful = body.helpful === true || body.helpful === "true" ? 1 : body.helpful === false || body.helpful === "false" ? 0 : null;
  await env.DB.prepare("INSERT INTO feedback (slug, helpful, message) VALUES (?1, ?2, ?3)").bind(slug, helpful, message).run();
  return json({ ok: true });
}
