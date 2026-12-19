// One place for site-wide settings. Change the URL when you attach a custom domain.
export const SITE = {
  url: (globalThis.process?.env?.SITE_URL) || "https://vshnoooooo.uk",
  name: "My Findings",
  author: "Vishnu",
  handle: "vshnoooooo",
  description: "Data-driven research and educational explainers on AI, jobs, money and the future, with interactive tools you can play with.",
  locale: "en",
  email: "vishnukgcherupuzha@gmail.com",
  // Google AdSense publisher id, e.g. "ca-pub-1234567890123456". Empty = no ad code anywhere.
  adsenseClient: (globalThis.process?.env?.PUBLIC_ADSENSE_CLIENT) || "",
};
