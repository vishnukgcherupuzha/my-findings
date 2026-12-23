// Download PDF: makes the file from the original (lib/pdf/exportPdf.js), warns about what will change, and says in plain
// words what couldn't be kept. When no file can be made, it offers the browser's print dialog instead.
import { askPdfPassword, confirmModal } from "../../ui/modal.js";
import { sourceOf } from "./state/source.js";
import { downloadBlob, printHtml } from "./util.js";

const PRINT = { id: "print", label: "Print instead", variant: "primary" };

/** Open the print dialog. Resolves when it closes (straight away on phones). It never says whether a file was saved. */
export async function printPdf(doc) {
  const { renderHtml } = await import("../../../lib/pdf/convert.js");
  await new Promise((r) => printHtml(renderHtml(doc, { print: true }), r));
  dispatchEvent(new CustomEvent("tool:done"));
}

const offerPrint = async (doc, title, description) => {
  if (await confirmModal({ title, description, actions: [{ id: "cancel", label: "Cancel" }, PRINT] }) !== "print") return null;
  await printPdf(doc);
  return { how: "printed" };
};

/** Look at the original, asking for its password when we no longer have it (it is never stored). Null: the user gave up. */
async function inspect(src, inspectSource) {
  for (let password = src.password, retry = false; ; retry = true) {
    try {
      const info = await inspectSource(src.bytes, password);
      src.password = password;
      return info;
    } catch (e) {
      if (e?.code !== "wrong-password") throw e;
      password = await askPdfPassword(retry);
      if (!password) return null;
    }
  }
}

const list = (a) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);

const WHERE = { title: "hidden title details", details: "hidden document details", links: "link addresses", "screen reader text": "text for screen readers" };

/** What the user should know about the saved file, as sentences. */
export function noteLines(notes = {}) {
  const { pictureText = 0, picturePages = [], keptWords = [], lostExtras, erasedExtras, coveredPages = [], filledFields } = notes;
  const out = [], one = picturePages.length === 1;
  if (picturePages.length) out.push(`${one ? "Page" : "Pages"} ${list(picturePages)} ${one ? "has" : "have"} a picture as the background, because ${one ? "it" : "they"} couldn't be changed safely in the original file.`);
  if (pictureText) out.push(`${pictureText === 1 ? "One piece of text was" : `${pictureText} pieces of text were`} saved as a picture, because the PDF has no font with those letters. It looks the same and can still be searched.`);
  if (lostExtras?.kinds.length) {
    const single = lostExtras.pages.length === 1;
    out.push(`On ${single ? "page" : "pages"} ${list(lostExtras.pages)}, the ${list(lostExtras.kinds)} couldn't be kept as ${single ? "that page was" : "those pages were"} turned into a picture. The words in them are gone from ${single ? "that page" : "those pages"}.`);
  }
  if (erasedExtras?.kinds.length) {
    const { kinds, outlined = [] } = erasedExtras, left = !outlined.length ? "" : ` Only ${outlined.length === kinds.length ? "their outline" : `the outline of the ${list(outlined)}`} is left.`;
    out.push(`The ${list(kinds)} partly under the eraser on ${erasedExtras.pages.length === 1 ? "page" : "pages"} ${list(erasedExtras.pages)} were removed, with everything written in them.${left}`);
  }
  if (keptWords.length) out.push(`Words you removed may still be in this PDF's ${list(keptWords.map((w) => WHERE[w] ?? w))}. The editor doesn't change those.`);
  if (coveredPages.length) out.push(`The eraser removes text but only covers pictures and drawings: what it hides on ${coveredPages.length === 1 ? "page" : "pages"} ${list(coveredPages)} can still be recovered from the file.`);
  if (filledFields) out.push("This PDF has filled-in form fields: the editor shows them empty, but what's written in them is in your download.");
  return out;
}

/**
 * @param {{ getDoc: () => any, onProgress: (done: number, total: number) => void }} o
 * @returns {Promise<{ how: "saved", doc: any, name: string, notes: string[] } | { how: "printed" } | null>} null: nothing was saved
 */
export async function downloadPdf({ getDoc, onProgress }) {
  const src = sourceOf(getDoc());
  // Pages from a PDF need the original file. Drafts from before December 2026, or saved without room for it, don't have it.
  if (!src && getDoc().pages.some((p) => p.bg)) {
    return offerPrint(getDoc(), "This PDF has to be printed to a file", "Your browser has your edits but not the original PDF, so we can't make the download from it. Choose Print instead, then pick \"Save as PDF\" as the destination. PDFs you open from now on download directly.");
  }
  try {
    const { exportPdf, inspectSource, isUnchanged } = await import("../../../lib/pdf/exportPdf.js");
    if (src) {
      const info = await inspect(src, inspectSource);
      if (!info) return null;
      // An unchanged file is passed on as it is, so its signature stays valid (unlocking it is a change). Compare with the
      // original: edits that were downloaded before are still changes.
      const edited = info.signed && !isUnchanged(getDoc(), info.pageCount);
      const warn = [info.encrypted && "This PDF is password-protected. The copy you download will be unlocked, so anyone can open it.", info.signed && (edited || info.encrypted) && "This PDF has a digital signature. It will stop being valid in the copy you download."].filter(Boolean).join(" ");
      if (warn && src.warned !== warn) {
        if (await confirmModal({ title: "Before you download", description: warn, actions: [{ id: "cancel", label: "Cancel" }, { id: "ok", label: "Download anyway", variant: "primary" }] }) !== "ok") return null;
        src.warned = warn;
      }
    }
    const { renderText } = await import("./renderText.js");
    const doc = getDoc();
    const { bytes, notes } = await exportPdf({ model: doc, source: src?.bytes ?? null, password: src?.password, renderText, onProgress });
    const name = `${(doc.title || "").trim().replace(/\.pdf$/i, "") || "document"}.pdf`;
    downloadBlob(new Blob([bytes], { type: "application/pdf" }), name);
    return { how: "saved", doc, name, notes: noteLines(notes) };
  } catch (e) {
    console.error(e);
    return offerPrint(getDoc(), "The PDF couldn't be made", "Your edits are safe and still open here. You can print instead: pick \"Save as PDF\" as the destination.");
  }
}
