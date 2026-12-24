// Build step (called from astro.config.mjs after the build): adds a strict Content-Security-Policy for every page directly in
// /tools/privacy/ (the tools, not the hub or the video pages in tutorials/, which play YouTube) to dist/_headers, so the browser itself blocks anything these pages might send to, or load from,
// another site. Each page's inline scripts are allowed by hash, never with 'unsafe-inline'. Workers follow the policy on
// their own response, not the page's, so every worker script a page can reach gets a rule of its own.
// The pages and the service worker reach visitors through the Worker, which sets the same policies itself (worker/brands.js).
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

/** The service worker (linemend-sw.mjs) only fetches this site's own files. */
export const SW_POLICY = "default-src 'none'; connect-src 'self'";

const fileNames = (text) => text.match(/[\w@.-]+\.m?js\b/g) ?? [];

/** Every worker script reachable from these pages: follows script names from the HTML through the built files. */
export function workersFor(htmls, astroDir) {
  const built = new Set(readdirSync(astroDir));
  const queue = htmls.flatMap(fileNames), seen = new Set();
  while (queue.length) {
    const f = queue.pop();
    if (!built.has(f) || seen.has(f)) continue;
    seen.add(f);
    queue.push(...fileNames(readFileSync(join(astroDir, f), "utf8")));
  }
  return [...seen].filter((f) => /worker/i.test(f)).sort();
}

/** Returns each page's policy by path, for the Worker. @returns {Record<string, string>} */
export function writeVeilmendCsp(distUrl) {
  const dist = fileURLToPath(distUrl);
  const pages = readdirSync(join(dist, "tools/privacy")).filter((f) => f.endsWith(".html"));
  const lines = ["", "# Veilmend: written by scripts/veilmend-csp.mjs"];
  const htmls = pages.map((f) => readFileSync(join(dist, "tools/privacy", f), "utf8"));
  const policies = {};
  for (const [i, f] of pages.entries()) {
    const path = `/tools/privacy/${f.replace(/\.html$/, "")}`, value = `  Content-Security-Policy: ${policies[path] = pagePolicy(inlineHashes(htmls[i]))}`;
    if (value.length > LINE_MAX) throw new Error(`Security policy for ${f} is ${value.length} characters; Cloudflare allows ${LINE_MAX}.`);
    lines.push(path, value);
  }
  const workers = workersFor(htmls, join(dist, "_astro"));
  if (!workers.length) throw new Error("No worker scripts found for the Veilmend pages; check workersFor().");
  for (const w of workers) lines.push(`/_astro/${w}`, `  Content-Security-Policy: ${WORKER_POLICY}`);
  lines.push("/tools/privacy/sw.js", "  Cache-Control: no-cache", `  Content-Security-Policy: ${SW_POLICY}`);
  appendFileSync(join(dist, "_headers"), `${lines.join("\n")}\n`);
  return policies;
}
