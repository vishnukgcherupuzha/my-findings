// How close is one name to another? Lookalike letters, digit swaps, near-miss spelling and the words scams add to a brand.
import { CONFUSABLES } from "./confusables.js";

/** @type {Record<string, string>} */
const DIGITS = { 0: "o", 1: "l", 3: "e", 4: "a", 5: "s", 7: "t", 8: "b", 9: "g", i: "l", "|": "l" };

/** Letters of other scripts and accents turned into the plain letter they look like. @param {string} s */
export const skeleton = (s) => [...s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "")].map((c) => CONFUSABLES.get(c) ?? c).join("");

/** One form for everything that looks alike at a glance: paypa1, paypaI and pаypal all match paypal. @param {string} s */
export const fold = (s) => skeleton(s).replace(/[013457-9i|]/g, (c) => DIGITS[c]).replace(/rn/g, "m").replace(/vv/g, "w");

/** Edits between two words, counting swapped neighbours as one; stops early past `max`. @param {string} a @param {string} b @param {number} max */
export function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  /** @type {number[]} */ let two = [];
  let one = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      let v = Math.min(one[j] + 1, row[j - 1] + 1, one[j - 1] + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, two[j - 2] + 1);
      row.push(v);
      if (v < low) low = v;
    }
    if (low > max) return max + 1;
    two = one; one = row;
  }
  return one[b.length];
}

// Words that turn a brand name into bait, and harmless filler that often comes with them.
const LURES = new Set(("login logon signin secure security securepay verify verification verified account accounts update confirm support help helpdesk helpline customer care " +
  "payment payments pay billing bill invoice refund refunds rebate claim claims tax fee fees charge charges customs duty delivery deliveries redelivery redeliver reschedule rebook parcel parcels package " +
  "track tracking shipping alert alerts notice notification suspended locked unlock restore recover recovery reset password id auth code renew renewal subscription membership " +
  "prize reward rewards gift giftcard voucher winner survey bonus cancel payee device hold review appointment appointments vehicletax covid pass authorise authorize validate activity unusual blocked fraud penalty fine overdue arrears").split(" "));
const FILLER = new Set("uk gb my your the online app web mail info bank banking service services team centre center contact official portal new now live prime group mobile www co com".split(" "));
export const isLure = (/** @type {string} */ w) => LURES.has(w);

/** Can the word be cut into lure and filler words only, with at least one lure? @param {string} s */
export function onlyLures(s) {
  /** @type {(null | number)[]} most lures used to reach each position */
  const best = [0, ...Array(s.length).fill(null)];
  for (let i = 0; i < s.length; i++) {
    if (best[i] === null) continue;
    for (let n = 2; n <= 12 && i + n <= s.length; n++) {
      const w = s.slice(i, i + n);
      const v = LURES.has(w) ? 1 : FILLER.has(w) ? 0 : -1;
      if (v >= 0) best[i + n] = Math.max(best[i + n] ?? 0, /** @type {number} */ (best[i]) + v);
    }
  }
  return (best[s.length] ?? 0) > 0;
}
