import rss from "@astrojs/rss";
import { SITE } from "../site.js";
import { getAllEntries } from "../lib/content.js";

// Articles and findings, newest first. Links match the canonical URLs (no trailing slash, see astro.config.mjs).
export async function GET(context) {
  const items = await getAllEntries();
  const feedUrl = new URL("/rss.xml", context.site).href;
  return rss({
    title: SITE.name,
    description: SITE.description,
    site: context.site,
    trailingSlash: false,
    xmlns: { atom: "http://www.w3.org/2005/Atom" },
    customData: [
      `<language>en-gb</language>`,
      `<lastBuildDate>${new Date().toUTCString()}</lastBuildDate>`,
      `<atom:link href="${feedUrl}" rel="self" type="application/rss+xml"/>`,
    ].join(""),
    items: items.map((e) => ({ title: e.title, description: e.description, pubDate: e.date, link: e.url, categories: e.tags, author: `${SITE.email} (${SITE.author})` })),
  });
}
