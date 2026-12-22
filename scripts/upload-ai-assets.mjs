// Upload the staged Picmend AI files (.ai-assets/, from `npm run ai:fetch`) to the R2 bucket served at /ai/*.
// REMOTE ACTION: run only at delivery, with the owner's permission, after `npx wrangler r2 bucket create picmend-ai`.
// Usage: node scripts/upload-ai-assets.mjs [--dry-run]
import { execFileSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { AI_ASSETS } from "../src/lib/ai/assets.js";

const BUCKET = "picmend-ai", dry = process.argv.includes("--dry-run");
const TYPES = { wasm: "application/wasm", mjs: "text/javascript", json: "application/json" };

for (const [id, a] of Object.entries(AI_ASSETS)) {
  const key = a.path.replace(/^\/ai\//, ""), file = join(".ai-assets", key);
  if (!existsSync(file) || statSync(file).size !== a.bytes) {
    console.error(`${id}: ${file} is missing or the wrong size. Run npm run ai:fetch first.`);
    process.exit(1);
  }
  const args = ["wrangler", "r2", "object", "put", `${BUCKET}/${key}`, "--file", file, "--remote",
    "--content-type", TYPES[key.split(".").pop()] ?? "application/octet-stream", "--cache-control", "public, max-age=31536000, immutable"];
  console.log(`${dry ? "[dry run] " : ""}npx ${args.join(" ")}`);
  if (!dry) execFileSync("npx", args, { stdio: "inherit" });
}
