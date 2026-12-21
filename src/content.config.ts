import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

// Every article is an .md/.mdx file in src/content/articles. Frontmatter drives SEO, listings, RSS, sitemap and ads.
const articles = defineCollection({
  loader: glob({ pattern: "**/*.{md,mdx}", base: "./src/content/articles" }),
  schema: z.object({
    title: z.string().max(90),
    description: z.string().min(50).max(170),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    tags: z.array(z.string()).default([]),
    // Which product the article belongs to on /articles. Omit to derive it from tags
    // (PDF -> linemend, Privacy -> veilmend, Image -> picmend).
    product: z.enum(["linemend", "picmend", "veilmend", "other"]).optional(),
    image: z.string().optional(),
    draft: z.boolean().default(false),
    ads: z.boolean().default(true),
    // Paid promotion: shows a "Sponsored" label and should use rel="sponsored" links.
    sponsored: z.string().optional(),
    // Optional visible FAQ. When set, [slug].astro emits matching FAQPage JSON-LD. Keep it identical to the FAQ in the body.
    faq: z.array(z.object({ q: z.string(), a: z.string() })).optional(),
    sources: z.array(z.object({ title: z.string(), url: z.string().url() })).default([]),
  }),
});

export const collections = { articles };
