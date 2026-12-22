// Build-time 1200x630 social preview images (Open Graph / Twitter / LinkedIn / WhatsApp).
// One image per page: /og/default.png (home), /og/page-<name>.png (static pages), /og/tag-<tag>.png,
// /og/tools.png, /og/tools-<category>.png (Linemend, Picmend and Veilmend hubs get their brand mark), /og/tool-<slug>.png, /og/variant-<slug>.png (Picmend landing pages) and /og/<slug>.png for every topic and article.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";
import LucideIcon from "../../components/LucideIcon.jsx";
import { SITE } from "../../site.js";
import { getAllEntries, tagSlug, fmtDate } from "../../lib/content.js";
import { TOOLS, ALL_TOOLS, CATEGORIES } from "../../tools.js";
import { VARIANTS } from "../../picmendVariants.js";
import { STATIC_PAGES } from "../../lib/og.js";

const require = createRequire(import.meta.url);
const file = (p) => readFileSync(require.resolve(p));
const FONTS = [
  { name: "Inter", data: file("@fontsource/inter/files/inter-latin-400-normal.woff"), weight: 400 },
  { name: "Inter", data: file("@fontsource/inter/files/inter-latin-600-normal.woff"), weight: 600 },
  { name: "Inter", data: file("@fontsource/inter/files/inter-latin-800-normal.woff"), weight: 800 },
  { name: "Fraunces", data: file("@fontsource/fraunces/files/fraunces-latin-600-italic.woff"), weight: 600, style: "italic" },
];

const C = { bg: "#14160F", bg2: "#1B1E15", card: "#1F2219", line: "#30352A", ink: "#F1EDE1", ink2: "#C7CCB6", ink3: "#8E937F", sage: "#9AAA88", lime: "#CBF53D", onLime: "#1C1F16" };
const DOMAIN = new URL(SITE.url).host;
const TOOL_PERKS = ["Free", "No upload", "No sign up"];

const toolIcons = import.meta.glob("../../assets/tool-icons/*.svg", { query: "?raw", import: "default", eager: true });
const dataUri = (svg) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
const lucide = (name, color = C.lime) =>
  dataUri(renderToStaticMarkup(createElement(LucideIcon, { name, size: 24, strokeWidth: 1.6 })).replace(/currentColor/g, color).replace(/<svg /, '<svg xmlns="http://www.w3.org/2000/svg" '));
const art = (slug, icon) => {
  const raw = slug && toolIcons[`../../assets/tool-icons/${slug}.svg`];
  return raw ? { src: dataUri(raw), illustrated: true } : { src: lucide(icon), illustrated: false };
};

export async function getStaticPaths() {
  const all = await getAllEntries();
  const tags = [...new Set(all.flatMap((e) => e.tags))];
  const cat = (id) => CATEGORIES.find((c) => c.id === id);
  return [
    { params: { slug: "default" }, props: { title: "Tools, articles and findings.", kicker: SITE.description, label: "By Vishnu", icon: "sparkles", chips: ["Free tools", "Articles", "Findings"] } },
    ...STATIC_PAGES.map((p) => ({ params: { slug: `page-${p.id}` }, props: p })),
    ...tags.map((t) => ({ params: { slug: `tag-${tagSlug(t)}` }, props: { title: t, kicker: `Research articles, explainers and interactive tools about ${t}.`, brand: "articles", label: "Topic", icon: "newspaper", chips: [`${all.filter((e) => e.tags.includes(t)).length} pieces`] } })),
    { params: { slug: "tools" }, props: { title: "Free tools", kicker: "Linemend PDF tools, Picmend image tools, Veilmend privacy tools and more, all in your browser. Nothing is uploaded.", label: "Free tools", icon: "wrench", chips: TOOL_PERKS, brand: "tools" } },
    ...CATEGORIES.map((c) => ({ params: { slug: `tools-${c.id}` }, props: c.id === "pdf"
      ? { title: "Private PDF tools in your browser", kicker: `Edit any line of a PDF, merge, split and compress. ${c.tools.length} free tools, nothing uploaded.`, label: "PDF tools", icon: c.icon, chips: TOOL_PERKS, linemend: true }
      : c.id === "image"
      ? { title: "Private image tools in your browser", kicker: `Edit photos, remove backgrounds with on-device AI, compress, resize and convert. ${c.tools.length} free tools, nothing uploaded.`, label: "Image tools", icon: c.icon, chips: TOOL_PERKS, picmend: true }
      : c.id === "privacy"
      ? { title: "Hide personal details before you share", kicker: `Strip hidden photo data and hide personal details before you share. ${c.tools.length} free tools, nothing uploaded.`, label: "Privacy tools", icon: c.icon, chips: TOOL_PERKS, veilmend: true }
      : { title: c.name, kicker: `${c.tagline} ${c.tools.length} free tools that run in your browser.`, label: "Free tools", icon: c.icon, chips: TOOL_PERKS, brand: "tools" } })),
    ...TOOLS.map((t) => ({ params: { slug: `tool-${t.slug}` }, props: { title: t.name, kicker: t.promise || t.blurb, label: `Free tool · ${cat(t.category)?.short ?? ""}`, icon: t.icon, toolSlug: t.slug, chips: TOOL_PERKS, brand: "tools", linemend: t.category === "pdf", picmend: t.category === "image", veilmend: t.category === "privacy" } })),
    ...VARIANTS.map((v) => { const t = ALL_TOOLS.find((x) => x.slug === v.tool); return { params: { slug: `variant-${v.slug}` }, props: { title: v.h1, kicker: v.sub || v.description, label: `Free tool · ${cat(t?.category)?.short ?? "Images"}`, icon: t?.icon ?? "image", toolSlug: v.tool, chips: TOOL_PERKS, brand: "tools", picmend: true } }; }),
    ...all.map((e) => ({ params: { slug: e.url.split("/").pop() }, props: { title: e.title, kicker: e.description, brand: e.kind === "article" ? "articles" : "findings", label: e.kind === "article" ? "Article" : "Interactive finding", icon: e.kind === "article" ? "newspaper" : "flask", chips: [fmtDate(e.date), ...e.tags.slice(0, 2)] } })),
  ];
}

const h = (type, style, children, extra = {}) => ({ type, props: { style: { display: "flex", ...style }, children, ...extra } });
const clip = (s, n) => (s.length > n ? s.slice(0, s.lastIndexOf(" ", n - 1)).replace(/[,.;:]$/, "") + "…" : s);

export async function GET({ props }) {
  const { title, kicker, label, icon, toolSlug, chips = [], brand, linemend, picmend, veilmend } = props;
  const pic = art(toolSlug, icon);
  const size = title.length > 56 ? 50 : title.length > 32 ? 60 : 78;

  const tree = h("div", { width: 1200, height: 630, position: "relative", background: C.bg, fontFamily: "Inter", color: C.ink, overflow: "hidden" }, [
    // Background: dot grid, lime glow, sage glow.
    h("div", { position: "absolute", inset: 0, width: 1200, height: 630, backgroundImage: "radial-gradient(circle, rgba(241,237,225,.08) 1.5px, transparent 1.5px)", backgroundSize: "28px 28px" }, []),
    h("div", { position: "absolute", top: -260, right: -200, width: 760, height: 760, borderRadius: 760, backgroundImage: "radial-gradient(circle, rgba(203,245,61,.22), rgba(203,245,61,0) 65%)" }, []),
    h("div", { position: "absolute", bottom: -300, left: -200, width: 700, height: 700, borderRadius: 700, backgroundImage: "radial-gradient(circle, rgba(154,170,136,.16), rgba(154,170,136,0) 65%)" }, []),

    h("div", { position: "absolute", top: 0, left: 0, width: 1056, height: 530, flexDirection: "column", justifyContent: "space-between", padding: "52px 72px 48px" }, [
      // Top bar: brand + section label.
      h("div", { alignItems: "center", justifyContent: "space-between", width: 1056 }, [
        linemend ? h("div", { alignItems: "center", gap: 14 }, [
          // Linemend mark: two lines of text, the second being mended by a caret.
          h("div", { width: 44, height: 44, borderRadius: 12, background: C.lime, position: "relative" }, [
            h("div", { position: "absolute", left: 11, top: 15, width: 22, height: 4, borderRadius: 4, background: C.onLime }, []),
            h("div", { position: "absolute", left: 11, top: 26, width: 12, height: 4, borderRadius: 4, background: C.onLime }, []),
            h("div", { position: "absolute", left: 28, top: 22, width: 4, height: 12, borderRadius: 4, background: C.onLime }, []),
          ]),
          h("div", { fontSize: 30, fontWeight: 800, letterSpacing: -1 }, "Linemend"),
          h("div", { fontSize: 24, fontWeight: 400, color: C.sage }, `by ${SITE.name}`),
        ]) : picmend ? h("div", { alignItems: "center", gap: 14 }, [
          // Picmend mark: a picture frame with a sun and a hill.
          h("div", { width: 44, height: 44, borderRadius: 12, background: C.lime, position: "relative" }, [
            h("div", { position: "absolute", left: 12, top: 12, width: 8, height: 8, borderRadius: 8, background: C.onLime }, []),
            h("div", { position: "absolute", left: 9, top: 27, width: 26, height: 5, borderRadius: 4, background: C.onLime }, []),
          ]),
          h("div", { fontSize: 30, fontWeight: 800, letterSpacing: -1 }, "Picmend"),
          h("div", { fontSize: 24, fontWeight: 400, color: C.sage }, `by ${SITE.name}`),
        ]) : veilmend ? h("div", { alignItems: "center", gap: 14 }, [
          // Veilmend mark: a line of text with the line below it blacked out (redacted).
          h("div", { width: 44, height: 44, borderRadius: 12, background: C.lime, position: "relative" }, [
            h("div", { position: "absolute", left: 11, top: 11, width: 22, height: 4, borderRadius: 4, background: C.onLime }, []),
            h("div", { position: "absolute", left: 11, top: 19, width: 22, height: 9, borderRadius: 3, background: C.onLime }, []),
            h("div", { position: "absolute", left: 11, top: 32, width: 13, height: 4, borderRadius: 4, background: C.onLime }, []),
          ]),
          h("div", { fontSize: 30, fontWeight: 800, letterSpacing: -1 }, "Veilmend"),
          h("div", { fontSize: 24, fontWeight: 400, color: C.sage }, `by ${SITE.name}`),
        ]) : h("div", { alignItems: "center", gap: 14 }, [
          h("div", { width: 44, height: 44, borderRadius: 12, background: C.lime, alignItems: "center", justifyContent: "center", color: C.onLime, fontSize: 26, fontWeight: 800, fontFamily: "Fraunces", fontStyle: "italic" }, "v"),
          h("div", { fontSize: 28, fontWeight: 800, letterSpacing: -0.5 }, SITE.name),
          brand ? h("div", { fontSize: 28, fontWeight: 400, color: C.sage }, `/ ${brand}`) : h("div", {}, []),
        ]),
        h("div", { alignItems: "center", gap: 10, padding: "10px 20px", borderRadius: 999, border: `1.5px solid ${C.line}`, background: "rgba(31,34,25,.85)", fontSize: 20, fontWeight: 600, color: C.lime, textTransform: "uppercase", letterSpacing: 2 }, [
          h("div", { width: 9, height: 9, borderRadius: 9, background: C.lime }, []),
          label,
        ]),
      ]),

      // Middle: text + artwork.
      h("div", { alignItems: "center", justifyContent: "space-between", width: 1056, height: 380, flexShrink: 0 }, [
        h("div", { flexDirection: "column", gap: 20, width: 720 }, [
          h("div", { fontSize: size, fontWeight: 800, letterSpacing: size > 60 ? -2.5 : -1.5, lineHeight: 1.04 }, clip(title, 90)),
          h("div", { fontSize: 26, color: C.ink2, lineHeight: 1.4 }, clip(kicker, title.length > 32 ? 105 : 135)),
        ]),
        h("div", { width: 270, height: 270, borderRadius: 40, alignItems: "center", justifyContent: "center", background: "linear-gradient(145deg, #262A1F, #191C14)", border: `1.5px solid ${C.line}`, boxShadow: "0 30px 60px rgba(0,0,0,.45)" }, [
          { type: "img", props: { src: pic.src, width: pic.illustrated ? 210 : 140, height: pic.illustrated ? 210 : 140 } },
        ]),
      ]),

      // Bottom: chips + domain.
      h("div", { alignItems: "center", justifyContent: "space-between", width: 1056, height: 64, flexShrink: 0, paddingTop: 22, borderTop: `1.5px solid ${C.line}` }, [
        h("div", { gap: 12 }, chips.filter(Boolean).slice(0, 4).map((c, i) =>
          h("div", { padding: "8px 18px", borderRadius: 999, fontSize: 20, fontWeight: 600, background: i === 0 ? C.lime : "rgba(43,49,36,.9)", color: i === 0 ? C.onLime : C.ink2 }, c))),
        h("div", { alignItems: "center", gap: 10, fontSize: 22, color: C.ink3 }, [DOMAIN, { type: "img", props: { src: lucide("arrow"), width: 24, height: 24 } }]),
      ]),
    ]),
  ]);

  const svg = await satori(tree, { width: 1200, height: 630, fonts: FONTS });
  const png = new Resvg(svg, { fitTo: { mode: "width", value: 1200 } }).render().asPng();
  return new Response(png, { headers: { "Content-Type": "image/png" } });
}
