// Picmend AI: download a model file once and keep it in the browser cache. Works in the page and in workers.
// Uses the same "transformers-cache" Cache Storage as transformers.js, keyed by the /ai/hf/{repo}/... URL, so
// Settings lists and deletes these models the same way.

/** Fetch a model file with progress. Resolves to an ArrayBuffer. onProgress({ phase: "download", loaded, total }) */
export async function fetchModel(url, onProgress, expected = 0) {
  let cache = null;
  try { cache = "caches" in self ? await caches.open("transformers-cache") : null; } catch { /* cache API blocked */ }
  const hit = await cache?.match(url).catch(() => null);
  if (hit) return hit.arrayBuffer();
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`The model download failed (${res.status}). Check your connection and try again.`);
  const total = Number(res.headers.get("content-length")) || expected;
  const reader = res.body.getReader(), parts = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); loaded += value.length;
    onProgress?.({ phase: "download", loaded, total: Math.max(total, loaded) });
  }
  const buf = new Uint8Array(loaded);
  let at = 0;
  for (const p of parts) { buf.set(p, at); at += p.length; }
  await cache?.put(url, new Response(buf, { headers: { "content-type": "application/octet-stream", "content-length": String(loaded) } })).catch(() => {});
  return buf.buffer;
}
