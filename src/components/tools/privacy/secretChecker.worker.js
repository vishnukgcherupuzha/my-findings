// Secret checker worker: scans off the main thread so big files (up to 10 MB) never freeze the page.
// Gets the text, posts progress and the masked view model back. Nothing is logged, stored or sent.
import { scan } from "./secretChecker.model.js";

self.onmessage = ({ data: { id, text } }) => {
  try {
    let last = 0;
    const r = scan(text, (done, total) => {
      const now = Date.now();
      if (now - last > 60) { last = now; self.postMessage({ id, progress: total ? done / total : 1 }); }
    });
    const starts = Int32Array.from(r.starts);
    self.postMessage({ id, result: { ...r, starts } }, [starts.buffer]);
  } catch {
    self.postMessage({ id, error: true });
  }
};
