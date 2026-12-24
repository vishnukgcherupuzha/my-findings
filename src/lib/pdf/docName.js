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
    if (!best || it.size > best.size + 0.5 || (Math.abs(it.size - best.size) <= 0.5 && it.y < best.y)) best = { text, size: it.size, y: it.y };
  }
  if (!best) return "";
  const t = best.text.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
  return t.length > 60 ? t.slice(0, 60).replace(/\s+\S*$/, "") : t;
}

/**
 * The PDF's own title, else its file name, else the heading on page 1.
 * @param {{ title?: string, pages: any[] }} model
 * @param {string} fileName
 */
export function docName(model, fileName) {
  const base = tidy(tidy(fileName).replace(/\.pdf$/i, "")), bare = base.replace(/\s*\(\d+\)$/, "");
  return realTitle(model.title) || (bare && !JUNK.test(bare) && !RANDOM.test(bare) ? base : "") || heading(model.pages[0]) || (/^(undefined|null)$/i.test(bare) ? "" : base) || "Document";
}
