// US list prices per month, checked December 2026 (before tax).
// `annual` = effective monthly price when billed yearly, only where the vendor offers it.
export const CHECKED = "18 Dec 2026";

export const CATEGORIES = {
  chat: { label: "AI assistants", color: "#CBF53D" },
  code: { label: "Coding", color: "#9AAA88" },
  image: { label: "Image & video", color: "#E8B04B" },
  audio: { label: "Voice & music", color: "#7FB7A4" },
};

export const TOOLS = [
  { id: "chatgpt", name: "ChatGPT", by: "OpenAI", cat: "chat", plans: [
    { name: "Go", price: 8 }, { name: "Plus", price: 20 }, { name: "Pro 100", price: 100 }, { name: "Pro 200", price: 200 }, { name: "Pro 500", price: 500 },
  ] },
  { id: "claude", name: "Claude", by: "Anthropic", cat: "chat", plans: [
    { name: "Pro", price: 20, annual: 200 / 12 }, { name: "Max", price: 100 }, { name: "Ultra", price: 200 },
  ] },
  { id: "gemini", name: "Gemini", by: "Google AI", cat: "chat", plans: [
    { name: "AI Plus", price: 4.99 }, { name: "AI Pro", price: 19.99, annual: 199.99 / 12 }, { name: "Ultra 5x", price: 99.99 }, { name: "Ultra 20x", price: 199.99 },
  ] },
  { id: "perplexity", name: "Perplexity", by: "Perplexity", cat: "chat", plans: [{ name: "Pro", price: 20, annual: 17 }] },
  { id: "grok", name: "Grok", by: "xAI", cat: "chat", plans: [{ name: "Premium", price: 30 }] },
  { id: "m365", name: "Microsoft 365 Copilot", by: "Microsoft", cat: "chat", plans: [{ name: "Personal", price: 9.99 }, { name: "Premium", price: 19.99 }] },

  { id: "copilot", name: "GitHub Copilot", by: "GitHub", cat: "code", plans: [{ name: "Pro", price: 10 }, { name: "Pro+", price: 39 }, { name: "Max", price: 100 }] },
  { id: "cursor", name: "Cursor", by: "Cursor", cat: "code", plans: [{ name: "Plus", price: 8 }, { name: "Premium", price: 30 }, { name: "Super", price: 100 }] },

  { id: "midjourney", name: "Midjourney", by: "Midjourney", cat: "image", plans: [
    { name: "Basic", price: 10, annual: 8 }, { name: "Standard", price: 30, annual: 24 }, { name: "Pro", price: 60, annual: 48 }, { name: "Mega", price: 120, annual: 96 },
  ] },
  { id: "runway", name: "Runway", by: "Runway", cat: "image", plans: [
    { name: "Standard", price: 15, annual: 12 }, { name: "Pro", price: 35, annual: 28 }, { name: "Max", price: 95, annual: 76 },
  ] },

  { id: "elevenlabs", name: "ElevenLabs", by: "ElevenLabs", cat: "audio", plans: [{ name: "Starter", price: 6 }, { name: "Creator", price: 22 }, { name: "Pro", price: 99 }] },
  { id: "suno", name: "Suno", by: "Suno", cat: "audio", plans: [{ name: "Pro", price: 10, annual: 8 }, { name: "Premier", price: 30, annual: 24 }] },
];

// Rough conversions for display only. Local prices often differ (e.g. ChatGPT Plus is ₹1,999 in India).
export const CURRENCIES = [
  { code: "USD", symbol: "$", rate: 1 },
  { code: "GBP", symbol: "£", rate: 0.79 },
  { code: "INR", symbol: "₹", rate: 85 },
];

// Everyday things, priced in USD, for "that's the same as..." comparisons.
export const EQUIVALENTS = [
  { label: "cups of coffee", usd: 4.5 },
  { label: "Netflix Standard subscriptions", usd: 17.99 },
  { label: "plates of Kerala porotta + beef fry", usd: 2.4 },
  { label: "cinema tickets", usd: 12 },
];

export const PRESETS = [
  { name: "Curious", desc: "Just one assistant", pick: { chatgpt: "Plus" } },
  { name: "Developer", desc: "Chat + coding", pick: { claude: "Pro", copilot: "Pro" } },
  { name: "Creator", desc: "Reels, images, voice", pick: { chatgpt: "Plus", midjourney: "Standard", elevenlabs: "Creator", runway: "Standard" } },
  { name: "AI maximalist", desc: "Everything, top tier", pick: { chatgpt: "Pro 200", claude: "Max", gemini: "Ultra 5x", cursor: "Super", midjourney: "Pro", runway: "Pro", elevenlabs: "Pro", suno: "Premier" } },
];
