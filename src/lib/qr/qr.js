// QR payload builders (what goes inside the code) and the QR geometry used by both the SVG and PNG renderers.
// Pure functions, no DOM. Everything runs in the browser, nothing is sent anywhere.
import qrcode from "qrcode-generator";

// The library encodes strings as Latin-1 by default. Use UTF-8 so emoji, accents and non-Latin scripts work.
qrcode.stringToBytes = (s) => Array.from(new TextEncoder().encode(s));

const esc = (s, chars) => String(s ?? "").replace(new RegExp(`([${chars}])`, "g"), "\\$1");
const vEsc = (s) => String(s ?? "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");
const telClean = (s) => String(s ?? "").replace(/[^\d+]/g, "");

/** Build the text stored in the QR code for each content type. Returns "" when required fields are missing. */
export function buildPayload(type, f = {}) {
  switch (type) {
    case "url": {
      const u = (f.url || "").trim();
      if (!u) return "";
      return /^[a-z][a-z\d+.-]*:/i.test(u) ? u : `https://${u}`;
    }
    case "text": return f.text || "";
    case "wifi": {
      if (!f.ssid) return "";
      const sec = f.security === "nopass" ? "nopass" : f.security || "WPA";
      const parts = [`T:${sec}`, `S:${esc(f.ssid, '\\\\;,:"')}`];
      if (sec !== "nopass" && f.password) parts.push(`P:${esc(f.password, '\\\\;,:"')}`);
      if (f.hidden) parts.push("H:true");
      return `WIFI:${parts.join(";")};;`;
    }
    case "email": {
      if (!f.to) return "";
      const q = [f.subject && `subject=${encodeURIComponent(f.subject)}`, f.body && `body=${encodeURIComponent(f.body)}`].filter(Boolean).join("&");
      return `mailto:${f.to.trim()}${q ? `?${q}` : ""}`;
    }
    case "phone": return f.phone ? `tel:${telClean(f.phone)}` : "";
    case "sms": return f.phone ? `SMSTO:${telClean(f.phone)}:${f.message || ""}` : "";
    case "vcard": {
      if (!f.firstName && !f.lastName && !f.org) return "";
      const lines = ["BEGIN:VCARD", "VERSION:3.0",
        `N:${vEsc(f.lastName)};${vEsc(f.firstName)};;;`,
        `FN:${vEsc([f.firstName, f.lastName].filter(Boolean).join(" ") || f.org)}`];
      if (f.org) lines.push(`ORG:${vEsc(f.org)}`);
      if (f.title) lines.push(`TITLE:${vEsc(f.title)}`);
      if (f.phone) lines.push(`TEL;TYPE=CELL:${telClean(f.phone)}`);
      if (f.email) lines.push(`EMAIL:${vEsc(f.email.trim())}`);
      if (f.website) lines.push(`URL:${vEsc(f.website.trim())}`);
      if (f.address) lines.push(`ADR:;;${vEsc(f.address)};;;;`);
      lines.push("END:VCARD");
      return lines.join("\r\n");
    }
    default: return "";
  }
}

/**
 * Encode text into a QR matrix. Throws a friendly Error if the content is too long.
 * @param {string} text @param {"L"|"M"|"Q"|"H"} ec error correction level
 */
export function makeMatrix(text, ec = "M") {
  const q = qrcode(0, ec);
  q.addData(text, "Byte");
  try { q.make(); } catch { throw new Error("That's too much content for one QR code. Try shortening it."); }
  const n = q.getModuleCount();
  return { size: n, isDark: (r, c) => q.isDark(r, c) };
}

/** Relative luminance and WCAG contrast ratio of two #rrggbb colours. */
const lum = (hex) => {
  const v = hex.replace("#", "").match(/../g).map((h) => parseInt(h, 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
};
export const contrastRatio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

/** Plain-English scan warnings for the chosen options. */
export function scanWarnings({ fg, bg, margin, logoScale, hasLogo }) {
  const w = [];
  const cr = contrastRatio(fg, bg);
  if (cr < 3) w.push({ level: "danger", text: `The colours are too close (contrast ${cr.toFixed(1)}:1). Many phones won't scan this. Aim for at least 4:1.` });
  else if (cr < 4) w.push({ level: "warn", text: `Contrast is a bit low (${cr.toFixed(1)}:1). Some older phones may struggle. Darker code or lighter background helps.` });
  if (lum(fg) > lum(bg)) w.push({ level: "warn", text: "Light code on a dark background is inverted. Some scanner apps can't read inverted codes." });
  if (margin < 2) w.push({ level: "warn", text: "A small margin can stop the code being found, especially on busy backgrounds. 4 is the standard." });
  if (hasLogo && logoScale > 0.25) w.push({ level: logoScale > 0.3 ? "danger" : "warn", text: "The logo is big. It covers part of the code, and above about 25% of the width it may stop scanning. Test it with your phone." });
  return w;
}

/**
 * Geometry for one QR code: an SVG path for the dark modules in module units (0..total), and the logo box.
 * Modules under the logo are left out so the logo sits on a clean background.
 * @param {{ size:number, isDark:(r:number,c:number)=>boolean }} m
 * @param {{ margin:number, style:"square"|"rounded"|"dots", logoScale?:number }} o logoScale 0 for none
 */
export function qrGeometry(m, { margin, style, logoScale = 0 }) {
  const total = m.size + margin * 2;
  let logo = null, clear = () => false;
  if (logoScale > 0) {
    // Odd number of modules so the box is centred on a module grid.
    let k = Math.round(m.size * logoScale); if (k % 2 === 0) k += 1;
    const start = (m.size - k) / 2;
    const pad = 1; // one module of clear space around the logo
    logo = { x: margin + start, y: margin + start, size: k, pad };
    clear = (r, c) => r >= start - pad && r < start + k + pad && c >= start - pad && c < start + k + pad;
  }
  const finder = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= m.size - 7) || (r >= m.size - 7 && c < 7);
  let d = "";
  const f = (n) => +n.toFixed(3);
  for (let r = 0; r < m.size; r++) {
    for (let c = 0; c < m.size; c++) {
      if (!m.isDark(r, c) || clear(r, c)) continue;
      const x = c + margin, y = r + margin;
      // Finder patterns stay square-ish for reliable scanning, whatever the style.
      if (style === "dots" && !finder(r, c)) {
        const rr = 0.45;
        d += `M${f(x + 0.5 - rr)} ${f(y + 0.5)}a${rr} ${rr} 0 1 0 ${f(rr * 2)} 0a${rr} ${rr} 0 1 0 ${f(-rr * 2)} 0z`;
      } else if (style === "rounded" || style === "dots") {
        // Round only the corners that have no dark neighbour, so connected modules stay joined.
        const dk = (rr, cc) => rr >= 0 && cc >= 0 && rr < m.size && cc < m.size && m.isDark(rr, cc) && !clear(rr, cc);
        const up = dk(r - 1, c), dn = dk(r + 1, c), lf = dk(r, c - 1), rt = dk(r, c + 1);
        const R = 0.4;
        const tl = !up && !lf ? R : 0, tr = !up && !rt ? R : 0, br = !dn && !rt ? R : 0, bl = !dn && !lf ? R : 0;
        d += `M${f(x + tl)} ${y}H${f(x + 1 - tr)}${tr ? `a${R} ${R} 0 0 1 ${R} ${R}` : ""}V${f(y + 1 - br)}${br ? `a${R} ${R} 0 0 1 ${-R} ${R}` : ""}H${f(x + bl)}${bl ? `a${R} ${R} 0 0 1 ${-R} ${-R}` : ""}V${f(y + tl)}${tl ? `a${R} ${R} 0 0 1 ${R} ${-R}` : ""}z`;
      } else {
        d += `M${x} ${y}h1v1h-1z`;
      }
    }
  }
  return { total, d, logo };
}

const xml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

/** Standalone SVG string. `logo` is a data: URL (never a remote URL), embedded so the file works offline. */
export function toSvg(geo, { fg, bg, px, logo }) {
  const { total, d, logo: box } = geo;
  const img = box && logo
    ? `<rect x="${box.x - box.pad + 0.25}" y="${box.y - box.pad + 0.25}" width="${box.size + box.pad * 2 - 0.5}" height="${box.size + box.pad * 2 - 0.5}" rx="1" fill="${xml(bg)}"/><image href="${xml(logo)}" x="${box.x}" y="${box.y}" width="${box.size}" height="${box.size}" preserveAspectRatio="xMidYMid meet"/>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${px}" height="${px}" shape-rendering="${d.includes("a") ? "geometricPrecision" : "crispEdges"}"><rect width="${total}" height="${total}" fill="${xml(bg)}"/><path d="${d}" fill="${xml(fg)}"/>${img}</svg>`;
}
