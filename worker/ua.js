// Short, human-readable "Browser on OS" from a User-Agent string, e.g. "Chrome 131 on macOS".
// Order matters: Edge/Opera/Samsung include "Chrome", Chrome includes "Safari".
const BROWSERS = [
  ["Edge", /Edg(?:e|A|iOS)?\/(\d+)/],
  ["Opera", /(?:OPR|Opera)\/(\d+)/],
  ["Samsung Internet", /SamsungBrowser\/(\d+)/],
  ["Firefox", /(?:Firefox|FxiOS)\/(\d+)/],
  ["Chrome", /(?:Chrome|CriOS)\/(\d+)/],
  ["Safari", /Version\/(\d+)[\d.]* (?:Mobile\/\S+ )?Safari/],
];
const SYSTEMS = [
  ["iOS", /iPhone|iPad|iPod/],
  ["Android", /Android/],
  ["Windows", /Windows/],
  ["ChromeOS", /CrOS/],
  ["macOS", /Mac OS X|Macintosh/],
  ["Linux", /Linux/],
];

/** @param {string | null | undefined} ua */
export function describeUA(ua) {
  if (!ua) return null;
  const b = BROWSERS.find(([, re]) => re.test(ua));
  const os = SYSTEMS.find(([, re]) => re.test(ua))?.[0];
  const name = b ? `${b[0]} ${ua.match(b[1])[1]}` : null;
  if (!name && !os) return ua.slice(0, 120);
  return [name || "Unknown browser", os && `on ${os}`].filter(Boolean).join(" ");
}
