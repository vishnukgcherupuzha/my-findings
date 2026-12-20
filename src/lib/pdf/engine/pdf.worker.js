// PDF Web Worker: pdf-lib parsing and saving happen here, so big merges and splits never freeze the page.
// Messages: { id, op: "open", key, bytes } -> info | { id, op: "close", key } | { id, op: "build", outputs: [{ pages, title }] } -> Uint8Array[]
// Replies: { id, ok: true, result } | { id, ok: false, error: { code, message } } | { id, progress: { done, total } }
import { assemble, inspect } from "./assemble.js";

/** @type {Map<string, import("pdf-lib").PDFDocument>} */
const docs = new Map();

self.onmessage = async (/** @type {MessageEvent} */ e) => {
  const { id, op } = e.data;
  const reply = (/** @type {any} */ msg, /** @type {Transferable[]} */ transfer = []) => self.postMessage({ id, ...msg }, { transfer });
  try {
    if (op === "open") {
      const { doc, info } = await inspect(e.data.bytes);
      docs.set(e.data.key, doc);
      reply({ ok: true, result: info });
    } else if (op === "close") {
      docs.delete(e.data.key);
      reply({ ok: true, result: null });
    } else if (op === "build") {
      /** @type {Array<{ pages: any[], title?: string }>} */
      const outputs = e.data.outputs;
      const total = outputs.reduce((n, o) => n + o.pages.length, 0);
      let done = 0, last = 0;
      const onPage = () => {
        done++;
        const now = Date.now();
        if (now - last > 80 || done === total) { last = now; reply({ progress: { done, total } }); }
      };
      const result = [];
      for (const o of outputs) result.push(await assemble(docs, o.pages, { title: o.title, onPage }));
      reply({ ok: true, result }, result.map((b) => b.buffer));
    } else throw new Error(`Unknown op ${op}`);
  } catch (err) {
    reply({ ok: false, error: { code: err?.code || "failed", message: String(err?.message || err) } });
  }
};
