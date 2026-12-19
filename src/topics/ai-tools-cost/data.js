// price / annual: US list prices per month, before tax, checked US_CHECKED.
// gb / gbAnnual: the vendor's own UK price in pounds as charged (Anthropic says it includes 20% VAT), checked UK_CHECKED.
// Where a UK price isn't published we estimate it: USD x rate x (1 + VAT). Same for India with 18% GST.
export const US_CHECKED = "18 Dec 2026";
export const UK_CHECKED = "13 Dec 2026";

export const CATEGORIES = {
  chat: { label: "AI assistants", color: "#CBF53D" },
  code: { label: "Coding", color: "#9AAA88" },
  image: { label: "Image & video", color: "#E8B04B" },
  audio: { label: "Voice & music", color: "#7FB7A4" },
};

export const TOOLS = [
  { id: "chatgpt", name: "ChatGPT", by: "OpenAI", cat: "chat", plans: [
    { name: "Go", price: 8, gb: 7 }, { name: "Plus", price: 20, gb: 20 }, { name: "Pro 100", price: 100, gb: 89 }, { name: "Pro 200", price: 200 }, { name: "Pro 500", price: 500 },
  ] },
  { id: "claude", name: "Claude", by: "Anthropic", cat: "chat", plans: [
    { name: "Pro", price: 20, annual: 200 / 12, gb: 18, gbAnnual: 15 }, { name: "Max", price: 100, gb: 90 }, { name: "Ultra", price: 200, gb: 180 },
  ] },
  { id: "gemini", name: "Gemini", by: "Google AI", cat: "chat", plans: [
    { name: "AI Plus", price: 4.99, gb: 4.49 }, { name: "AI Pro", price: 19.99, annual: 199.99 / 12, gb: 18.99 }, { name: "Ultra 5x", price: 99.99, gb: 79.99 }, { name: "Ultra 20x", price: 199.99, gb: 189.99 },
  ] },
  { id: "perplexity", name: "Perplexity", by: "Perplexity", cat: "chat", plans: [{ name: "Pro", price: 20, annual: 17 }] },
  { id: "grok", name: "Grok", by: "xAI", cat: "chat", plans: [{ name: "Premium", price: 30 }] },
  { id: "m365", name: "Microsoft 365 Copilot", by: "Microsoft", cat: "chat", plans: [{ name: "Personal", price: 9.99 }, { name: "Premium", price: 19.99, gb: 18.99 }] },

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

export const CURRENCIES = [
  { code: "USD", symbol: "$", rate: 1, tax: 0, taxNote: "US prices before sales tax", date: "US_CHECKED" },
  { code: "GBP", symbol: "£", rate: 0.79, tax: 0.2, local: "gb", taxNote: "UK prices including 20% VAT", date: "UK_CHECKED" },
  { code: "INR", symbol: "₹", rate: 85, tax: 0.18, taxNote: "Estimated, including 18% GST", date: "US_CHECKED" },
];

// Everyday things, priced locally in each currency, for "that's the same as..." comparisons.
export const EQUIVALENTS = {
  USD: [
    { label: "cups of coffee", price: 4.5 },
    { label: "Netflix Standard plans", price: 17.99 },
    { label: "plates of porotta + beef fry", price: 12 },
    { label: "cinema tickets", price: 12 },
  ],
  GBP: [
    { label: "cups of coffee", price: 3.5 },
    { label: "Netflix Standard plans", price: 12.99 },
    { label: "plates of porotta + beef fry", price: 9 },
    { label: "cinema tickets", price: 11 },
  ],
  INR: [
    { label: "cups of chaya (tea)", price: 20 },
    { label: "Netflix Standard plans", price: 499 },
    { label: "plates of porotta + beef fry", price: 150 },
    { label: "cinema tickets", price: 200 },
  ],
};

export const PRESETS = [
  { name: "Curious", desc: "Just one assistant", pick: { chatgpt: "Plus" } },
  { name: "Developer", desc: "Chat + coding", pick: { claude: "Pro", copilot: "Pro" } },
  { name: "Creator", desc: "Reels, images, voice", pick: { chatgpt: "Plus", midjourney: "Standard", elevenlabs: "Creator", runway: "Standard" } },
  { name: "AI maximalist", desc: "Everything, top tier", pick: { chatgpt: "Pro 200", claude: "Max", gemini: "Ultra 5x", cursor: "Super", midjourney: "Pro", runway: "Pro", elevenlabs: "Pro", suno: "Premier" } },
];
