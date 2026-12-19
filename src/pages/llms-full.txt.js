import { SITE } from "../site.js";
import { getAllEntries } from "../lib/content.js";

export async function GET() {
  const all = (await getAllEntries()).filter((e) => e.kind === "article");
  const body = [`# ${SITE.name}: full articles`, ""].concat(
    all.map((e) => `---\n\n# ${e.title}\n\nURL: ${SITE.url}${e.url}\nPublished: ${e.date.toISOString().slice(0, 10)}\n\n${e.body.replace(/^import .*$/gm, "").trim()}\n`)
  ).join("\n");
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
