import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { articleDate, sitemapDates, slugBlocks } from "../../scripts/sitemap-dates.mjs";
import { TOOLS } from "../../src/tools.js";
import { VARIANTS } from "../../src/picmendVariants.js";

const URL_ = "https://example.com";
const tools = (a, b) => `export const ALL_TOOLS = [\n  {\n    slug: "tool-a", x: 1,\n    copy: "${a}",\n  },\n  {\n    slug: "tool-b", x: 1,\n    copy: "${b}",\n  },\n];\n`;

describe("slugBlocks", () => {
  it("finds every live tool and landing page in the real files", () => {
    const t = slugBlocks(readFileSync("src/tools.js", "utf8")), v = slugBlocks(readFileSync("src/picmendVariants.js", "utf8"));
    expect(TOOLS.filter((x) => !t.has(x.slug)).map((x) => x.slug)).toEqual([]);
    expect(VARIANTS.filter((x) => !v.has(x.slug)).map((x) => x.slug)).toEqual([]);
  });
  it("covers the entry and nothing else", () => expect([...slugBlocks(tools("one", "two"))]).toEqual([["tool-a", [2, 5]], ["tool-b", [6, 9]]]));
});

describe("articleDate", () => {
  it("prefers updated, then date, and ignores a commented-out updated", () => {
    expect(articleDate("---\ndate: 2026-01-02\nupdated: 2026-03-04\n---\n")).toBe("2026-03-04");
    expect(articleDate("---\ndate: 2026-01-02\n# updated: 2027-01-05\n---\nupdated: 2028-01-01\n")).toBe("2026-01-02");
  });
});

describe("sitemapDates", () => {
  let root, repo;
  const git = (cwd, args, date) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...args], { cwd, stdio: "pipe", env: { ...process.env, ...(date && { GIT_COMMITTER_DATE: date, GIT_AUTHOR_DATE: date }) } });
  const put = (f, text) => { mkdirSync(join(repo, f, ".."), { recursive: true }); writeFileSync(join(repo, f), text); };
  const commit = (date) => { git(repo, ["add", "-A"]); git(repo, ["commit", "-qm", "x"], date); };
  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), "sitemap-")); repo = join(root, "repo");
    mkdirSync(repo); git(repo, ["init", "-q"]);
    put("src/tools.js", tools("one", "two")); put("src/picmendVariants.js", "export const VARIANTS = [\n];\n");
    put("src/pages/tools/pdf/tool-a.astro", "a"); put("src/pages/tools/pdf/tool-b.astro", "b"); put("src/pages/about.astro", "about");
    put("src/content/articles/post.mdx", "---\ndate: 2026-05-05\n---\n");
    commit("2026-01-01T00:00:00Z");
    put("src/tools.js", tools("one", "two, changed")); commit("2026-02-02T00:00:00Z");
    put("README.md", "newest commit"); commit("2026-03-03T00:00:00Z");
  });
  afterAll(() => rmSync(root, { recursive: true, force: true }));
  const dates = (cwd) => { const f = sitemapDates(cwd); return ["/tools/pdf/tool-a", "/tools/pdf/tool-b", "/about", "/articles/post", "/nowhere"].map((p) => f(URL_ + p)?.slice(0, 10)); };
  const REAL = ["2026-01-01", "2026-02-02", "2026-01-01", "2026-05-05", undefined];

  it("dates a tool by its own entry, not the whole file", () => expect(dates(repo)).toEqual(REAL));
  it("ignores uncommitted edits that move the lines", () => {
    const f = join(repo, "src/tools.js"), before = readFileSync(f, "utf8");
    writeFileSync(f, `// one\n// two\n// three\n// four\n${before}`);
    try { expect(dates(repo)).toEqual(REAL); } finally { writeFileSync(f, before); }
  });
  it("fetches the history when the copy is shallow", () => {
    git(root, ["clone", "-q", "--depth", "1", `file://${repo}`, "shallow"]);
    expect(dates(join(root, "shallow"))).toEqual(REAL);
  });
  it("leaves git dates out when the history can't be fetched, or there's no git", () => {
    git(root, ["clone", "-q", "--depth", "1", `file://${repo}`, "stuck"]);
    git(join(root, "stuck"), ["remote", "set-url", "origin", `file://${root}/missing`]);
    const ONLY_ARTICLES = [undefined, undefined, undefined, "2026-05-05", undefined];
    expect(dates(join(root, "stuck"))).toEqual(ONLY_ARTICLES);
    rmSync(join(root, "stuck/.git"), { recursive: true });
    expect(dates(join(root, "stuck"))).toEqual(ONLY_ARTICLES);
  });
});
