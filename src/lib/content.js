import { getCollection } from "astro:content";
import { TOPICS } from "../topics/index.js";

export async function getArticles() {
  const all = await getCollection("articles", ({ data }) => import.meta.env.DEV || !data.draft);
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
