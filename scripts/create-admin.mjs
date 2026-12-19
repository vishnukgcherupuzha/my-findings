#!/usr/bin/env node
// Create or reset an account (admin by default). No public sign-up exists, so this is the only way in.
//   npm run admin:create -- you@example.com            -> asks for a password, writes to the LIVE database
//   npm run admin:create -- you@example.com --local    -> writes to the local dev database
// Password can also come from the ADMIN_PASSWORD env var (non-interactive).
import { execFileSync } from "node:child_process";
import { createInterface } from "node:readline";
import { hashPassword } from "../worker/auth.js";

const args = process.argv.slice(2);
const email = (args.find((a) => !a.startsWith("--")) || "").trim().toLowerCase();
const local = args.includes("--local");
const role = args.includes("--user") ? "user" : "admin";
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("Usage: npm run admin:create -- you@example.com [--local]");
  process.exit(1);
}

function askHidden(q) {
  return new Promise((res) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => { if (s.includes(q)) process.stdout.write(s); };
    rl.question(q, (a) => { rl.close(); process.stdout.write("\n"); res(a); });
  });
}

let password = process.env.ADMIN_PASSWORD;
if (!password) {
  password = await askHidden("Password (min 10 chars): ");
  if ((await askHidden("Repeat password: ")) !== password) { console.error("Passwords don't match."); process.exit(1); }
}
if (password.length < 10) { console.error("Password must be at least 10 characters."); process.exit(1); }

const hash = await hashPassword(password);
const q = (s) => `'${s.replace(/'/g, "''")}'`;
const sql = `INSERT INTO users (email, password_hash, role) VALUES (${q(email)}, ${q(hash)}, ${q(role)})
  ON CONFLICT(email) DO UPDATE SET password_hash = excluded.password_hash, role = excluded.role;
  DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE email = ${q(email)});`;
execFileSync("npx", ["wrangler", "d1", "execute", "my-findings", local ? "--local" : "--remote", "--command", sql], { stdio: ["ignore", "ignore", "inherit"] });
console.log(`✓ ${role} account ready for ${email} (${local ? "local" : "live"} database). Sign in at /admin/login`);
