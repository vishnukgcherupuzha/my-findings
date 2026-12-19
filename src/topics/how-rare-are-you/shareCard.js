// Draws a shareable 1080x1350 result card on a canvas, in the vshnoooooo brand (dark sage + lime).
const C = { paper: "#14160F", surface: "#1F2219", ink: "#F1EDE1", ink2: "#C7CCB6", ink3: "#8E937F", lime: "#CBF53D", onLime: "#1C1F16", dot: "rgba(241,237,225,.07)" };

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export async function renderResultCard({ count, countText, oneInText, verdict, place, traits, url }) {
  await document.fonts?.ready;
  const W = 1080, H = 1350, cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d");

  // background + dot grid
  ctx.fillStyle = C.paper; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = C.dot;
  for (let y = 18; y < H; y += 36) for (let x = 18; x < W; x += 36) { ctx.beginPath(); ctx.arc(x, y, 1.8, 0, 7); ctx.fill(); }
  const g = ctx.createRadialGradient(820, 260, 0, 820, 260, 620);
  g.addColorStop(0, "rgba(203,245,61,.16)"); g.addColorStop(1, "rgba(203,245,61,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  const P = 84;
  // label
  ctx.fillStyle = C.ink3; ctx.font = "500 26px 'JetBrains Mono Variable', monospace";
  ctx.fillText("HOW RARE ARE YOU?", P, 130);

  // headline
  ctx.fillStyle = C.ink; ctx.font = "800 64px 'Inter Variable', Inter, sans-serif";
  ctx.fillText(count < 1 ? "Statistically, I might be" : "I'm one of only", P, 240);

  // big number
  ctx.fillStyle = C.lime; ctx.font = "700 170px 'JetBrains Mono Variable', monospace";
  let big = count < 1 ? "the only one" : countText;
  let size = 170;
  while (ctx.measureText(big).width > W - P * 2 && size > 60) { size -= 8; ctx.font = `700 ${size}px 'JetBrains Mono Variable', monospace`; }
  ctx.fillText(big, P, 240 + 40 + size * 0.85);
  const afterBig = 310 + size;

  ctx.fillStyle = C.ink2; ctx.font = "500 40px 'Inter Variable', Inter, sans-serif";
  if (count >= 1) ctx.fillText(`people ${place} like me`, P, afterBig + 40);

  // verdict chip
  ctx.font = "700 34px 'Inter Variable', Inter, sans-serif";
  const chip = `${verdict} · 1 in ${oneInText}`;
  const cw = ctx.measureText(chip).width + 96;
  rr(ctx, P, afterBig + 90, cw, 76, 38); ctx.fillStyle = C.lime; ctx.fill();
  ctx.fillStyle = C.onLime; ctx.beginPath(); ctx.arc(P + 40, afterBig + 128, 9, 0, 7); ctx.fill();
  ctx.fillText(chip, P + 64, afterBig + 140);

  // traits
  let y = afterBig + 250;
  ctx.fillStyle = C.ink3; ctx.font = "500 24px 'JetBrains Mono Variable', monospace";
  ctx.fillText("MY TRAITS", P, y);
  y += 30;
  ctx.font = "500 28px 'Inter Variable', Inter, sans-serif";
  let x = P;
  for (const t of traits) {
    const w = ctx.measureText(t).width + 44;
    if (x + w > W - P) { x = P; y += 66; }
    if (y > H - 230) break;
    rr(ctx, x, y, w, 52, 26); ctx.fillStyle = C.surface; ctx.fill();
    ctx.strokeStyle = "rgba(241,237,225,.1)"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = C.ink; ctx.fillText(t, x + 22, y + 35);
    x += w + 12;
  }

  // footer: wordmark + url
  ctx.font = "700 56px 'Inter Variable', Inter, sans-serif";
  const wm = "vshnooooo";
  ctx.fillStyle = C.ink; ctx.fillText(wm, P, H - 110);
  ctx.fillStyle = C.lime; ctx.fillText("o", P + ctx.measureText(wm).width, H - 110);
  ctx.fillStyle = C.ink3; ctx.font = "500 26px 'JetBrains Mono Variable', monospace";
  ctx.fillText(url.toUpperCase(), P, H - 62);
  ctx.textAlign = "right"; ctx.fillText("JUST FOR FUN", W - P, H - 62);

  return new Promise((res) => cv.toBlob(res, "image/png"));
}
