import { describe, it, expect, vi } from "vitest";
import { describeUA } from "../../worker/ua.js";
import { onRequestPost } from "../../worker/feedback.js";

describe("describeUA", () => {
  const cases = [
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", "Chrome 131 on macOS"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0", "Edge 131 on Windows"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0", "Firefox 133 on Windows"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1", "Safari 18 on iOS"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1", "Chrome 131 on iOS"],
    ["Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36", "Samsung Internet 26 on Android"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15", "Safari 18 on macOS"],
  ];
  for (const [ua, want] of cases) it(want, () => expect(describeUA(ua)).toBe(want));
  it("handles a missing header", () => expect(describeUA(null)).toBeNull());
});

function setup() {
  const run = vi.fn(async () => ({}));
  const bind = vi.fn(() => ({ run }));
  const env = { DB: { prepare: vi.fn(() => ({ bind })) } };
  return { env, bind };
}
const req = (body, { ua = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", cf } = {}) => {
  const r = new Request("https://x/api/feedback", { method: "POST", headers: { "content-type": "application/json", "User-Agent": ua }, body: JSON.stringify(body) });
  if (cf) Object.defineProperty(r, "cf", { value: cf });
  return r;
};

describe("POST /api/feedback", () => {
  it("stores name, country and browser", async () => {
    const { env, bind } = setup();
    const res = await onRequestPost({ request: req({ slug: "merge-pdf", message: "hi", name: " Asha\n", country: "India" }), env });
    expect((await res.json()).ok).toBe(true);
    const args = bind.mock.calls[0];
    expect(args.slice(5)).toEqual(["Asha", "India", "Chrome 131 on macOS"]);
  });
  it("falls back to Cloudflare's country when left blank, and keeps name empty", async () => {
    const { env, bind } = setup();
    await onRequestPost({ request: req({ slug: "merge-pdf", helpful: true }, { cf: { country: "GB" } }), env });
    expect(bind.mock.calls[0].slice(5)).toEqual([null, "GB", "Chrome 131 on macOS"]);
  });
});
