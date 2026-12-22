// ID photo protector: the "For … only" stamp. The wording always has the same shape and the stamp is always repeated over
// the whole picture, so it can't be used to write something else on a document. Sizes are shares of the picture's longer
// side, so the preview and the saved file look the same.
import { tileCentres } from "../../image/watermark-image/watermark.js";

export const PURPOSES = [["rental", "Rental", "rental application"], ["job", "Job", "job application"], ["hotel", "Hotel", "hotel check-in"], ["account", "New account", "account opening"], ["other", "Other", ""]];
export const COLOURS = [["blue", "Blue", "#1D4ED8"], ["red", "Red", "#C62828"], ["dark", "Black", "#1C1F16"]];
/** The lowest values still leave a stamp that is easy to see (tests check this). */
export const LIMITS = { opacity: { min: 30, max: 75, step: 5 }, size: { min: 2.2, max: 4.4, step: 0.2 } };
export const DEFAULT_LOOK = { colour: "blue", opacity: 45, size: 2.8 };
export const TEXT_MAX = 40;
const ANGLE = -30;

const clamp = (v, { min, max }) => Math.min(max, Math.max(min, Number(v) || min));

/** Letters, numbers, spaces and simple punctuation only, on one line. */
export const cleanText = (s) => String(s ?? "").normalize("NFC").replace(/[^\p{L}\p{M}\p{N} &'’.,/()-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, TEXT_MAX).trim();
/** People type the whole phrase; keep only the middle, so it never reads "For for a visa only only". */
export const cleanPurpose = (s) => cleanText(s).replace(/^for(\s+|$)/i, "").replace(/(^|\s+)only[.,]?$/i, "").trim();

/** "Dec 2026" or "22 Dec 2026". Always today: a copy shouldn't carry a made-up date. */
export function stampDate(style = "month", now = new Date()) {
  const month = now.toLocaleDateString("en-GB", { month: "short" }).slice(0, 3), y = now.getFullYear();
  return style === "day" ? `${now.getDate()} ${month} ${y}` : `${month} ${y}`;
}

/**
 * @param {{ purpose: string, recipient?: string, date: string }} p
 * @returns {{ text: string, lines: string[] } | null} null until there is a purpose
 */
export function stampText({ purpose, recipient, date }) {
  const what = cleanPurpose(purpose), who = cleanText(recipient);
  if (!what) return null;
  const first = `For ${what} only`, second = [who, date].filter(Boolean).join(", ");
  return { text: `${first}, ${second}`, lines: who || first.length + second.length > 36 ? [first, second] : [`${first}, ${second}`] };
}

/**
 * Repeat the stamp diagonally over a W×H picture.
 * @param {CanvasRenderingContext2D} ctx @param {number} W @param {number} H
 * @param {string[]} lines @param {{ colour: string, opacity: number, size: number }} look
 */
export function drawStamp(ctx, W, H, lines, look) {
  const px = Math.max(6, (Math.max(W, H) * clamp(look.size, LIMITS.size)) / 100), lead = px * 1.22;
  const font = `750 ${px}px "Inter Variable", Inter, Arial, sans-serif`;
  const mark = document.createElement("canvas"), m = mark.getContext("2d");
  m.font = font;
  const wide = Math.max(...lines.map((l) => m.measureText(l).width)), edge = px * 0.2;
  mark.width = Math.ceil(wide + edge * 2); mark.height = Math.ceil(lead * lines.length + edge * 2);
  // A light edge round dark letters, so the stamp shows on dark hair and clothes as well as on pale paper.
  Object.assign(m, { font, textBaseline: "middle", textAlign: "center", lineJoin: "round", lineWidth: px * 0.16, strokeStyle: "rgba(255,255,255,.85)", fillStyle: (COLOURS.find((c) => c[0] === look.colour) ?? COLOURS[0])[2] });
  lines.forEach((l, i) => { const y = edge + lead * (i + 0.5); m.strokeText(l, mark.width / 2, y); m.fillText(l, mark.width / 2, y); });
  ctx.save();
  ctx.globalAlpha = clamp(look.opacity, LIMITS.opacity) / 100;
  ctx.translate(W / 2, H / 2); ctx.rotate((ANGLE * Math.PI) / 180);
  for (const [x, y] of tileCentres(W, H, mark.width + px * 2.4, mark.height + px * 1.5, 0)) ctx.drawImage(mark, x - mark.width / 2, y - mark.height / 2);
  ctx.restore();
}
