// All copy and numbers for Finding #004. Components render from this file only.
// Typed with JSDoc (the site is plain JS + Vite; no TS build step).

/** @typedef {"student"|"junior"|"mid"|"senior"|"lead"|"non"} RoleId */
/** @typedef {"fullstack"|"frontend"|"backend"|"mobile"|"desktop"|"embedded"|"games"|"data"|"ml"|"devops"|"security"|"qa"|"platform"|"architect"|"blockchain"} AreaId */
/** @typedef {"auto"|"chat"|"agents"} AiUseId */
/** @typedef {{ title: string, line: string }} Skill */
/** @typedef {[number, number, number, number, number]} Day  typing, directing (prompting, steering, testing AI output), designing, talking, fixing */
/**
 * @typedef {{ id: RoleId, label: string, sub: string, rung2016: string|null, rung2036: string,
 *   next: Skill, skills: [Skill, Skill], day: Record<2016|2026|2036, Day> }} Role
 */
/** @typedef {{ id: string, name: string, short?: string, line: string, tag?: "FADING"|"NEW" }} Rung */

export const SLUG = "your-rung-2036";
export const TITLE = "Where's Your Rung in 2036?";

export const COPY = {
  eyebrow: "Finding #004 · AI and jobs",
  headline: { a: "Where's", it: "your", b: "rung in", hl: "2036?" },
  reset: "Reset all answers",
  intro: "Tell me what you do today. I'll show you where your job sits on the coder ladder in 10 years, what your day will look like, and the next rung to aim for.",
  resultLabel: "Your 2036 rung",
  tapsLeft: (n) => (n === 0 ? "All set. Scroll down to see your ladder" : `${n} tap${n > 1 ? "s" : ""} to go`),
  statTyping: "Typing code, 2016 → 2036",
  statDeciding: "Deciding & talking",
  copyBtn: "Copy my result",
  copied: "Copied",
  imageBtn: "Download share image",
  imageBusy: "Creating image...",
  shareText: (role, area, rung) => `${role}${area ? ` (${area})` : ""} → 2036: ${rung}. Where's your rung? Finding #004 by vshnoooooo`,
  aiNote: {
    agentsEarly: "You're early. Your 2026 already looks like most people's 2036.",
    agentsAhead: "Agent-first already? That puts you ahead of most people on your rung.",
    chat: "You're in the middle of the pack. The next step is letting agents do whole tasks.",
    auto: "Heads up: you're behind the curve. Try handing a whole task to an agent this week.",
  },
  ladder: { eyebrow: "Your ladder", pre: "The ladder is getting", it: "rebuilt", old: "2016 · The old ladder", neu: "2036 · The new ladder · my guess", side: "New side doors onto the ladder:", you: "You" },
  day: { eyebrow: "Your 9 to 5", pre: "Less typing, more", it: "deciding", you: "you", guess: "my guess" },
  next: { eyebrow: "What to do about it", pre: "Your next rung and", it: "3 skills", post: "to grab", label: "Next rung", noArea: { title: "Pick your area above", line: "for one more skill made for your kind of work." } },
  entry: { eyebrow: "If agents write the code…", pre: "…what becomes", it: "entry level?" },
  entryCards: [
    { title: "Reading beats writing", line: "You still need to understand code, the way you read a contract you didn't draft. You just won't be paid to type it." },
    { title: "Own something small but whole", line: "Beginners ship a tiny tool to real users, with agents building it, and learn by reviewing and fixing the agents' work." },
    { title: "New side doors", line: "Testers become checkers of AI work. Support people learn how systems break. A nurse or accountant builds tools for their own field." },
  ],
  warning: {
    stat: "19% → 14%",
    lead: "The honest part:",
    text: "the bottom rung is shrinking right now. Coder job ads for people with 0–2 years' experience fell from about 19% to 14% of all coder ads (2022 → 2026). Employers still hire developers, they just stopped hiring people to learn on the job. So start building the 'Builder' skills before your first job, not after.",
  },
  link: { pre: "In Finding #001,", job: "Software Engineer", mid: "scored 55%. That's how many of the", it: "tasks", post: "robots can take on. This page shows what the job turns into instead.", btn: "See all 270 jobs →", to: "/ai-jobs" },
  privacy: "Just for fun: nothing you pick is saved or sent anywhere.",
  method: "~ The 2036 ladder and every day bar are my estimates, not data. They're informed by: US BLS 2024–34 projections; the Stanford Digital Economy Lab on early-career jobs; Northeastern/IZA (2026) on junior vacancies; Burning Glass entry-level postings; METR's agent and developer-productivity studies; reported shares of AI-written code at Google and AI labs. Work areas follow the Stack Overflow 2025 Developer Survey's developer types. Your AI-use answer nudges your 2026 bar.",
};

export const PICKERS = [
  { id: "role", q: "What do you do today?", hint: "Pick the closest one." },
  { id: "area", q: "What kind of work?", hint: "Or the area you want to go into." },
  { id: "ai", q: "How do you use AI right now?", hint: "Be honest, nobody's watching." },
];

/** @type {Role[]} */
export const ROLES = [
  { id: "student", label: "Student / graduate", sub: "not working yet", rung2016: "trainee", rung2036: "builder",
    next: { title: "Builder", line: "Get hired by showing a small product you shipped with agents, not a list of courses." },
    skills: [{ title: "Read code fluently", line: "Even if you rarely write it, you must spot what's wrong." }, { title: "Ship one real thing", line: "A tiny app real people use beats ten tutorials." }],
    day: { 2016: [55, 0, 10, 10, 25], 2026: [20, 15, 30, 20, 15], 2036: [1, 2, 60, 30, 7] } },
  { id: "junior", label: "Junior developer", sub: "0–2 years", rung2016: "junior", rung2036: "builder",
    next: { title: "Agent lead", line: "Stop being the person who types the ticket. Become the person who owns the feature." },
    skills: [{ title: "Review like a detective", line: "Find the bug the agent hid in confident-looking code." }, { title: "Own something end to end", line: "Idea, build, release, users: all yours, even if it's small." }],
    day: { 2016: [55, 0, 10, 10, 25], 2026: [20, 15, 35, 15, 15], 2036: [1, 3, 64, 25, 7] } },
  { id: "mid", label: "Mid-level developer", sub: "3–6 years", rung2016: "mid", rung2036: "agentlead",
    next: { title: "System owner", line: "Move from 'my feature works' to 'the whole system is safe, fast and cheap'." },
    skills: [{ title: "Run agents in parallel", line: "Several agents, one feature, no chaos." }, { title: "Write unmissable specs", line: "So clear an agent can't misunderstand them." }],
    day: { 2016: [45, 0, 20, 15, 20], 2026: [12, 12, 46, 20, 10], 2036: [0, 2, 68, 25, 5] } },
  { id: "senior", label: "Senior developer", sub: "6+ years", rung2016: "senior", rung2036: "owner",
    next: { title: "Direction", line: "Decide what gets built and why, not only how." },
    skills: [{ title: "Think in failures", line: "Security, cost and what happens when it breaks." }, { title: "Make architecture calls", line: "And explain the trade-offs to non-engineers." }],
    day: { 2016: [40, 0, 25, 20, 15], 2026: [6, 8, 51, 25, 10], 2036: [0, 2, 66, 28, 4] } },
  { id: "lead", label: "Tech lead / Principal", sub: "sets direction", rung2016: "lead", rung2036: "direction",
    next: { title: "Stay on top", line: "Your rung survives. The risk is a team with no juniors coming up behind you." },
    skills: [{ title: "Pick the right problem", line: "When building is cheap, choosing is the job." }, { title: "Grow people anyway", line: "Create the learning rung your company stopped hiring for." }],
    day: { 2016: [25, 0, 30, 35, 10], 2026: [3, 5, 52, 35, 5], 2036: [0, 1, 63, 33, 3] } },
  { id: "non", label: "I don't code", sub: "another field", rung2016: null, rung2036: "domain",
    next: { title: "Domain builder", line: "Use agents to build tools for your own field. Your know-how is the entry ticket." },
    skills: [{ title: "Turn know-how into tools", line: "You know the problem better than any coder." }, { title: "Learn code basics", line: "Enough to read it and tell when it's wrong." }],
    day: { 2016: [0, 0, 40, 50, 10], 2026: [5, 15, 40, 35, 5], 2036: [0, 3, 62, 30, 5] } },
];

/** Based on Stack Overflow Developer Survey 2025 developer types. @type {{ id: AreaId, label: string, skill: Skill }[]} */
export const AREAS = [
  { id: "fullstack", label: "Full-stack", skill: { title: "Glue the whole thing", line: "Agents build each layer. You make sure front, back and data actually fit." } },
  { id: "frontend", label: "Frontend", skill: { title: "Taste and real users", line: "Agents build screens fast. Knowing which one people love is you." } },
  { id: "backend", label: "Backend", skill: { title: "Data and contracts", line: "Data models and APIs an agent can't guess from a ticket." } },
  { id: "mobile", label: "Mobile", skill: { title: "Device reality", line: "Battery, offline, app stores: the messy real world." } },
  { id: "desktop", label: "Desktop / Enterprise apps", skill: { title: "Legacy whisperer", line: "Old systems nobody documented. Agents need you to explain them." } },
  { id: "embedded", label: "Embedded / IoT", skill: { title: "Hardware truth", line: "Timing, memory and real devices. Wrong code here breaks physical things." } },
  { id: "games", label: "Games", skill: { title: "Feel and fun", line: "Agents can build mechanics. Knowing what feels good to play is human." } },
  { id: "data", label: "Data engineering", skill: { title: "Smell a wrong number", line: "Agents produce pipelines and charts confidently, even wrong ones." } },
  { id: "ml", label: "AI / ML engineering", skill: { title: "Evals, not vibes", line: "Measure whether the model is actually right, cheap and safe." } },
  { id: "devops", label: "DevOps / Cloud / SRE", skill: { title: "Cost and incidents", line: "Agents can spin up servers. Someone must stop the bill exploding." } },
  { id: "security", label: "Security", skill: { title: "Attack the agents", line: "AI-written code and AI agents are the new attack surface." } },
  { id: "qa", label: "QA / Testing", skill: { title: "Verify AI work", line: "Testing turns into checking whether AI output is correct." } },
  { id: "platform", label: "Platform / Dev tools", skill: { title: "Build the agent's road", line: "Guardrails, CI and tooling that let a team of agents ship safely." } },
  { id: "architect", label: "Architect", skill: { title: "Boundaries that last", line: "Agents follow the shape you give a system. Get the shape right." } },
  { id: "blockchain", label: "Blockchain / Fintech", skill: { title: "Money can't be undone", line: "Rules, audits and code where one bug costs real money." } },
];

/** shift: points moved from reviewing to typing in the 2026 bar (negative = typing to reviewing). */
/** @type {{ id: AiUseId, label: string, sub: string, shift: number }[]} */
export const AI_USE = [
  { id: "auto", label: "Autocomplete", sub: "it finishes my lines", shift: 10 },
  { id: "chat", label: "Chat helper", sub: "I ask, then copy", shift: 0 },
  { id: "agents", label: "Agents do most of it", sub: "I prompt, steer and test", shift: -8 },
];

/** Bottom to top. @type {Rung[]} */
export const LADDER_2016 = [
  { id: "trainee", name: "Trainee", line: "learns by writing small bits of code", tag: "FADING" },
  { id: "junior", name: "Junior developer", line: "turns tickets into code", tag: "FADING" },
  { id: "mid", name: "Mid-level developer", line: "owns features, writes most code" },
  { id: "senior", name: "Senior developer", line: "owns systems and code quality" },
  { id: "lead", name: "Tech lead / Principal", line: "sets technical direction" },
];

/** Bottom to top. @type {Rung[]} */
export const LADDER_2036 = [
  { id: "builder", name: "Builder", line: "ships small, whole things with agents", tag: "NEW" },
  { id: "agentlead", name: "Agent lead", line: "hands whole jobs to AI, owns a feature to real users", tag: "NEW" },
  { id: "owner", name: "System owner", line: "architecture, security, cost, reliability" },
  { id: "direction", name: "Direction", line: "what to build, which bets, people" },
];

/** @type {Rung[]} */
export const SIDE_DOORS = [
  { id: "domain", name: "Side door: Domain builder", short: "Domain builder", line: "a nurse, accountant or teacher building tools for their field", tag: "NEW" },
];

export const DAY_CATEGORIES = [
  { id: "typing", label: "Typing code", color: "#9AAA88" },
  { id: "reviewing", label: "Directing & checking AI", color: "#CBF53D" },
  { id: "designing", label: "Designing, deciding & owning", color: "#7FB7A4" },
  { id: "talking", label: "Talking to people", color: "#E8B04B" },
  { id: "fixing", label: "Fixing & firefighting", color: "#D2553F" },
];

export const YEARS = [2016, 2026, 2036];

/** Name of a 2036 rung (or side door) by id. */
export const rungName = (id) => { const r = [...LADDER_2036, ...SIDE_DOORS].find((x) => x.id === id); return r?.short ?? r?.name; };

/** 2026 bar nudged by AI use: move points between typing and reviewing, typing >= 2, reviewing >= 0. */
export function dayFor(role, year, aiId) {
  const d = [...role.day[year]];
  const ai = AI_USE.find((a) => a.id === aiId);
  if (year !== 2026 || !ai?.shift) return d;
  const move = ai.shift > 0 ? Math.min(ai.shift, d[1]) : -Math.min(-ai.shift, d[0] - 2);
  d[0] += move; d[1] -= move;
  return d;
}
