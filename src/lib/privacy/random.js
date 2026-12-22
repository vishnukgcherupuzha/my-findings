// Secure random choices. Only crypto.getRandomValues, never Math.random, and no biased modulo: values from the uneven
// tail of the 32-bit range are thrown away and drawn again (rejection sampling).
const RANGE = 2 ** 32;

/** Uniform whole number in 0..max-1. @param {number} max @param {(a: Uint32Array) => Uint32Array} [fill] for tests */
export function randomInt(max, fill = (a) => crypto.getRandomValues(a)) {
  if (!Number.isInteger(max) || max < 1 || max > RANGE) throw new RangeError("max must be a whole number from 1 to 2^32");
  const limit = RANGE - (RANGE % max);
  const a = new Uint32Array(1);
  do fill(a); while (a[0] >= limit);
  const v = a[0] % max;
  a[0] = 0;
  return v;
}
/** One item, each equally likely. @template T @param {ArrayLike<T>} list @returns {T} */
export const pick = (list) => list[randomInt(list.length)];
/** New array in a uniformly random order (Fisher-Yates). @template T @param {T[]} list @returns {T[]} */
export function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
