// The three parts of the site. Flip `status` to "live" when a section launches.
export const SECTIONS = [
  {
    id: "findings", name: "Findings", href: "/#findings", status: "live", icon: "flask",
    tagline: "Interactive experiments you can play with.",
    blurb: "Weird questions, real data, turned into games, quizzes and heatmaps.",
  },
  {
    id: "articles", name: "Articles", href: "/articles", status: "soon", icon: "newspaper", eta: "Coming soon",
    tagline: "Short, plain-English explainers.",
    blurb: "The research behind each finding, written up so you can read it in five minutes.",
  },
  {
    id: "tools", name: "Tools", href: "/tools", status: "next", icon: "wrench", eta: "Building next",
    tagline: "Free little utilities you'll actually reuse.",
    blurb: "Calculators and helpers for AI, money and work. No sign-up, runs in your browser.",
  },
];
export const sectionById = (id) => SECTIONS.find((s) => s.id === id);
