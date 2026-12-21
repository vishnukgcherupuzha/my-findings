// The three parts of the site, in nav and home order.
export const SECTIONS = [
  {
    id: "tools", name: "Tools", href: "/tools", status: "live", icon: "wrench",
    tagline: "Free little utilities you'll actually reuse.",
    blurb: "Picmend image tools, Linemend PDF tools, Veilmend privacy tools and other helpers that run in your browser. No sign-up, no upload.",
  },
  {
    id: "articles", name: "Articles", href: "/articles", status: "live", icon: "newspaper",
    tagline: "Short, plain-English explainers.",
    blurb: "The research behind each finding, written up so you can read it in five minutes.",
  },
  {
    id: "findings", name: "Findings", href: "/findings", status: "live", icon: "flask",
    tagline: "Interactive experiments you can play with.",
    blurb: "Weird questions, real data, turned into games, quizzes and heatmaps.",
  },
];
export const sectionById = (id) => SECTIONS.find((s) => s.id === id);
