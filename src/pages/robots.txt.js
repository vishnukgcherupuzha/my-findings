import { SITE } from "../site.js";

// Policy: allow search engines AND AI crawlers (training + answer engines) so content gets cited.
// To opt out of AI training only, change "Allow" to "Disallow" for GPTBot, ClaudeBot, Google-Extended, CCBot, Applebot-Extended, meta-externalagent.
const AI_BOTS = [
  "GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User",
  "Google-Extended", "Applebot-Extended", "CCBot", "meta-externalagent", "Amazonbot", "Bytespider", "DuckAssistBot", "MistralAI-User",
];

export function GET() {
  const body = [
    "User-agent: *",
    "Allow: /",
    "Disallow: /api/",
    "Disallow: /admin",
    "",
    ...AI_BOTS.flatMap((b) => [`User-agent: ${b}`, "Allow: /", "Disallow: /api/", "Disallow: /admin", ""]),
    `Sitemap: ${SITE.url}/sitemap-index.xml`,
    "",
  ].join("\n");
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
