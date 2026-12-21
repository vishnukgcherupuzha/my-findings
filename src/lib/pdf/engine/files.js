// Small DOM-light helpers for file names, sizes and downloads, shared by every PDF tool.

/** Save a Blob as a download. */
export function downloadBlob(/** @type {Blob} */ blob, /** @type {string} */ name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  dispatchEvent(new CustomEvent("tool:done", { detail: { file: name } })); // opens the post-download feedback modal
}

export const pdfBlob = (/** @type {Uint8Array} */ bytes) => new Blob([/** @type {BlobPart} */ (bytes)], { type: "application/pdf" });

/** Clean a user-typed file name and make sure it ends in .pdf. */
export function pdfFileName(/** @type {string} */ name, fallback = "document.pdf") {
  const printable = [...String(name || "")].filter((c) => c.charCodeAt(0) >= 32).join("");
  const s = printable.replace(/[\\/:*?"<>|]+/g, "-").trim().replace(/^\.+/, "");
  if (!s || /^\.?pdf$/i.test(s)) return fallback;
  return /\.pdf$/i.test(s) ? s : `${s}.pdf`;
}

export const fmtBytes = (/** @type {number} */ n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB` : `${(n / 1048576).toFixed(1)} MB`);
export const plural = (/** @type {number} */ n, /** @type {string} */ w) => `${n} ${w}${n === 1 ? "" : "s"}`;
