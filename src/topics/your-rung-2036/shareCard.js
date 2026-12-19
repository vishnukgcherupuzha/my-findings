// 1080x1350 share image for Finding #004, same brand canvas style as #002's card.
const C = { paper: "#14160F", ink: "#F1EDE1", ink2: "#C7CCB6", ink3: "#8E937F", lime: "#CBF53D", dot: "rgba(241,237,225,.07)" };

function wrap(ctx, text, x, y, maxW, lh) {
  let line = "";
  for (const w of text.split(" ")) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > maxW && line) { ctx.fillText(line, x, y); y += lh; line = w; } else line = t;
  }
  ctx.fillText(line, x, y);
  return y + lh;
}

export async function renderRungCard({ from, rung, nextRung, url }) {
  await document.fonts?.ready;
  const W = 1080, H = 1350, cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = C.paper; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = C.dot;
  for (let y = 18; y < H; y += 36) for (let x = 18; x < W; x += 36) { ctx.beginPath(); ctx.arc(x, y, 1.8, 0, 7); ctx.fill(); }
  const g = ctx.createRadialGradient(820, 260, 0, 820, 260, 620);
  g.addColorStop(0, "rgba(203,245,61,.16)"); g.addColorStop(1, "rgba(203,245,61,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  const P = 84;
  ctx.fillStyle = C.ink3; ctx.font = "500 26px 'JetBrains Mono Variable', monospace";
  ctx.fillText("WHERE'S YOUR RUNG IN 2036?", P, 130);
  ctx.fillStyle = C.ink; ctx.font = "800 64px 'Inter Variable', Inter, sans-serif";
  ctx.fillText("In 2036 my rung is", P, 260);
  let size = 150;
  ctx.font = `700 ${size}px 'JetBrains Mono Variable', monospace`;
  while (ctx.measureText(rung).width > W - P * 2 && size > 60) { size -= 8; ctx.font = `700 ${size}px 'JetBrains Mono Variable', monospace`; }
  ctx.fillStyle = C.lime; ctx.fillText(rung, P, 300 + size * 0.85);
  ctx.fillStyle = C.ink2; ctx.font = "500 40px 'Inter Variable', Inter, sans-serif";
  let y = wrap(ctx, `from ${from}`, P, 400 + size, W - P * 2, 52);
  ctx.fillStyle = C.ink3; ctx.font = "500 24px 'JetBrains Mono Variable', monospace";
  ctx.fillText("NEXT RUNG TO AIM FOR", P, y + 80);
  ctx.fillStyle = C.ink; ctx.font = "800 56px 'Inter Variable', Inter, sans-serif";
  ctx.fillText(nextRung, P, y + 150);

  ctx.font = "700 56px 'Inter Variable', Inter, sans-serif";
  const wm = "vshnooooo";
  ctx.fillStyle = C.ink; ctx.fillText(wm, P, H - 110);
  ctx.fillStyle = C.lime; ctx.fillText("o", P + ctx.measureText(wm).width, H - 110);
  ctx.fillStyle = C.ink3; ctx.font = "500 26px 'JetBrains Mono Variable', monospace";
  ctx.fillText(url.toUpperCase(), P, H - 62);
  ctx.textAlign = "right"; ctx.fillText("FINDING #004", W - P, H - 62);
  return new Promise((res) => cv.toBlob(res, "image/png"));
}
