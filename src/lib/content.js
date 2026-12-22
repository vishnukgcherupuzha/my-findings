import { getCollection } from "astro:content";
import { TOPICS } from "../topics/index.js";

// Every article page to build. In dev this includes drafts so you can preview them at /articles/<id>.
// Card thumbnail: the first screenshot in the article body (Markdown image or <img>), if it has one.
const coverOf = (body) => { const m = /!\[[^\]]*\]\((\/[^)\s]+)\)|<img\b[^>]*?\ssrc="(\/[^"]+)"/.exec(body); return m ? m[1] || m[2] : ""; };

export async function getArticlePages() {
  const all = await getCollection("articles", ({ data }) => import.meta.env.DEV || !data.draft);
  return all;
}

export async function getArticles() {
  // Drafts and the _template file never show, in dev or prod. Preview a draft by visiting its URL directly in dev.
  const all = await getCollection("articles", ({ id, data }) => !data.draft && !id.startsWith("_"));
  return all.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

// Topics + articles in one list, newest first. Used by RSS, llms.txt and tag pages.
export async function getAllEntries() {
  const articles = (await getArticles()).map((a) => ({
    kind: "article", url: `/articles/${a.id}`, title: a.data.title, description: a.data.description,
    date: a.data.date, tags: a.data.tags, body: a.body ?? "", product: productOf(a.data), cover: coverOf(a.body ?? ""),
  }));
  const topics = TOPICS.map((t) => ({
    kind: "tool", url: `/${t.slug}`, title: t.title, description: t.summary, date: new Date(t.date), tags: t.tags, body: "", product: "other",
  }));
  return [...articles, ...topics].sort((a, b) => b.date.valueOf() - a.date.valueOf());
}

export const tagSlug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** The site's one date format: 21 Dec 2026. (Built by hand because en-GB prints "Sept".) @param {Date | string} d */
export const fmtDate = (d) => { const x = new Date(d); return `${x.getUTCDate()} ${"Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ")[x.getUTCMonth()]} ${x.getUTCFullYear()}`; };

// Article groups on /articles, in display order: the three products first, then everything else.
export const PRODUCTS = [
  { id: "linemend", name: "Linemend", sub: "PDF guides", url: "/tools/pdf" },
  { id: "picmend", name: "Picmend", sub: "Image guides", url: "/tools/image" },
  { id: "veilmend", name: "Veilmend", sub: "Privacy guides", url: "/tools/privacy" },
  { id: "other", name: "Other", sub: "AI, money, work and more", url: "" },
];

/** Product for an article: explicit `product` frontmatter, else PDF tag -> linemend, Privacy tag -> veilmend,
 * Image/Photo tag -> picmend, else other. */
export function productOf(data) {
  if (data.product) return data.product;
  const t = (data.tags || []).map((x) => x.toLowerCase());
  if (t.includes("pdf")) return "linemend";
  if (t.includes("privacy")) return "veilmend";
  if (t.some((x) => x === "image" || x === "images" || x === "photo" || x === "photos")) return "picmend";
  return "other";
}
