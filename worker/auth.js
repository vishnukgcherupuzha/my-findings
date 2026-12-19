// Password hashing + sessions using Web Crypto (works in Workers and Node 20+).
import { json, readBody } from "./lib.js";

const ITER = 100_000; // Cloudflare Workers caps PBKDF2 at 100k iterations
const SESSION_DAYS = 30;
const COOKIE = "mf_session";
const MAX_FAILS = 5, FAIL_WINDOW_MIN = 15;

const enc = new TextEncoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function pbkdf2(password, salt, iterations) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
}
export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITER}$${b64(salt)}$${b64(await pbkdf2(password, salt, ITER))}`;
}
export async function verifyPassword(password, stored) {
  const [alg, it, salt, hash] = String(stored).split("$");
  if (alg !== "pbkdf2") return false;
  const got = new Uint8Array(await pbkdf2(password, unb64(salt), Number(it)));
  const want = unb64(hash);
  if (got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i++) diff |= got[i] ^ want[i];
  return diff === 0;
}
const sha256 = async (s) => b64(await crypto.subtle.digest("SHA-256", enc.encode(s)));

function readCookie(request, name) {
  const m = (request.headers.get("Cookie") || "").match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return m ? decodeURIComponent(m[1]) : null;
}
function cookie(request, value, maxAge) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

// Returns { id, email, name, role } or null.
export async function currentUser(request, env) {
  const token = readCookie(request, COOKIE);
  if (!token) return null;
  return env.DB.prepare(
    "SELECT u.id, u.email, u.name, u.role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?1 AND s.expires_at > datetime('now')",
  ).bind(await sha256(token)).first();
}

// Wrap an API handler so only signed-in users with `role` can call it.
export const requireRole = (role, handler) => async (ctx) => {
  const user = await currentUser(ctx.request, ctx.env);
  if (!user) return json({ ok: false, error: "Not signed in." }, 401);
  if (role && user.role !== role) return json({ ok: false, error: "Not allowed." }, 403);
  return handler({ ...ctx, user });
};

// POST /api/auth/login  { email, password }
export async function login({ request, env }) {
  const ip = request.headers.get("CF-Connecting-IP") || "local";
  const { n } = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ?1 AND created_at > datetime('now', '-${FAIL_WINDOW_MIN} minutes')`,
  ).bind(ip).first();
  if (n >= MAX_FAILS) return json({ ok: false, error: `Too many attempts. Try again in ${FAIL_WINDOW_MIN} minutes.` }, 429);

  const body = await readBody(request);
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  const user = email && (await env.DB.prepare("SELECT id, password_hash FROM users WHERE email = ?1").bind(email).first());
  const ok = user ? await verifyPassword(password, user.password_hash) : (await hashPassword(password), false); // same timing either way
  if (!ok) {
    await env.DB.prepare("INSERT INTO login_attempts (ip, email) VALUES (?1, ?2)").bind(ip, email.slice(0, 254)).run();
    return json({ ok: false, error: "Wrong email or password." }, 401);
  }

  const token = b64(crypto.getRandomValues(new Uint8Array(32))).replace(/[+/=]/g, (c) => ({ "+": "-", "/": "_", "=": "" })[c]);
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?1, ?2, datetime('now', '+${SESSION_DAYS} days'))`).bind(await sha256(token), user.id),
    env.DB.prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?1").bind(user.id),
    env.DB.prepare("DELETE FROM login_attempts WHERE ip = ?1").bind(ip),
    env.DB.prepare("DELETE FROM sessions WHERE expires_at <= datetime('now')"),
  ]);
  return new Response(JSON.stringify({ ok: true }), {
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Set-Cookie": cookie(request, token, SESSION_DAYS * 86400) },
  });
}

// POST /api/auth/logout
export async function logout({ request, env }) {
  const token = readCookie(request, COOKIE);
  if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?1").bind(await sha256(token)).run();
  return new Response(JSON.stringify({ ok: true }), {
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Set-Cookie": cookie(request, "", 0) },
  });
}

// GET /api/auth/me
export async function me({ request, env }) {
  const user = await currentUser(request, env);
  return user ? json({ ok: true, user }) : json({ ok: false }, 401);
}
