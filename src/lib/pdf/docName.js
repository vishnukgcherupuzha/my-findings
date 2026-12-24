// What to call an opened PDF. Many programs store a title nobody typed ("undefined", "Untitled", "Microsoft Word - x.docx").

const EXT = /\.(pdf|docx?|odt|rtf|pages|html?|txt|indd|pptx?|xlsx?)$/i;
const JUNK = /^(undefined|null|nan|none|\[?object object\]?|untitled([\s_-]*\d*)?|no title|title|document([\s_-]*\d*)?|about:blank|blank|file|download|pdf|print|https?:\/\/.*)$/i;
const RANDOM = /^[\da-f]{8}-?([\da-f]{4}-?){3}[\da-f]{12}$|^[\da-f]{16,}$|^\d+$/i; // ids and bare numbers

const tidy = (s) => String(s ?? "").replace(/[\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim();

/** The title stored in a PDF, or "" when it says nothing. */
export function realTitle(raw) {
  const t = tidy(tidy(raw).replace(/^Microsoft (Word|PowerPoint|Excel) - /i, "").replace(EXT, ""));
  return t.length > 3 && !JUNK.test(t) ? t : "";
}

/** The most prominent line in the top half of the first page. */
function heading(page) {
  let best = null;
  for (const it of page?.items ?? []) {
    if (it.type !== "text" || it.angle || it.y > page.h / 2) continue;
    const text = tidy(it.text);
    if (text.length < 4 || !/\p{L}{2}/u.test(text) || JUNK.test(text)) continue;
    if (!best || it.size > best.size + 0.5 || (Math.abs(it.size - best.size) <= 0.5 && it.y < best.y)) best = it;
  }
  if (!best) return null;
  const t = tidy(best.text).replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
  return { title: t.length > 60 ? t.slice(0, 60).replace(/\s+\S*$/, "") : t, id: best.id, text: best.text };
}

/**
 * The PDF's own title, else its file name, else the heading on page 1.
 * `titleFrom` is set when it is the heading: see dropStaleTitle.
 * @param {{ title?: string, pages: any[] }} model
 * @param {string} fileName
 * @returns {{ title: string, titleFrom?: { id: string, text: string, otherwise: string } }}
 */
export function docName(model, fileName) {
  const base = tidy(tidy(fileName).replace(/\.pdf$/i, "")), bare = base.replace(/\s*\(\d+\)$/, "");
  const known = realTitle(model.title) || (bare && !JUNK.test(bare) && !RANDOM.test(bare) ? base : "");
  if (known) return { title: known };
  const otherwise = (/^(undefined|null)$/i.test(bare) ? "" : base) || "Document", h = heading(model.pages[0]);
  return h ? { title: h.title, titleFrom: { id: h.id, text: h.text, otherwise } } : { title: otherwise };
}

const boxOf = (it) => ({ l: it.x, t: it.y, r: it.x + (it.w || it.tw || 0), b: it.y + (it.h || it.boxH || it.size || 0) });
const covers = (over, it) => {
  if (over.id === it.id || over.hidden || over.type === "text" || over.kind === "highlight") return false;
  if (over.type === "table" || over.angle || it.angle) return true; // their place isn't exactly known here: better a plain name
  const a = boxOf(over), b = boxOf(it);
  return a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
};

/**
 * A name taken from the page must not outlive the words it came from: once that line is changed, removed, hidden or
 * covered, the document goes back to its file name. A name the user typed is theirs and stays.
 */
export function dropStaleTitle(doc) {
  const from = doc?.titleFrom;
  if (!from) return doc;
  if (doc.renamed) return { ...doc, titleFrom: undefined };
  const page = doc.pages.find((p) => p.items.some((it) => it.id === from.id)), it = page?.items.find((x) => x.id === from.id);
  if (it && !it.hidden && it.text === from.text && !page.items.some((o) => covers(o, it))) return doc;
  return { ...doc, title: from.otherwise, titleFrom: undefined };
}
