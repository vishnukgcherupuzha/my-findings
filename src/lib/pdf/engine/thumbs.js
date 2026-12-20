// Lazy page thumbnails with PDF.js. Pages render one at a time, newest request first (what's on screen now),
// requests for pages scrolled out of view are dropped, and only the most recent images are kept in memory.

const MAX_CACHED = 240;

/**
 * @param {import("pdfjs-dist").PDFDocumentProxy} pdf
 * @param {{ width?: number }} [opts] target CSS width of a thumbnail
 */
export function createThumbnailer(pdf, { width = 180 } = {}) {
  /** @type {Map<string, { promise: Promise<string>, resolve: (u: string) => void, reject: (e: any) => void, url?: string, busy?: boolean }>} */
  const entries = new Map();
  /** @type {Array<{ index: number, w: number, key: string }>} */
  let queue = [];
  let running = false, dead = false;
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1);

  async function pump() {
    if (running || dead) return;
    running = true;
    while (queue.length && !dead) {
      const job = /** @type {{ index: number, w: number, key: string }} */ (queue.pop());
      const e = entries.get(job.key);
      if (!e || e.url || e.busy) continue;
      e.busy = true;
      try {
        const page = await pdf.getPage(job.index + 1);
        const base = page.getViewport({ scale: 1 });
        const vp = page.getViewport({ scale: Math.min(4, (job.w * dpr) / base.width) });
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.ceil(vp.width)); canvas.height = Math.max(1, Math.ceil(vp.height));
        const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
        const blob = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.82));
        canvas.width = canvas.height = 0;
        page.cleanup();
        if (dead || !blob) { e.reject(new Error("cancelled")); continue; }
        e.url = URL.createObjectURL(blob);
        e.resolve(e.url);
        trim();
      } catch (err) {
        entries.delete(job.key);
        e.reject(err);
      }
    }
    running = false;
  }

  function trim() {
    if (entries.size <= MAX_CACHED) return;
    for (const [k, e] of entries) {
      if (entries.size <= MAX_CACHED) break;
      if (e.url) { URL.revokeObjectURL(e.url); entries.delete(k); }
    }
  }

  return {
    /** Get an object URL for page `index` (0-based) about `w` CSS px wide. */
    get(/** @type {number} */ index, w = width) {
      const key = `${index}@${w}`;
      let e = entries.get(key);
      if (e) {
        // Refresh LRU order.
        entries.delete(key); entries.set(key, e);
        if (!e.url && !e.busy && !queue.some((j) => j.key === key)) { queue.push({ index, w, key }); pump(); }
        return e.promise;
      }
      /** @type {any} */ const d = {};
      d.promise = new Promise((res, rej) => { d.resolve = res; d.reject = rej; });
      d.promise.catch(() => {});
      entries.set(key, d);
      queue.push({ index, w, key });
      pump();
      return d.promise;
    },
    /** The page scrolled out of view: skip it if it hasn't started. */
    cancel(/** @type {number} */ index, w = width) {
      const key = `${index}@${w}`;
      queue = queue.filter((j) => j.key !== key);
    },
    destroy() {
      dead = true; queue = [];
      for (const e of entries.values()) if (e.url) URL.revokeObjectURL(e.url);
      entries.clear();
    },
  };
}
