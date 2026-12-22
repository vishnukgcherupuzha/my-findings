// Build step (called from astro.config.mjs after the build): adds a strict Content-Security-Policy for every page under
// /tools/privacy/ to dist/_headers, so the browser itself blocks anything these pages might send to, or load from,
// another site. Each page's inline scripts are allowed by hash, never with 'unsafe-inline'. Workers follow the policy on
// their own response, not the page's, so our workers (named veil-*) get a rule too.
import { createHash } from "node:crypto";
import { appendFileSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const LINE_MAX = 2000; // Cloudflare's limit for one _headers line

/** sha256 sources for the inline scripts a page runs (JSON-LD is data, so it needs none). */
export function inlineHashes(html) {
  const out = new Set();
  for (const [, attrs, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (/\bsrc=/.test(attrs) || /type="application\/(ld\+)?json"/.test(attrs)) continue;
    out.add(`'sha256-${createHash("sha256").update(body, "utf8").digest("base64")}'`);
  }
  return [...out];
}

export const pagePolicy = (hashes) => [
  "default-src 'none'",
  `script-src ${["'self'", "'wasm-unsafe-eval'", ...hashes].join(" ")}`,
  "worker-src 'self' blob:",
  "connect-src 'self'",
  "img-src 'self' blob: data:",
  "font-src 'self' data:",
  "style-src 'self' 'unsafe-inline'", // React and the box editor set positions in style attributes
  "manifest-src 'self'",
  "form-action 'self'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join("; ");
export const WORKER_POLICY = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'";

export function writeVeilmendCsp(distUrl) {
  const dist = fileURLToPath(distUrl);
  const pages = readdirSync(join(dist, "tools/privacy")).filter((f) => f.endsWith(".html"));
  const lines = ["", "# Veilmend: written by scripts/veilmend-csp.mjs"];
  for (const f of pages) {
    const value = `  Content-Security-Policy: ${pagePolicy(inlineHashes(readFileSync(join(dist, "tools/privacy", f), "utf8")))}`;
    if (value.length > LINE_MAX) throw new Error(`Security policy for ${f} is ${value.length} characters; Cloudflare allows ${LINE_MAX}.`);
    lines.push(`/tools/privacy/${f.replace(/\.html$/, "")}`, value);
  }
  lines.push("/_astro/veil-*", `  Content-Security-Policy: ${WORKER_POLICY}`);
  appendFileSync(join(dist, "_headers"), `${lines.join("\n")}\n`);
  return pages.length;
}
