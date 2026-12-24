import { SITE } from "../site.js";
import { getAllEntries } from "../lib/content.js";
import { CATEGORIES } from "../tools.js";
import { publicUrl } from "../brands.js";

// https://llmstxt.org : a plain-text map of the site for AI assistants.
export async function GET() {
  const all = await getAllEntries();
  const line = (e) => `- [${e.title}](${SITE.url}${e.url}): ${e.description}`;
  const body = [
    `# ${SITE.name}`,
    "",
    `> ${SITE.description} Written by ${SITE.author}.`,
    "",
    "Data and estimates are cited on each page. Full article text: " + `${SITE.url}/llms-full.txt`,
    "",
    "## Articles",
    ...all.filter((e) => e.kind === "article").map(line),
    "",
    "## Interactive tools",
    ...all.filter((e) => e.kind === "tool").map(line),
    "",
    ...CATEGORIES.flatMap((c) => [`## ${c.brand ? `${c.brand}: ${c.name}` : c.name} (run in the browser, no upload)`, ...c.tools.map((t) => `- [${t.name}](${publicUrl(t.url)}): ${t.description}`), ""]),
    "",
    "## Optional",
    `- [About](${SITE.url}/about): who writes this site and how research is done`,
    "",
  ].join("\n");
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
