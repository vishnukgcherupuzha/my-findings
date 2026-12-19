// 1080x1350 share image for Finding #006, same brand canvas style as #005.
const C = { paper: "#14160F", ink: "#F1EDE1", ink2: "#C7CCB6", ink3: "#8E937F", lime: "#CBF53D", dot: "rgba(241,237,225,.07)" };

function wrap(ctx, text, x, y, max, lh) {
  let line = "";
  for (const w of text.split(" ")) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > max && line) { ctx.fillText(line, x, y); y += lh; line = w; } else line = t;
  }
  ctx.fillText(line, x, y);
  return y;
}

export async function renderScoreCard({ verdict, right, total, url }) {
  await document.fonts?.ready;
  const W = 1080, H = 1350, cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = C.paper; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = C.dot;
  for (let y = 18; y < H; y += 36) for (let x = 18; x < W; x += 36) { ctx.beginPath(); ctx.arc(x, y, 1.8, 0, 7); ctx.fill(); }
  const g = ctx.createRadialGradient(780, 420, 0, 780, 420, 640);
  g.addColorStop(0, "rgba(203,245,61,.18)"); g.addColorStop(1, "rgba(203,245,61,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  const P = 84;
  ctx.fillStyle = C.ink3; ctx.font = "500 26px 'JetBrains Mono Variable', monospace";
  ctx.fillText("HOW DOES AI ACTUALLY EDIT A VIDEO?", P, 130);
  ctx.fillStyle = C.ink; ctx.font = "800 72px 'Inter Variable', Inter, sans-serif";
  ctx.fillText("I directed the crew", P, 270);
  ctx.fillStyle = C.lime; ctx.font = "700 240px 'JetBrains Mono Variable', monospace";
  ctx.fillText(`${right}/${total}`, P - 10, 520);
  ctx.fillStyle = C.ink2; ctx.font = "600 44px 'Inter Variable', Inter, sans-serif";
  const y = wrap(ctx, verdict, P, 640, W - 2 * P, 56);

  const pip = (W - 2 * P) / total;
  for (let i = 0; i < total; i++) {
    ctx.fillStyle = i < right ? C.lime : "rgba(241,237,225,.14)";
    ctx.beginPath(); ctx.roundRect(P + i * pip, y + 70, pip - 8, 22, 11); ctx.fill();
  }
  ctx.fillStyle = C.ink; ctx.font = "700 44px 'Inter Variable', Inter, sans-serif";
  wrap(ctx, "The AI never watched my video. Play the 8 tiny games ↓", P, 1020, W - 2 * P, 56);

  ctx.font = "700 56px 'Inter Variable', Inter, sans-serif";
  const wm = "vshnooooo";
  ctx.fillStyle = C.ink; ctx.fillText(wm, P, H - 110);
  ctx.fillStyle = C.lime; ctx.fillText("o", P + ctx.measureText(wm).width, H - 110);
  ctx.fillStyle = C.ink3; ctx.font = "500 26px 'JetBrains Mono Variable', monospace";
  ctx.fillText(`${url}/how-ai-edits-video`.toUpperCase(), P, H - 62);
  ctx.textAlign = "right"; ctx.fillText("FINDING #006", W - P, H - 62);
  return new Promise((res) => cv.toBlob(res, "image/png"));
}
