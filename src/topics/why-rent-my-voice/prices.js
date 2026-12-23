// Every price on the page comes from here. Source: https://elevenlabs.io/pricing
export const PRICES = {
  checked: "December 2026",
  creditsPerMinute: 1000,
  plans: [
    { name: "Starter", usd: 6, credits: 30000 },
    { name: "Creator", usd: 22, credits: 121000 },
  ],
  home: { usd: 0, diskGB: 10 },
};
export const num = (n) => n.toLocaleString("en-US");
