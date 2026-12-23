// <lastmod> dates for the sitemap (called from astro.config.mjs). A date is only given when it's really known:
// articles use the date readers see, tool pages the last commit to their own copy, everything else the last commit to
// its own source file. No date at all is better than a wrong one, which teaches search engines to ignore them.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const newest = (dates) => dates.filter(Boolean).sort((a, b) => Date.parse(b) - Date.parse(a))[0];

/** Line range of each tool's own entry ("  {" to "  },") in src/tools.js or src/picmendVariants.js, by slug. */
export function slugBlocks(source) {
  const out = new Map();
  let start = 0, slug = "";
  source.split("\n").forEach((line, i) => {
    if (line === "  {") { start = i + 1; slug = ""; }
    else if (line === "  }," && start) { if (slug) out.set(slug, [start, i + 1]); start = 0; }
    else if (start && !slug) slug = line.match(/^ {4}slug: "([^"]+)"/)?.[1] ?? "";
  });
  return out;
}

/** The date an article shows its readers: `updated`, or `date` when it hasn't been updated. */
export function articleDate(source) {
  const front = source.split(/^---$/m)[1] ?? "";
  const get = (key) => front.match(new RegExp(`^${key}: *["']?(\\d{4}-\\d{2}-\\d{2})`, "m"))?.[1];
  return get("updated") ?? get("date");
}

/** Returns lastmodFor(url). Git is only asked on the first call that needs it. @param {string} [cwd] the repo */
export function sitemapDates(cwd = process.cwd()) {
  const git = (args, timeout = 10_000) => execFileSync("git", args, { cwd, encoding: "utf8", timeout, maxBuffer: 16e6, stdio: ["ignore", "pipe", "ignore"], env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } }).trim();
  const isShallow = () => git(["rev-parse", "--is-shallow-repository"]) !== "false";

  // Cloudflare builds from a shallow copy, where every file looks changed in the newest commit. Get the rest of the
  // history once, without old screenshots and other big files (about 30 MB, not 380); if that fails (or there
  // is no git here), git-based dates are left out and the build carries on.
  let full;
  const hasHistory = () => {
    if (full !== undefined) return full;
    try {
      if (isShallow()) git(["fetch", "--unshallow", "--filter=blob:limit=160k", "--quiet", "origin", git(["rev-parse", "HEAD"])], 60_000);
      full = !isShallow();
    } catch { full = false; }
    if (!full) console.warn("[sitemap] no full git history, so only articles get a lastmod date");
    return full;
  };

  // Line numbers have to match the committed file, not one with unsaved or uncommitted edits.
  const blocks = new Map();
  const blockDate = (file, slug) => {
    if (!blocks.has(file)) blocks.set(file, slugBlocks(git(["show", `HEAD:${file}`])));
    const range = blocks.get(file).get(slug);
    return range && git(["log", "-1", "-s", "--format=%cI", `-L${range.join(",")}:${file}`]);
  };

  return (url) => {
    const path = new URL(url).pathname.replace(/\/$/, "") || "/index";
    const slug = path.split("/").pop();
    if (path.startsWith("/articles/")) {
      const file = [`src/content/articles/${slug}.mdx`, `src/content/articles/${slug}.md`].map((f) => join(cwd, f)).find((f) => existsSync(f));
      return file && articleDate(readFileSync(file, "utf8"));
    }
    const file = [`src/pages${path}.astro`, `src/topics/${slug}`].find((f) => existsSync(join(cwd, f)));
    if (!file || !hasHistory()) return undefined;
    try {
      return newest([
        git(["log", "-1", "--format=%cI", "--", file]),
        ...(path.startsWith("/tools/") ? ["src/tools.js", "src/picmendVariants.js"].map((f) => blockDate(f, slug)) : []),
      ]);
    } catch { return undefined; }
  };
}
