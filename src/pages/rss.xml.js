import rss from "@astrojs/rss";
import { SITE } from "../site.js";
import { getAllEntries } from "../lib/content.js";

export async function GET(context) {
  const items = await getAllEntries();
  return rss({
    title: SITE.name,
    description: SITE.description,
    site: context.site,
    items: items.map((e) => ({ title: e.title, description: e.description, pubDate: e.date, link: e.url, categories: e.tags })),
  });
}
