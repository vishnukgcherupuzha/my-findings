// Finding #006 content. One running example: a raw 60-second talking-head clip, "What is MCP?".
// The transcript is a realistic fake. Swap frame placeholders for real stills in /public/findings/006/.

export const CLIP = { title: "Raw clip: What is MCP?", length: 60 };

// Set `src` to e.g. "/findings/006/frame-02.jpg" to swap a placeholder for a real still.
export const FRAMES = [
  { t: 2, pose: "offcam", note: "Looking off camera", src: null },
  { t: 8, pose: "talk", note: "Talking", src: null },
  { t: 15, pose: "pause", note: "Long pause", src: null },
  { t: 31, pose: "oops", note: "Retake moment", src: null },
  { t: 52, pose: "smile", note: "Big finish", src: null },
];

export const SECTIONS = [
  { id: "two-editors", label: "Two editors, one clip", title: "Mouse or words?", sub: "Same clip. One editor drags. The other one types.",
    happened: "Almost every editing job can be done with words now. The only bits that still need you are about taste: which take feels best, which song fits. The AI can do them, but it's guessing what you like." },
  { id: "what-ai-sees", label: "What the AI actually sees", title: "The AI never watched it", sub: "It got a script with timestamps, a silence map and five snapshots. That's it.",
    happened: "Step 1, transcription: speech becomes timed text (who said what, and when). Step 2, the cut plan: a list of start and end times to remove. Step 3, FFmpeg (a free program that cuts and joins video) does the actual cutting. Nobody needed to watch the clip." },
  { id: "video-is-code", label: "Your video is code now", title: "A scene is a text file", sub: "Change a word in the file, and the video changes.",
    happened: "Titles and motion graphics are built like little web pages (HTML, CSS and JavaScript, or React). A renderer takes a photo of the page 30 times a second and stitches the photos into video. FFmpeg then handles cutting, joining, sound and export. Because the edit is just text, you can copy it, keep old versions and reuse it on your next video." },
  { id: "the-kitchen", label: "Skill, connector, plugin: the kitchen", title: "Welcome to the kitchen", sub: "Five words everyone mixes up. One kitchen to sort them out.",
    happened: "A skill is a recipe the AI reads when the job matches. A connector (an MCP server) gives it hands to reach other apps. An agent is a cook with one job. A hook is a timer that always goes off. A plugin is the whole kitchen in one box, so a friend can install it in one go." },
  { id: "meet-the-crew", label: "Meet the crew", title: "Six cooks, one video", sub: "This is my real AI edit pipeline. Can you run it?",
    happened: "Cut planning and scene design run side by side, one cook per clip. Rendering waits its turn, because it eats the whole computer. And the reviewer is never the cook who designed the scene: fresh eyes catch what tired eyes miss." },
  { id: "famous-tools", label: "The famous skills and connectors", title: "The tools people actually use", sub: "Seven names you'll keep hearing. What each one is for, and what it isn't.",
    happened: "Skills teach the AI how to make things (Remotion, HyperFrames, motion skills, ffmpeg-skill). Connectors let it use other services (OpusClip, ElevenLabs, vidIQ). Most good setups use a couple of each, not all of them." },
  { id: "why-not-stunning", label: "Why yours doesn't look stunning", title: "It's the brief, not the bot", sub: "Same clip, three ways to ask. One wins every time.",
    happened: "The best brief says who it's for, how long, what pace, what to cut, what it should look like, and when to stop and show you. Vague asks get average results. Kitchen-sink asks get a mess." },
  { id: "build-plugin", label: "Build your own niche video plugin", title: "Make your own crew", sub: "Pick your niche and your rules. Walk away with a real SKILL.md.",
    happened: "You just wrote a rulebook. Save it as a skill and every edit follows the same rules, on clip 1 and clip 50. That's the whole trick behind AI editing at scale." },
];

// Section 1. "words" = can be done by writing instructions. taste = both answers count.
export const JOBS = [
  { id: "j1", text: "Cut the umms", why: "Find “umm” in the transcript, cut those times." },
  { id: "j2", text: "Remove a retake", why: "“Let me say that again” is easy to spot in text." },
  { id: "j3", text: "Pick the best take", taste: true, why: "The AI can pick, but “best” is your taste." },
  { id: "j4", text: "Colour match two cameras", why: "A colour filter is a line of settings." },
  { id: "j5", text: "Add captions", why: "Captions are just the transcript, on screen." },
  { id: "j6", text: "Zoom in on a key word", why: "“Zoom 110% when I say USB-C” is a rule." },
  { id: "j7", text: "Level the loudness", why: "“Make it −14 LUFS” (a standard loudness) is one number." },
  { id: "j8", text: "Choose music that fits the mood", taste: true, why: "The AI can search, but the mood is yours." },
];
export const BUCKETS = ["Needs a mouse", "Needs words"];

export const COMPARE = [
  ["Who does the work", "You, frame by frame", "A crew of AI helpers, following your rules"],
  ["What the editor touches", "A timeline", "A transcript, a rulebook and code"],
  ["How you fix a mistake", "Drag the clip again", "Rewrite the rule, run it again"],
  ["How it scales", "One video at a time", "50 videos with the same rules"],
];

// Section 2. kind: speech | silence | filler. cut = should be removed.
export const TRANSCRIPT = [
  { id: "l1", s: 0.0, e: 2.4, text: "Okay, is it recording? Yeah, okay.", kind: "speech", cut: true, why: "Setup chatter" },
  { id: "l2", s: 2.4, e: 6.1, text: "So what is MCP? MCP is the Model Contact… no.", kind: "speech", cut: true, why: "Stumble" },
  { id: "l3", s: 6.1, e: 10.0, text: "So what is MCP? MCP is the Model Context Protocol.", kind: "speech", cut: false },
  { id: "l4", s: 10.0, e: 13.8, text: "Think of it like a USB-C port for AI.", kind: "speech", cut: false },
  { id: "l5", s: 13.8, e: 17.9, text: "[4.1 seconds of silence]", kind: "silence", cut: true, why: "Long pause" },
  { id: "l6", s: 17.9, e: 19.2, text: "So, so, so…", kind: "filler", cut: true, why: "Repeated words" },
  { id: "l7", s: 19.2, e: 24.6, text: "It lets an AI plug into your other apps, like your calendar or your files.", kind: "speech", cut: false },
  { id: "l8", s: 24.6, e: 30.2, text: "Before MCP, every app needed its own, um, its own special… thing.", kind: "speech", cut: true, why: "Bad take" },
  { id: "l9", s: 30.2, e: 34.0, text: "Wait, let me say that again.", kind: "speech", cut: true, why: "Retake marker" },
  { id: "l10", s: 34.0, e: 40.5, text: "Before MCP, every app needed its own custom plug. Now there's one standard.", kind: "speech", cut: false },
  { id: "l11", s: 40.5, e: 47.2, text: "So one AI can talk to Gmail, Notion and YouTube, all through the same door.", kind: "speech", cut: false },
  { id: "l12", s: 47.2, e: 49.6, text: "Umm… uhh…", kind: "filler", cut: true, why: "Filler" },
  { id: "l13", s: 49.6, e: 56.0, text: "That's MCP. One plug, every tool.", kind: "speech", cut: false },
  { id: "l14", s: 56.0, e: 58.1, text: "Follow for part two.", kind: "speech", cut: false },
  { id: "l15", s: 58.1, e: 60.0, text: "Can I stop it now?", kind: "speech", cut: true, why: "End chatter" },
];

// Section 3
export const SCENE_DEFAULT = { word: "MCP", color: "#CBF53D", at: 1.5 };
export const SCENE_SWATCHES = ["#CBF53D", "#7FB7A4", "#E8B04B", "#C9B6F2", "#F4A3A3", "#9FD0F0"];
export const SCENE_QUIZ = { key: "scene", q: "You just changed the video. What actually changed?", options: ["A few values in a text file", "Every pixel, by hand", "Nothing, you'd need to re-film"], answer: "A few values in a text file" };

// Section 4
export const KITCHEN = [
  { id: "Skill", short: "The recipe", body: "A folder with a SKILL.md file of instructions. The AI loads it when the job matches." },
  { id: "Connector", short: "Hands that reach other apps", body: "An MCP server. It lets the AI use transcription, voice or YouTube data." },
  { id: "Agent", short: "A cook with one job", body: "A subagent. Works in its own space and reports back when done." },
  { id: "Hook", short: "A kitchen timer", body: "Something that always happens automatically, every single time." },
  { id: "Plugin", short: "The whole kitchen in a box", body: "Skills + agents + hooks + MCP servers, installable in one go." },
];
export const KITCHEN_JOBS = [
  { key: "k1", text: "Always cut silences over 0.4s", answer: "Skill" },
  { key: "k2", text: "Get a transcript from OpusClip", answer: "Connector" },
  { key: "k3", text: "Design scene 3 while scene 2 renders", answer: "Agent" },
  { key: "k4", text: "Share my whole setup with a friend", answer: "Plugin" },
  { key: "k5", text: "Check loudness after every render, automatically", answer: "Hook" },
  { key: "k6", text: "Know my brand colours and fonts every time", answer: "Skill" },
];

// Section 5
export const CREW = [
  { id: "transcriber", name: "Transcriber", job: "Turns speech into timed text" },
  { id: "cut-planner", name: "Cut planner", job: "Lists the start and end times to remove" },
  { id: "scene-designer", name: "Scene designer", job: "Writes titles and graphics as code" },
  { id: "renderer", name: "Renderer", job: "Turns the code into real video" },
  { id: "reviewer", name: "Reviewer", job: "Checks stills, captions and sound" },
  { id: "cover-designer", name: "Cover designer", job: "Makes the thumbnail" },
];
export const CREW_SHUFFLED = ["renderer", "cover-designer", "transcriber", "reviewer", "scene-designer", "cut-planner"];
export const PARALLEL = ["cut-planner", "scene-designer"];

// Section 6. Only verified links. Checked December 2026.
export const TOOLS = [
  { name: "Remotion", type: "Plugin", what: "Make videos with React code.",
    use: "Explainers, data videos, templates you reuse every week.", dont: "Quick trims of a talking-head clip.",
    install: ["claude plugin marketplace add remotion-dev/claude-code-plugin", "claude plugin install remotion@remotion"], alt: "npx skills add remotion-dev/skills",
    links: [["Skills docs", "https://www.remotion.dev/docs/ai/skills"], ["Claude Code plugin", "https://www.remotion.dev/docs/ai/claude-code-plugin"]] },
  { name: "HyperFrames by HeyGen", type: "Skill", what: "Turn HTML into video. Built for agents.",
    use: "Titles, lower thirds and motion graphics written as web pages.", dont: "Cutting or cleaning up your raw footage.",
    install: ["npx skills add heygen-com/hyperframes"],
    links: [["GitHub", "https://github.com/heygen-com/hyperframes"], ["Docs", "https://www.heygen.com/docs/hyperframes-overview"]] },
  { name: "Motion skills by iart.ai", type: "Community skill", what: "Packs for explainers, kinetic type, TikTok/Reels, data animation and maps.",
    use: "Getting a ready-made style for a type of video.", dont: "A look nobody else has. Bring your own rules too.",
    install: ["npx skills add iart-ai/tiktok-video-skills"], installNote: "Example pack. See the hub for the others.",
    links: [["Hub", "https://github.com/iart-ai/motion-skills"]] },
  { name: "ffmpeg-skill", type: "Community skill", what: "Cut, reframe, captions, loudness and exports. Checks its own output and runs on your computer.",
    use: "The boring, important bits: cuts, sound levels, formats.", dont: "Fancy animated graphics.",
    install: ["npx ffmpeg-skill"],
    links: [["GitHub", "https://github.com/kajisho5/ffmpeg-skill"]] },
  { name: "OpusClip MCP", type: "MCP connector", what: "Clip long videos, captions, reframing and transcripts.",
    use: "Turning one long video into lots of Shorts.", dont: "Precise, frame-perfect custom edits.",
    install: ["claude mcp add --transport http opusclip https://mcp.opus.pro/mcp"],
    links: [["OpusClip MCP", "https://www.opus.pro/mcp"]] },
  { name: "ElevenLabs MCP", type: "MCP connector", what: "Voiceover, voice cloning and transcription.",
    use: "A voiceover in your own voice, or clean transcripts.", dont: "Fixing a noisy recording. Record clean instead.",
    server: "https://api.elevenlabs.io/v1/mcp",
    links: [["Hosted MCP docs", "https://elevenlabs.io/docs/eleven-agents/operate/hosted-mcp"]],
    later: ["I later tried this at home:", "Why am I renting my own voice?", "/why-rent-my-voice"] },
  { name: "vidIQ MCP", type: "MCP connector", what: "YouTube research: keywords, trends, competitors and titles.",
    use: "Picking a topic and a title before you film.", dont: "Editing. It researches, it doesn't cut.",
    server: "https://mcp.vidiq.com/mcp",
    links: [["vidIQ MCP", "https://vidiq.com/mcp/"]] },
];
export const LEARN_MORE = [
  ["Agent Skills standard", "https://agentskills.io/specification"],
  ["Example skills", "https://github.com/anthropics/skills"],
  ["Claude Code features overview", "https://code.claude.com/docs/en/features-overview"],
  ["Plugins reference", "https://code.claude.com/docs/en/plugins-reference"],
];
export const TOOL_QUIZ = { key: "tool", q: "You want a voiceover in your own voice. Which one do you plug in?", options: ["vidIQ MCP", "ElevenLabs MCP", "ffmpeg-skill"], answer: "ElevenLabs MCP" };

// Section 7. best = index of the specific brief.
export const BRIEFS = [
  { key: "b1", goal: "Turn the MCP clip into a Short", options: [
    "Make it look good and go viral.",
    "45-second Short for total beginners. Cut silences over 0.4s, retakes and filler words. Dark theme, lime accent, big captions. Calm pace, one zoom on “USB-C”. Show me 3 stills before you render.",
    "Make it cinematic and minimal but also loud and funny, add 12 effects, trending music, 3D text, glitch transitions, emojis everywhere, make it 15 seconds but keep everything.",
  ], best: 1 },
  { key: "b2", goal: "Add motion graphics", options: [
    "Animate every word, add particles, lens flares, five fonts, shake on every beat. Make it feel like Marvel, Apple and MrBeast at once.",
    "Add some cool animations.",
    "One title card at 0:03 saying “What is MCP?” in Inter Bold, lime on near-black. A simple plug-and-socket drawing at 0:10. Match these 2 reference stills. Never more than 2 things moving at once.",
  ], best: 2 },
  { key: "b3", goal: "Finish and check it", options: [
    "Render one 1080×1920 draft. Grab a frame every 5 seconds and check the captions don't cover my face. Check loudness is −14 LUFS. List anything you fixed.",
    "Render 10 versions in every size at once and pick the best one yourself.",
    "Render it and we're done.",
  ], best: 0 },
];
export const REASONS = [
  { title: "Vague prompt", fix: "Describe the outcome, the audience, the length and the pace." },
  { title: "No style reference", fix: "Give it 2–3 example videos or stills you love." },
  { title: "No rulebook", fix: "Put your rules in a skill so every edit follows them." },
  { title: "One-shot", fix: "Ask for review stills or a draft before the final render." },
  { title: "The AI can't see its render", fix: "Make it render a frame, look at it, then fix it. Deliver, then verify." },
  { title: "Bad source", fix: "AI can't rescue bad sound or dark footage well. Record clean." },
  { title: "Asking the AI for taste", fix: "Give it your taste: colours, fonts, a do and don't list." },
];

// Section 8
export const NICHES = ["Cooking", "Fitness", "Gaming", "Tech explainers", "Travel", "Custom"];
export const LENGTHS = ["30 seconds", "60 seconds", "3 minutes", "10 minutes"];
export const RULES = [
  { id: "silence", text: "Cut silences longer than 0.4s", on: true },
  { id: "repeats", text: "Cut repeated words and retakes", on: true },
  { id: "captions", text: "Captions on, big and readable", on: true },
  { id: "loudness", text: "Loudness at −14 LUFS", on: true },
  { id: "logo", text: "Logo at the end", on: true },
];
export const CONNECTORS = [
  { id: "opusclip", name: "OpusClip", for: "transcripts and clipping", url: "https://mcp.opus.pro/mcp" },
  { id: "elevenlabs", name: "ElevenLabs", for: "voiceover and transcription", url: "https://api.elevenlabs.io/v1/mcp" },
  { id: "vidiq", name: "vidIQ", for: "titles and topic research", url: "https://mcp.vidiq.com/mcp" },
];

export const SCORE_KEYS = [
  ...JOBS.map((j) => j.id), "cut", SCENE_QUIZ.key, ...KITCHEN_JOBS.map((k) => k.key), "order", "parallel", TOOL_QUIZ.key, ...BRIEFS.map((b) => b.key),
];
