import { getCollection } from "astro:content";
import { TOPICS } from "../topics/index.js";

// Every article page to build. In dev this includes drafts so you can preview them at /articles/<id>.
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
    date: a.data.date, tags: a.data.tags, body: a.body ?? "",
  }));
  const topics = TOPICS.map((t) => ({
    kind: "tool", url: `/${t.slug}`, title: t.title, description: t.summary, date: new Date(t.date), tags: t.tags, body: "",
  }));
  return [...articles, ...topics].sort((a, b) => b.date.valueOf() - a.date.valueOf());
}

export const tagSlug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const fmtDate = (d) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
