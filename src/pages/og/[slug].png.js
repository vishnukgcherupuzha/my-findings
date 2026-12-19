// Build-time 1200x630 social preview images: /og/<slug>.png for every topic and article, plus /og/default.png.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";
import { SITE } from "../../site.js";
import { getAllEntries } from "../../lib/content.js";
import { TOOLS, CATEGORIES } from "../../tools.js";

const require = createRequire(import.meta.url);
const font = (w) => readFileSync(require.resolve(`@fontsource/inter/files/inter-latin-${w}-normal.woff`));
const FONTS = [{ name: "Inter", data: font(400), weight: 400 }, { name: "Inter", data: font(800), weight: 800 }];

export async function getStaticPaths() {
  const all = await getAllEntries();
  return [
    { params: { slug: "default" }, props: { title: SITE.name, kicker: SITE.description, tag: "" } },
    { params: { slug: "tools" }, props: { title: "Free tools", kicker: "PDF, privacy and everyday tools that run in your browser. Nothing is uploaded.", tag: "tools", brand: `${SITE.handle} / tools` } },
    ...CATEGORIES.map((c) => ({ params: { slug: `tools-${c.id}` }, props: { title: c.name, kicker: c.tagline + " Runs in your browser, nothing is uploaded.", tag: "tools", brand: `${SITE.handle} / tools / ${c.id}` } })),
    ...TOOLS.map((t) => ({ params: { slug: `tool-${t.slug}` }, props: { title: t.name, kicker: t.blurb, tag: "free tool", brand: `${SITE.handle} / tools` } })),
    ...all.map((e) => ({ params: { slug: e.url.split("/").pop() }, props: { title: e.title, kicker: e.description, tag: e.tags[0] ?? "" } })),
  ];
}

const h = (type, style, children) => ({ type, props: { style, children } });

export async function GET({ props }) {
  const { title, kicker, tag, brand = `${SITE.handle} / my findings` } = props;
  const tree = h("div", { width: 1200, height: 630, display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "#14160F", color: "#F1EDE1", fontFamily: "Inter" }, [
    h("div", { display: "flex", width: 1056, justifyContent: "space-between", fontSize: 28, color: "#9AAA88" }, [h("span", {}, brand), h("span", { color: "#CBF53D" }, tag)]),
    h("div", { display: "flex", flexDirection: "column", gap: 24, width: 1056 }, [
      h("div", { display: "flex", fontSize: title.length > 40 ? 64 : 80, fontWeight: 800, letterSpacing: -2, lineHeight: 1.05 }, title),
      h("div", { display: "flex", fontSize: 30, color: "#C7CCB6", lineHeight: 1.35 }, kicker.length > 140 ? kicker.slice(0, 137) + "..." : kicker),
    ]),
    h("div", { display: "flex", height: 12, width: 220, background: "#CBF53D", borderRadius: 6 }, ""),
  ]);
  const svg = await satori(tree, { width: 1200, height: 630, fonts: FONTS });
  const png = new Resvg(svg).render().asPng();
  return new Response(png, { headers: { "Content-Type": "image/png" } });
}
