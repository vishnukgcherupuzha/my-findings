// Finished tasks share the page_views table with page views ("done-<tool>"), so the admin numbers must keep them apart.
import { beforeEach, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { stats } from "../../worker/admin.js";
import { SLUG_RE } from "../../worker/lib.js";
import { onRequestPost } from "../../worker/views.js";
import { TOOLS } from "../../src/tools.js";
import { VARIANTS } from "../../src/picmendVariants.js";

let env;
beforeEach(() => {
  const db = new DatabaseSync(":memory:");
  for (const f of readdirSync("migrations").sort()) db.exec(readFileSync(`migrations/${f}`, "utf8"));
  // The parts of the D1 API these handlers use, on real SQLite.
  env = { DB: { prepare: (sql) => { const s = db.prepare(sql), api = (args) => ({ bind: (...a) => api(a), first: async () => s.get(...args) ?? null, all: async () => ({ results: s.all(...args) }) }); return api([]); } } };
  db.exec("INSERT INTO users (id, email, password_hash, role) VALUES (1, 'a@example.com', 'x', 'admin')");
  db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, 1, datetime('now', '+1 day'))").run(createHash("sha256").update("t").digest("base64"));
});
const hit = (slug) => onRequestPost({ params: { slug }, env });

describe("finished tasks", () => {
  it("are listed on their own and left out of page views", async () => {
    for (const s of ["about", "about", "done-merge-pdf", "done-merge-pdf", "done-merge-pdf", "done-heic-to-jpg"]) expect((await hit(s)).status).toBe(200);
    const res = await stats({ request: new Request("https://x/api/admin/stats", { headers: { Cookie: "mf_session=t" } }), env });
    const d = await res.json();
    expect(d.totals).toMatchObject({ views: 2, finished: 4 });
    expect(d.topViews).toEqual([{ slug: "about", views: 2 }]);
    expect(d.finished).toEqual([{ slug: "merge-pdf", n: 3 }, { slug: "heic-to-jpg", n: 1 }]);
  });
  it("have a valid address for every tool and landing page", () => {
    for (const { slug } of [...TOOLS, ...VARIANTS]) expect(`done-${slug}`).toMatch(SLUG_RE);
  });
});
