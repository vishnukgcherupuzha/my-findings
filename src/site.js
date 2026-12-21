// One place for site-wide settings. Change the URL when you attach a custom domain.
export const SITE = {
  url: (globalThis.process?.env?.SITE_URL) || "https://vshnoooooo.uk",
  name: "vshnoooooo",
  author: "Vishnu",
  handle: "vshnoooooo",
  description: "Free browser tools (Linemend for PDFs, Picmend for images, Veilmend for privacy), plain-English articles and data-driven findings on AI, jobs, money and the future, by Vishnu.",
  locale: "en",
  // Cloudflare Email Routing addresses on vshnoooooo.uk.
  email: "support@vshnoooooo.uk", // general contact, privacy and data requests
  feedbackEmail: "feedback@vshnoooooo.uk", // tool feedback and new tool requests
  adminEmail: "admin@vshnoooooo.uk", // site admin, legal and business
  // Google AdSense publisher id, e.g. "ca-pub-1234567890123456". Empty = no ad code anywhere.
  adsenseClient: (globalThis.process?.env?.PUBLIC_ADSENSE_CLIENT) || "",
};
