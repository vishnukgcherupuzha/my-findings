// 1080x1350 share image for Finding #005, same brand canvas style as #002/#004.
const C = { paper: "#14160F", ink: "#F1EDE1", ink2: "#C7CCB6", ink3: "#8E937F", lime: "#CBF53D", dot: "rgba(241,237,225,.07)" };

export async function renderScoreCard({ pct, verdict, right, total, url }) {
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
  ctx.fillText("HOW DOES AI ACTUALLY THINK?", P, 130);
  ctx.fillStyle = C.ink; ctx.font = "800 72px 'Inter Variable', Inter, sans-serif";
  ctx.fillText("I think", P, 270);
  ctx.fillStyle = C.lime; ctx.font = "700 280px 'JetBrains Mono Variable', monospace";
  ctx.fillText(`${pct}%`, P - 10, 540);
  ctx.fillStyle = C.ink; ctx.font = "800 72px 'Inter Variable', Inter, sans-serif";
  ctx.fillText("like an AI 🤖", P, 650);

  ctx.fillStyle = C.ink2; ctx.font = "600 44px 'Inter Variable', Inter, sans-serif";
  ctx.fillText(verdict, P, 760);

  // score pips
  for (let i = 0; i < total; i++) {
    ctx.fillStyle = i < right ? C.lime : "rgba(241,237,225,.14)";
    ctx.beginPath(); ctx.roundRect(P + i * 104, 830, 88, 22, 11); ctx.fill();
  }
  ctx.fillStyle = C.ink3; ctx.font = "500 26px 'JetBrains Mono Variable', monospace";
  ctx.fillText(`${right}/${total} GUESSES MATCHED THE AI`, P, 910);

  ctx.fillStyle = C.ink; ctx.font = "700 44px 'Inter Variable', Inter, sans-serif";
  ctx.fillText("Can you beat me? Play the 6 tiny games ↓", P, 1060);

  ctx.font = "700 56px 'Inter Variable', Inter, sans-serif";
  const wm = "vshnooooo";
  ctx.fillStyle = C.ink; ctx.fillText(wm, P, H - 110);
  ctx.fillStyle = C.lime; ctx.fillText("o", P + ctx.measureText(wm).width, H - 110);
  ctx.fillStyle = C.ink3; ctx.font = "500 26px 'JetBrains Mono Variable', monospace";
  ctx.fillText(`${url}/how-ai-thinks`.toUpperCase(), P, H - 62);
  ctx.textAlign = "right"; ctx.fillText("FINDING #005", W - P, H - 62);
  return new Promise((res) => cv.toBlob(res, "image/png"));
}
