import { useState } from "react";
import { CONNECTORS, RULES } from "./data";

export const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;

export function useCopy() {
  const [copied, setCopied] = useState("");
  const copy = async (text, id = "x") => {
    try { await navigator.clipboard.writeText(text); setCopied(id); setTimeout(() => setCopied(""), 1600); } catch { /* blocked */ }
  };
  return [copied, copy];
}

const TIPS = {
  Cooking: "Show the finished dish in the first 2 seconds. Keep hands and food in frame.",
  Fitness: "Show the rep count on screen. Never cut mid-rep.",
  Gaming: "Keep game sound under my voice. Zoom in on the key moment.",
  "Tech explainers": "Zoom in on the key word. Show screens big enough to read on a phone.",
  Travel: "Add a location label the first time a place appears. Let the views breathe.",
};
const RULE_CHECKS = {
  silence: "No silence longer than 0.4s is left",
  repeats: "No repeated words or retakes are left",
  captions: "Captions are readable on a phone and never cover my face",
  loudness: "Loudness measures −14 LUFS (±1)",
  logo: "Logo shows in the last 2 seconds",
};

export const slugify = (s) => {
  const x = (s || "my").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "my";
  return /^(claude|anthropic)/.test(x) ? `my-${x}` : x;
};

export function buildPlan(o) {
  const niche = o.niche === "Custom" ? (o.custom.trim() || "My niche") : o.niche;
  const name = `${slugify(niche)}-video-editor`;
  const rules = [...RULES.filter((r) => o.rules[r.id]).map((r) => r.text), ...o.extra.split("\n").map((l) => l.trim()).filter(Boolean)];
  const conns = CONNECTORS.filter((c) => o.conns[c.id]);
  const transcribeWith = conns.find((c) => c.id === "opusclip" || c.id === "elevenlabs");
  const tip = TIPS[o.niche];
  const theme = o.dark ? "dark" : "light";

  const agents = [
    o.conns.vidiq && { file: "researcher", job: "Uses vidIQ to suggest a title and hook before editing starts.", when: "First, once" },
    { file: "transcriber", job: `Turns speech into timed text${transcribeWith ? ` using ${transcribeWith.name}` : ""}.`, when: "First, per clip" },
    { file: "cut-planner", job: "Writes the list of start and end times to remove, following the rules.", when: "In parallel, one per clip" },
    { file: "scene-designer", job: `Writes titles and captions as code in the ${theme} theme with ${o.color}.`, when: "In parallel, one per clip" },
    o.conns.elevenlabs && { file: "voice", job: "Makes voiceover lines with ElevenLabs where the skill asks for them.", when: "In parallel, if needed" },
    { file: "renderer", job: "Cuts with FFmpeg and renders the scenes into video.", when: "One at a time (uses the whole CPU)" },
    { file: "reviewer", job: "Grabs stills, checks the review checklist and lists fixes. Never the agent that designed the scene.", when: "After each render" },
    { file: "cover-designer", job: "Makes the thumbnail in the same look.", when: "Last" },
  ].filter(Boolean);

  const skill = `---
name: ${name}
description: Edits raw ${niche.toLowerCase()} clips into finished ${o.length.replace(/s$/, "").replace(" ", "-")} videos using my house rules. Use when I ask to edit, cut, caption, render or review a ${niche.toLowerCase()} video.
---

# ${niche} video editor

## When to use
- I ask you to edit, cut, caption, render or review a ${niche.toLowerCase()} video.
- Raw clips are in \`./raw/\`.

## Inputs
- Raw clips: \`./raw/\` (never change these files)
- Target length: ${o.length}
- Look: ${theme} theme, accent colour ${o.color}
- Connectors: ${conns.length ? conns.map((c) => `${c.name} (${c.for})`).join(", ") : "none. Transcribe and edit locally."}

## The rules
${rules.length ? rules.map((r, i) => `${i + 1}. ${r}`).join("\n") : "1. Keep it simple and follow the look above."}${tip ? `\n${rules.length + 1}. ${tip}` : ""}

## Step-by-step workflow
1. Transcribe each clip into timed text${transcribeWith ? ` with ${transcribeWith.name}` : ""}.
2. Write a cut plan for each clip: a list of start and end times to remove, following The rules. Save it to \`./cuts/<clip>.json\`.
3. Cut each clip with FFmpeg using its cut plan.
4. Design titles and captions as code, in the look above.
5. Show me 3 stills before the final render. Wait for my OK.
6. Render one clip at a time.
7. Review: grab a still every 5 seconds, look at each one, check the review checklist, fix problems and render again.
8. Make the cover image in the same look.
9. Save finished videos to \`./out/\` and list everything you changed.

## Review checklist
- [ ] Length is within 10% of ${o.length}
${RULES.filter((r) => o.rules[r.id]).map((r) => `- [ ] ${RULE_CHECKS[r.id]}`).join("\n")}${RULES.some((r) => o.rules[r.id]) ? "\n" : ""}- [ ] Colours match ${o.color} and the ${theme} theme
- [ ] I looked at the stills myself, not just the code

## Don'ts
- Don't change or delete anything in \`./raw/\`.
- Don't add words I didn't say.
- Don't add music, effects or fonts that aren't in this file.
- Don't do the final render before I approve the stills.
- Don't let the agent that designed a scene review it.
`;

  const tree = [
    `${name}/`,
    "├── .claude-plugin/",
    "│   └── plugin.json",
    "├── skills/",
    `│   └── ${name}/`,
    "│       └── SKILL.md",
    `${conns.length ? "├" : "└"}── agents/`,
    ...agents.map((a, i) => `${conns.length ? "│" : " "}   ${i === agents.length - 1 ? "└" : "├"}── ${a.file}.md`),
    ...(conns.length ? ["└── .mcp.json"] : []),
  ].join("\n");

  const manifest = JSON.stringify({ name, description: `Edits ${niche.toLowerCase()} videos with my rules and crew`, version: "1.0.0", author: { name: "Your name" } }, null, 2);
  const mcp = conns.length ? JSON.stringify({ mcpServers: Object.fromEntries(conns.map((c) => [c.id, { type: "http", url: c.url }])) }, null, 2) : "";
  return { name, skill, agents, tree, manifest, mcp };
}

