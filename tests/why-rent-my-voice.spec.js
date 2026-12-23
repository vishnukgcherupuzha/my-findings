// Finding #007. The page is tested as built. The player needs recordings, which don't exist in every checkout, so its tests
// bundle the real page component in memory with a made-up clips.json, serve it with page.route and answer each MP3 request
// with a generated tone. Nothing is written to disk and the site has no hook for it.
import path from "node:path";
import { build } from "vite";
import { test, expect } from "./fixtures.js";
import clips from "../src/topics/why-rent-my-voice/clips.json" with { type: "json" };
import { CLIPS } from "../src/topics/why-rent-my-voice/transcripts.js";

const URL_ = "/why-rent-my-voice";
const SCENES = ["The bill", "Meet the two voices", "How cloning works", "So I tried it at home", "AI checking AI", "The honest bill", "The last word"];
const root = path.resolve(import.meta.dirname, "..");
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const watchErrors = (page) => { const errors = []; page.on("console", (m) => m.type() === "error" && !/net::ERR_FAILED/.test(m.text()) && errors.push(m.text())); page.on("pageerror", (e) => errors.push(e.message)); return errors; };
const hydrated = (page) => page.waitForFunction(() => !document.querySelector("astro-island[ssr]"));

for (const width of [390, 1280]) {
  test.describe(`${width}px`, () => {
    test.use({ viewport: { width, height: 844 } });

    test("the whole story is there, and nothing plays or loads by itself", async ({ page }) => {
      const errors = watchErrors(page), audio = [];
      page.on("request", (r) => r.url().includes("/findings/007/") && audio.push(r.url()));
      await page.goto(URL_);
      await hydrated(page);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Why am I renting my own voice?");
      await expect(page.locator(".rv-scene h2")).toHaveText(SCENES);
      await expect(page.locator(".rv-clip")).toHaveCount(6);
      const waiting = 6 - Object.keys(clips).length;
      await expect(page.getByText("Audio coming")).toHaveCount(waiting);
      await expect(page.locator(".rv-play button")).toHaveCount(6 - waiting);
      await expect(page.getByText("AI version of my voice")).toHaveCount(6);
      await expect(page.locator(".mt-card .f-top .label")).toHaveText(["#006", "#005"]);
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      expect(audio).toEqual([]);
      expect(errors).toEqual([]);
    });

    test("the picture stays while its four steps scroll past, and never covers their words", async ({ page }) => {
      await page.goto(URL_);
      await hydrated(page);
      const stage = page.locator(".rv-pin .rv-clone"), steps = page.locator(".rv-steps > li");
      for (let i = 0; i < 4; i++) {
        await steps.nth(i).evaluate((el, at) => { const r = el.getBoundingClientRect(); scrollTo({ top: scrollY + r.top + r.height / 2 - innerHeight * at, behavior: "instant" }); }, width < 860 ? 0.73 : 0.5);
        await expect(stage).toHaveAttribute("data-step", String(i));
        const pic = await stage.boundingBox(), words = await steps.nth(i).locator("h3").boundingBox();
        expect(pic.y).toBeGreaterThan(50);
        if (width < 860) expect(words.y).toBeGreaterThan(pic.y + pic.height); else expect(words.x).toBeGreaterThan(pic.x + pic.width);
      }
    });

    test("the picture matches the step on screen after a jump of any length", async ({ page }) => {
      await page.goto(URL_);
      await hydrated(page);
      const stage = page.locator(".rv-pin .rv-clone");
      const jump = (sel, n, at) => page.locator(sel).nth(n).evaluate((el, a) => scrollTo({ top: scrollY + el.getBoundingClientRect().top - innerHeight * a, behavior: "instant" }), at);
      // [where to, share of the screen above it, picture expected]
      for (const [sel, n, at, want] of [[".rv-steps > li", 2, 0.4, 2], ["#cloning", 0, 0.22, 0], [".rv-surprise", 0, 0.1, 3], ["#bill", 0, 0, 0], [".rv-steps > li", 3, 0.4, 3], [".rv-steps > li", 1, 0.4, 1], ["#last-word", 0, 0, 3], [".rv-steps > li", 0, 0.55, 0]]) {
        await jump(sel, n, at);
        await expect(stage, `${sel} ${n}`).toHaveAttribute("data-step", String(want));
      }
    });

    test("reduced motion: every step has its own finished picture", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(URL_);
      await hydrated(page);
      await expect(page.locator(".rv-pin")).toBeHidden();
      await expect(page.locator(".rv-still:visible")).toHaveCount(4);
      await expect(page.locator(".rv-homestage")).toHaveAttribute("data-step", "2");
      await expect(page.locator(".rv-take .yes")).toHaveCount(4);
      await expect(page.getByRole("button", { name: "Replay" })).toHaveCount(0);
      expect(await overflow(page)).toBeLessThanOrEqual(0);
    });
  });
}

test("stories play once and can be replayed", async ({ page }) => {
  await page.goto(URL_);
  await hydrated(page);
  const checking = page.locator("#checking");
  await expect(checking.locator(".yes")).toHaveCount(0);
  await checking.locator(".rv-judges").scrollIntoViewIfNeeded();
  await expect(checking.locator(".nope")).toHaveCount(1);
  await expect(checking.locator(".yes")).toHaveCount(4, { timeout: 8000 });
  await checking.getByRole("button", { name: "Replay" }).click();
  await expect(checking.locator(".yes")).toHaveCount(0);
  await expect(checking.locator(".yes")).toHaveCount(4, { timeout: 8000 });
});

test("without JavaScript the words and finished pictures are all there", async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const page = await ctx.newPage();
  await page.goto(URL_);
  await expect(page.locator(".rv-scene h2")).toHaveText(SCENES);
  await expect(page.locator(".rv-still:visible")).toHaveCount(4);
  await expect(page.locator(".rv-printer")).toHaveAttribute("data-step", "0");
  await expect(page.locator(".rv-homestage")).toHaveAttribute("data-step", "2");
  await ctx.close();
});

test("fits a 320px screen, and a finding about video links here", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(URL_);
  await hydrated(page);
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await page.goto("/how-ai-edits-video");
  await expect(page.locator(".tool", { hasText: "ElevenLabs MCP" }).getByRole("link", { name: "Why am I renting my own voice?" })).toHaveAttribute("href", URL_);
});

test.describe("the player, with recordings", () => {
  const SECONDS = 5.5; // long enough for the third sentence of rented-how, which starts at 3.76 s
  let bundle;
  const fake = Object.fromEntries(Object.keys(CLIPS).map((id) => [id, { seconds: SECONDS, peaks: Array.from({ length: 48 }, (_, i) => (i % 6) / 5), v: "test" }]));

  test.beforeAll(async () => {
    const entry = "\0voice-test";
    const out = await build({
      root, configFile: false, logLevel: "silent", publicDir: false,
      plugins: [{
        name: "fake-clips", enforce: "pre",
        resolveId: (id) => (id === "voice-test" ? entry : undefined),
        load(id) {
          if (id === entry) return `import "/src/index.css"; import { createElement } from "react"; import { createRoot } from "react-dom/client"; import Page from "/src/topics/why-rent-my-voice/index.jsx"; createRoot(document.getElementById("app")).render(createElement(Page));`;
          if (id.endsWith("why-rent-my-voice/clips.json")) return JSON.stringify(fake);
        },
      }],
      build: { write: false, minify: false, rollupOptions: { input: "voice-test" } },
    });
    bundle = Object.fromEntries(out.output.map((f) => [f.type === "chunk" ? "js" : path.extname(f.fileName).slice(1), f.code ?? f.source]));
  });

  /** A quiet tone as a WAV file; browsers go by the content, not the .mp3 in the address. */
  const tone = () => {
    const rate = 8000, n = rate * SECONDS, b = Buffer.alloc(44 + n * 2);
    b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
    b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
    for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(900 * Math.sin(i / 6)), 44 + i * 2);
    return b;
  };
  async function open(page) {
    const asked = [];
    await page.route("**/voice-test", (r) => r.fulfill({ contentType: "text/html", body: `<!doctype html><html lang="en" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${bundle.css}</style></head><body><div id="app"></div><script type="module" src="/voice-test.js"></script></body></html>` }));
    await page.route("**/voice-test.js", (r) => r.fulfill({ contentType: "text/javascript", body: bundle.js }));
    await page.route("**/findings/007/*", (r) => { asked.push(new URL(r.request().url())); return r.fulfill({ contentType: "audio/wav", body: tone() }); });
    await page.goto("/voice-test");
    return asked;
  }
  const clip = (page, id) => page.locator(`[data-clip="${id}"]`);

  test("downloads on the first press, one voice at a time, with captions", async ({ page }) => {
    const asked = await open(page);
    await expect(page.locator(".rv-play button")).toHaveCount(6);
    await page.waitForTimeout(300);
    expect(asked).toEqual([]);

    const rented = clip(page, "rented-same"), home = clip(page, "home-same");
    await rented.getByRole("button", { name: "Play the rented voice" }).focus();
    await page.keyboard.press("Enter");
    await expect(rented.getByRole("button", { name: "Pause the rented voice" })).toBeVisible();
    await expect(rented.locator(".rv-caption .on")).toHaveText("Same words, same person.");
    await expect(rented.locator(".rv-caption")).toHaveAttribute("aria-hidden", "true");
    await expect(rented.locator(".rv-bars .on").nth(4)).toBeAttached();
    expect(asked.map((u) => u.pathname + u.search)).toEqual(["/findings/007/rented-same.mp3?v=test"]);

    await home.getByRole("button").click();
    await expect(home.getByRole("button", { name: "Pause the home voice" })).toBeVisible();
    await expect(rented.getByRole("button", { name: "Play the rented voice" })).toBeVisible();
    await expect(home.locator(".rv-caption .on")).toHaveText("Different computer, different AI.", { timeout: 6000 });
    await expect(home.getByRole("button", { name: "Play the home voice" })).toBeVisible({ timeout: 8000 }); // ended
    await expect(home.locator(".rv-caption .on")).toHaveCount(0);
  });

  test("keyboard focus in scene 3 never lands behind the picture, and captions don't move the page", async ({ page, browserName }) => {
    const tab = browserName === "webkit" ? "Alt+Tab" : "Tab"; // Safari's plain Tab skips buttons by default
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page);
    const c = clip(page, "rented-how"), button = c.getByRole("button"), words = c.locator("summary"), pin = page.locator(".rv-pin");
    const clear = async (el) => {
      await expect(el).toBeFocused();
      await expect.poll(async () => { const a = await el.boundingBox(), p = await pin.boundingBox(); return a.y - 6 >= p.y + p.height && a.y + a.height <= 844; }).toBe(true);
    };
    // Put each control behind the picture first, then arrive by keyboard from either side.
    const hide = (el) => el.evaluate((e) => scrollTo({ top: scrollY + e.getBoundingClientRect().top - 300, behavior: "instant" }));
    await clip(page, "home-same").locator("summary").focus(); await hide(button);
    await page.keyboard.press(tab); await clear(button);
    await hide(words);
    await page.keyboard.press(tab); await clear(words);
    await page.locator("#at-home").getByRole("button", { name: "Replay" }).focus(); await hide(words);
    await page.keyboard.press(`Shift+${tab}`); await clear(words);
    await hide(button);
    await page.keyboard.press(`Shift+${tab}`); await clear(button);

    await expect(button).toHaveAccessibleDescription("How cloning works");
    const height = () => c.evaluate((e) => e.offsetHeight);
    const idle = await height();
    await button.click();
    await expect(c.locator(".rv-caption .on")).toHaveText("I already knew how to talk.", { timeout: 6000 });
    expect(await height()).toBe(idle);
  });

  test("a clip resumed by a media key stops the other one", async ({ page }) => {
    await page.addInitScript(() => { const A = window.Audio; window.made = []; window.Audio = function (src) { const a = new A(src); window.made.push(a); return a; }; });
    await open(page);
    const a = clip(page, "rented-same"), b = clip(page, "home-same");
    await a.getByRole("button").click();
    await expect(a.getByRole("button", { name: /Pause/ })).toBeVisible();
    await b.getByRole("button").click();
    await expect(b.getByRole("button", { name: /Pause/ })).toBeVisible();
    await page.evaluate(() => window.made[0].play());
    await expect(a.getByRole("button", { name: /Pause/ })).toBeVisible();
    await expect(b.getByRole("button", { name: /Play/ })).toBeVisible();
  });

  test("the words open from the keyboard", async ({ page }) => {
    await open(page);
    const c = clip(page, "rented-how");
    await c.getByText("Read the words").focus();
    await page.keyboard.press("Enter");
    await expect(c.getByText(CLIPS["rented-how"].text)).toBeVisible();
  });

  test("a failed download says so, and the next press tries again", async ({ page }) => {
    await open(page);
    let broken = true;
    await page.route("**/findings/007/home-end.mp3*", (r) => (broken ? r.fulfill({ status: 404, body: "" }) : r.fallback()));
    const c = clip(page, "home-end");
    await c.getByRole("button").click();
    await expect(c.getByRole("status")).toHaveText("Couldn't play. Try again.");
    broken = false;
    await c.getByRole("button", { name: "Play the home voice" }).click();
    await expect(c.getByRole("button", { name: "Pause the home voice" })).toBeVisible();
    await expect(c.getByRole("status")).toBeEmpty();
  });
});
