// Loads the word list the first time a passphrase is wanted. It is a separate file, so password mode never fetches it.
/** @type {Promise<string[]> | null} */
let loading = null;

/** @returns {Promise<string[]>} */
export function loadWords() {
  loading ??= import("./eff-large-wordlist.js").then((m) => {
    if (m.default.length !== 7776) throw new Error("word list is incomplete"); // the strength figure depends on it
    return m.default;
  }).catch((e) => { loading = null; throw e; });
  return loading;
}
