// Reads the xn-- form of international web names (RFC 3492). Decoding only: the browser's own URL parser does the encoding.

/** One label without its xn-- prefix. Throws on anything malformed. @param {string} s */
function decode(s) {
  const cut = s.lastIndexOf("-");
  const out = cut > 0 ? [...s.slice(0, cut)].map((c) => c.codePointAt(0)) : [];
  let n = 128, i = 0, bias = 72;
  for (let p = cut > 0 ? cut + 1 : 0; p < s.length;) {
    const start = i;
    for (let w = 1, k = 36; ; k += 36) {
      const c = s.charCodeAt(p++);
      const d = c >= 48 && c <= 57 ? c - 22 : c >= 97 && c <= 122 ? c - 97 : NaN;
      if (Number.isNaN(d)) throw new RangeError("punycode");
      i += d * w;
      const t = k <= bias ? 1 : k >= bias + 26 ? 26 : k - bias;
      if (d < t) break;
      w *= 36 - t;
      if (i > 0x7fffffff || w > 0x7fffffff) throw new RangeError("punycode");
    }
    const len = out.length + 1;
    let delta = start === 0 ? Math.floor((i - start) / 700) : (i - start) >> 1;
    delta += Math.floor(delta / len);
    let k = 0;
    for (; delta > 455; k += 36) delta = Math.floor(delta / 35);
    bias = k + Math.floor((36 * delta) / (delta + 38));
    n += Math.floor(i / len);
    i %= len;
    if (n > 0x10ffff) throw new RangeError("punycode");
    out.splice(i++, 0, n);
  }
  return String.fromCodePoint(...out);
}

/** "xn--mnchen-3ya.de" to "münchen.de". A label that can't be read is left as it is. @param {string} host */
export const toUnicode = (host) => host.split(".").map((l) => {
  if (!/^xn--/i.test(l)) return l;
  try { return decode(l.slice(4).toLowerCase()); } catch { return l; }
}).join(".");
