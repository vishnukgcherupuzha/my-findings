// Social preview cards for pages that are not articles, topics or tools. Rendered by src/pages/og/[slug].png.js
// as /og/page-<id>.png and picked up automatically by Base.astro from the page path.
export const STATIC_PAGES = [
  { id: "articles", path: "/articles", title: "Articles", kicker: "Plain-English explainers and how-to guides on AI, jobs, money, tools and the future of work.", label: "Articles", icon: "newspaper", chips: ["Explainers", "How-to guides"] },
  { id: "findings", path: "/findings", title: "Findings", kicker: "Weird questions, real data, turned into games, quizzes and heatmaps you can play with.", label: "Interactive", icon: "flask", brand: "findings", chips: ["Games", "Quizzes", "Heatmaps"] },
  { id: "about", path: "/about", title: "About vshnoooooo", kicker: "Who is behind the site, how the research is done and how to get in touch.", label: "About", icon: "sparkles", chips: ["Independent research"] },
  { id: "contact", path: "/contact", title: "Get in touch", kicker: "Corrections, collaborations and sponsorships. Every message is read.", label: "Contact", icon: "mail", chips: ["Say hello"] },
  { id: "privacy", path: "/privacy", title: "Privacy Policy", kicker: "How vshnoooooo handles your data, cookies, analytics and advertising.", label: "Legal", icon: "shield-check", chips: ["Plain English"] },
  { id: "terms", path: "/terms", title: "Terms of Use", kicker: "The terms for using vshnoooooo, its articles and interactive tools.", label: "Legal", icon: "shield", chips: ["Plain English"] },
];

/** Default social image for a page path, or undefined to fall back to /og/default.png. */
export const pageImage = (path) => {
  const p = STATIC_PAGES.find((x) => x.path === path);
  return p && `/og/page-${p.id}.png`;
};
