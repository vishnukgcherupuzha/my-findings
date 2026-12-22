// Stage Picmend's self-hosted AI files in .ai-assets/ (gitignored), laid out like the /ai/* URLs they are served at.
// Model files download once from Hugging Face; the ONNX Runtime files are copied from node_modules/onnxruntime-web.
// Each file is checked against the sha256 in src/lib/ai/assets.js; an empty sha256 is printed so it can be filled in.
// Usage: npm run ai:fetch   (then scripts/upload-ai-assets.mjs copies them to R2, at delivery only)
import { createHash } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync, copyFileSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { AI_ASSETS, ORT_VERSION } from "../src/lib/ai/assets.js";

const OUT = resolve(".ai-assets");
const ortVersion = JSON.parse(readFileSync("node_modules/onnxruntime-web/package.json", "utf8")).version;
if (ortVersion !== ORT_VERSION) {
  console.error(`onnxruntime-web in node_modules is ${ortVersion} but src/lib/ai/assets.js pins ${ORT_VERSION}. Update ORT_VERSION and re-run.`);
  process.exit(1);
}

const sha = (file) => new Promise((ok, fail) => {
  const h = createHash("sha256");
  createReadStream(file).on("data", (c) => h.update(c)).on("end", () => ok(h.digest("hex"))).on("error", fail);
});

let bad = 0, total = 0;
for (const [id, a] of Object.entries(AI_ASSETS)) {
  const dest = join(OUT, a.path.replace(/^\/ai\//, ""));
  mkdirSync(dirname(dest), { recursive: true });
  if (!existsSync(dest) || (a.sha256 && (await sha(dest)) !== a.sha256)) {
    const tmp = `${dest}.part`;
    if (a.source.startsWith("npm:")) {
      copyFileSync(join("node_modules/onnxruntime-web/dist", a.source.split("/").pop()), tmp);
    } else {
      process.stdout.write(`downloading ${a.source} … `);
      const res = await fetch(a.source);
      if (!res.ok) { console.error(`HTTP ${res.status}`); bad++; continue; }
      writeFileSync(tmp, Buffer.from(await res.arrayBuffer()));
      console.log("done");
    }
    renameSync(tmp, dest);
  }
  const bytes = statSync(dest).size, hash = await sha(dest);
  total += bytes;
  const ok = (!a.sha256 || a.sha256 === hash) && (!a.bytes || a.bytes === bytes);
  if (!ok) { bad++; rmSync(dest); }
  console.log(`${ok ? "ok  " : "BAD "} ${id.padEnd(22)} ${String(bytes).padStart(10)}  ${hash}${a.sha256 ? "" : "  (sha256 not pinned yet)"}`);
}
console.log(`\n${(total / 1e6).toFixed(1)} MB in ${OUT}`);
if (bad) { console.error(`${bad} file(s) failed or did not match their sha256/bytes.`); process.exit(1); }
