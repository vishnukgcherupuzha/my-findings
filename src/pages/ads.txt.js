import { SITE } from "../site.js";

// Required by AdSense. Generated from PUBLIC_ADSENSE_CLIENT (ca-pub-XXXX -> pub-XXXX).
export function GET() {
  const pub = SITE.adsenseClient.replace(/^ca-/, "");
  const body = pub ? `google.com, ${pub}, DIRECT, f08c47fec0942fa0\n` : "# Add PUBLIC_ADSENSE_CLIENT to enable\n";
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
