// Colour utilities: conversions, recent colours and the eyedropper.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/* ---------- colour maths ---------- */
export function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const rgbToHex = (r, g, b) => `#${[r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
export function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [((h * 60) + 360) % 360, max ? d / max : 0, max];
}
export function hsvToRgb(h, s, v) {
  const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return [f(5) * 255, f(3) * 255, f(1) * 255];
}
/** Any CSS colour -> #RRGGBB (uses the browser's parser). */
export function toHex(css) {
  if (!css || css === "transparent") return null;
  if (/^#[0-9a-f]{6}$/i.test(css)) return css.toUpperCase();
  const c = document.createElement("canvas").getContext("2d");
  c.fillStyle = "#000"; c.fillStyle = css;
  const v = c.fillStyle;
  if (v.startsWith("#")) return v.toUpperCase();
  const m = v.match(/\d+(\.\d+)?/g);
  return m ? rgbToHex(+m[0], +m[1], +m[2]) : null;
}

/* ---------- recent colours (shared across all pickers) ---------- */
const RECENT_KEY = "pe-recent-colors";
export const readRecent = () => { try { return JSON.parse(localStorage.getItem(RECENT_KEY)) || []; } catch { return []; } };
export function pushRecent(hex) {
  if (!hex) return;
  const list = [hex.toUpperCase(), ...readRecent().filter((c) => c !== hex.toUpperCase())].slice(0, 8);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(list)); } catch { /* storage disabled */ }
}

/* ---------- eyedropper ---------- */
export const hasNativeEyedropper = typeof window !== "undefined" && "EyeDropper" in window;
const nativeNow = () => typeof window !== "undefined" && "EyeDropper" in window;

/** Fallback: click any point on a PDF page and read the colour from the page render + elements above it. */
function pickFromPages() {
  return new Promise((resolve) => {
    const veil = document.createElement("div");
    veil.className = "pe-dropper-veil";
    veil.innerHTML = '<div class="pe-dropper-tip">Click anywhere on a page to pick its colour · Esc to cancel</div><div class="pe-dropper-loupe"></div>';
    document.body.appendChild(veil);
    const loupe = veil.querySelector(".pe-dropper-loupe");
    const sample = (x, y) => {
      veil.style.pointerEvents = "none";
      const stack = document.elementsFromPoint(x, y);
      veil.style.pointerEvents = "";
      // Topmost painted element wins: rect fill, table cell, text colour, else the page raster.
      for (const el of stack) {
        if (el.classList?.contains("pe-bg")) {
          const r = el.getBoundingClientRect(), c = document.createElement("canvas");
          c.width = 1; c.height = 1;
          const ctx = c.getContext("2d");
          ctx.drawImage(el, ((x - r.left) / r.width) * el.naturalWidth, ((y - r.top) / r.height) * el.naturalHeight, 1, 1, 0, 0, 1, 1);
          const d = ctx.getImageData(0, 0, 1, 1).data;
          return rgbToHex(d[0], d[1], d[2]);
        }
        if (el.closest?.(".pe-page")) {
          const cs = getComputedStyle(el);
          if (el.classList.contains("k-text")) return toHex(cs.color);
          const bg = cs.backgroundColor;
          if (bg && !/rgba\(.*,\s*0\)$/.test(bg) && bg !== "transparent") return toHex(bg);
        }
        if (el.classList?.contains("pe-page")) return "#FFFFFF";
      }
      return null;
    };
    const move = (e) => {
      const hex = sample(e.clientX, e.clientY);
      loupe.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 14}px)`;
      loupe.style.background = hex || "transparent";
      loupe.dataset.hex = hex || "";
    };
    const done = (hex) => { veil.remove(); removeEventListener("keydown", key, true); resolve(hex); };
    const key = (e) => { if (e.key === "Escape") { e.stopPropagation(); done(null); } };
    veil.addEventListener("pointermove", move);
    veil.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); done(sample(e.clientX, e.clientY)); });
    addEventListener("keydown", key, true);
  });
}

export async function eyedrop() {
  if (nativeNow()) {
    try { const r = await new window.EyeDropper().open(); return r.sRGBHex ? toHex(r.sRGBHex) : null; } catch { return null; }
  }
  return pickFromPages();
}

