import { SITE } from "../site.js";
import { getAllEntries } from "../lib/content.js";

// Page code that isn't text: imports, exports, one-line {expressions} and component tags. Code samples are left alone.
const prose = (body) => body.split(/(^```[^]*?^```)/m).map((part, i) => (i % 2 ? part : part.replace(/^(?:import|export) .*$/gm, "").replace(/^\{.*\}$/gm, "").replace(/^<[A-Z]\w*\b(?:(?!>$)[^])*?\/>$/gm, "").replace(/^<\/?[A-Z]\w*>$/gm, ""))).join("").replace(/\n{3,}/g, "\n\n").trim();

export async function GET() {
  const all = (await getAllEntries()).filter((e) => e.kind === "article");
  const body = [`# ${SITE.name}: full articles`, ""].concat(
    all.map((e) => `---\n\n# ${e.title}\n\nURL: ${SITE.url}${e.url}\nPublished: ${e.date.toISOString().slice(0, 10)}\n\n${prose(e.body)}\n`)
  ).join("\n");
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
