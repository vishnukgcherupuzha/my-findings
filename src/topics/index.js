import { lazy } from "react";

// Register every finding here. Newest first.
// To add a topic: create src/topics/<slug>/ with an index.jsx default export, then add an entry below.
export const TOPICS = [
  {
    slug: "ai-jobs",
    title: "Which Human Jobs Can AI Replace?",
    summary: "Heatmap of 270 occupations, unskilled to expert, scored by AI replacement probability.",
    date: "2026-12-18",
    tags: ["AI", "Jobs", "Economy"],
    component: lazy(() => import("./ai-jobs/index.jsx")),
  },
];
