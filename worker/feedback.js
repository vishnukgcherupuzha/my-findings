import { json, readBody, SLUG_RE, verifyTurnstile } from "./lib.js";

// POST /api/feedback  { slug, kind?: "feedback"|"tool-request", helpful?: true|false, message?, email?, page?, website? (honeypot) }
// Saved to D1 always. If the FEEDBACK_MAIL send_email binding is configured (see wrangler.toml),
// messages are also emailed to the site owner.
export async function onRequestPost({ request, env, ctx }) {
  const body = await readBody(request);
  if (body.website) return json({ ok: true }); // honeypot: bots fill hidden fields
  const slug = String(body.slug || "");
  if (!SLUG_RE.test(slug)) return json({ ok: false, error: "bad slug" }, 400);
  const message = String(body.message || "").trim().slice(0, 4000) || null;
  let email = String(body.email || "").trim().toLowerCase().slice(0, 254) || null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json({ ok: false, error: "That email doesn't look right." }, 400);
  const kind = body.kind === "tool-request" ? "tool-request" : "feedback";
  const page = String(body.page || "").slice(0, 300) || null;
  if (message && !(await verifyTurnstile(env, body["cf-turnstile-response"], request.headers.get("CF-Connecting-IP"))))
    return json({ ok: false, error: "Bot check failed." }, 403);
  const helpful = body.helpful === true || body.helpful === "true" ? 1 : body.helpful === false || body.helpful === "false" ? 0 : null;
  await env.DB.prepare("INSERT INTO feedback (slug, helpful, message, email, page) VALUES (?1, ?2, ?3, ?4, ?5)").bind(slug, helpful, message, email, page).run();
  if (message && env.FEEDBACK_MAIL) ctx?.waitUntil?.(mailOwner(env, { slug, helpful, message, email, page, kind }).catch((e) => console.error("feedback mail", e)));
  return json({ ok: true });
}

async function mailOwner(env, f) {
  const { EmailMessage } = await import("cloudflare:email");
  const from = env.FEEDBACK_FROM || "feedback@vshnoooooo.uk";
  const to = env.FEEDBACK_TO || "vishnukgcherupuzha@gmail.com";
  const clean = (s) => String(s).replace(/[\r\n]+/g, " ");
  const text = [
    `Tool: ${f.slug}`,
    f.helpful === null ? null : `Liked it: ${f.helpful ? "yes" : "no"}`,
    `From: ${f.email || "(no email given)"}`,
    f.page ? `Page: ${f.page}` : null,
    "",
    f.message,
  ].filter((l) => l !== null).join("\n");
  const raw = [
    `From: vshnoooooo feedback <${from}>`,
    `To: ${to}`,
    ...(f.email ? [`Reply-To: ${clean(f.email)}`] : []),
    `Subject: ${clean(`${f.kind === "tool-request" ? "Tool request" : "Feedback"}: ${f.slug}`)}`,
    `Message-ID: <${crypto.randomUUID()}@${from.split("@")[1]}>`,
    `Date: ${new Date().toUTCString()}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: 8bit",
    "",
    text,
  ].join("\r\n");
  await env.FEEDBACK_MAIL.send(new EmailMessage(from, to, raw));
}
