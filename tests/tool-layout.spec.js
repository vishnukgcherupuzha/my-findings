// Tool page layout across screen sizes: no sideways scroll, sticky scrollable tool list, right panel on wide screens.
import { test, expect } from "@playwright/test";

const PAGES = ["/tools/pdf/pdf-editor", "/tools/pdf/merge-pdf", "/tools/pdf/pdf-to-word"];
const SIZES = [[360, 740], [768, 1024], [1024, 768], [1440, 900], [1920, 1080]];

for (const url of PAGES) {
  for (const [w, h] of SIZES) {
    test(`layout ${url} at ${w}x${h}`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(url);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      const aside = page.locator(".tool-aside");
      if (w >= 1440) {
        await expect(aside).toBeVisible();
        // Main column fills the space: no big empty gutters.
        const box = await page.locator("main.tool").boundingBox();
        expect(box.width).toBeGreaterThan(w * 0.9);
        await page.mouse.wheel(0, 1200);
        await expect(page.locator("nav.tool-nav")).toBeInViewport();
        await expect(aside).toBeInViewport();
      } else {
        // Below 1440px the same quick help sits under the tool (rendered once, moved by the grid).
        const [m, a] = await Promise.all([page.locator(".tool-main").boundingBox(), aside.boundingBox()]);
        expect(a.y).toBeGreaterThanOrEqual(m.y + m.height - 1);
      }
      if (w >= 900) {
        const nav = await page.locator("nav.tool-nav").evaluate((n) => ({ oy: getComputedStyle(n).overflowY, pos: getComputedStyle(n).position }));
        expect(nav.pos).toBe("sticky");
        expect(nav.oy).toBe("auto");
      }
      await page.screenshot({ path: `test-output/layout/${url.split("/").pop()}-${w}.png` });
    });
  }
}

test("PDF editor right panel shows the video tutorial and hides the text link", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto("/tools/pdf/pdf-editor");
  const video = page.locator(".tool-aside .ta-video");
  await expect(video).toBeVisible();
  await expect(page.locator(".tut-link")).toBeHidden();
  await expect(video.locator("iframe")).toHaveCount(0); // nothing loads from YouTube until play
  await video.locator("[data-play]").click();
  await expect(video.locator("iframe")).toHaveAttribute("src", /youtube-nocookie\.com\/embed\//);
});

test("text tutorial link stays below 1440px", async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.goto("/tools/pdf/pdf-editor");
  await expect(page.locator(".tut-link")).toBeVisible();
});

for (const w of [900, 1000, 1100, 1250, 1440, 1600]) {
  test(`tool list items fit inside the left panel at ${w}px`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto("/tools/pdf/pdf-to-html");
    const over = await page.locator("nav.tool-nav").evaluate((n) => n.scrollWidth - n.clientWidth);
    expect(over).toBe(0);
  });
}

test("editor layers list truncates long text with an ellipsis", async ({ page }) => {
  const { fixture, upload } = await import("./helpers.js");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/tools/pdf/pdf-editor");
  await upload(page, fixture("table-footer.pdf"));
  await page.getByRole("tab", { name: /Layers/ }).click();
  const list = page.locator(".pe-layers ul");
  await expect(list.locator("li .pick").first()).toBeVisible();
  const r = await list.evaluate((ul) => ({
    over: ul.scrollWidth - ul.clientWidth,
    spans: [...ul.querySelectorAll(".pick span")].map((s) => ({ cut: s.scrollWidth > s.clientWidth, ov: getComputedStyle(s).textOverflow, right: s.getBoundingClientRect().right })),
    edge: ul.getBoundingClientRect().right,
  }));
  expect(r.over).toBeLessThanOrEqual(0);
  for (const s of r.spans) { expect(s.right).toBeLessThanOrEqual(r.edge + 0.5); expect(s.ov).toBe("ellipsis"); }
});

test("editor icon rail shows the tool name on hover", async ({ page }) => {
  const { fixture, upload } = await import("./helpers.js");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/tools/pdf/pdf-editor");
  await upload(page, fixture("one-page.pdf"));
  const link = page.locator('nav.tool-nav a[href="/tools/pdf/merge-pdf"]');
  await expect(link.locator(".tn-name")).toBeHidden();
  await link.hover();
  const tip = page.locator(".tn-tip");
  await expect(tip).toBeVisible();
  await expect(tip).toHaveText("Merge PDF");
  const [l, t] = await Promise.all([link.boundingBox(), tip.boundingBox()]);
  expect(t.x).toBeGreaterThan(l.x + l.width); // sits to the right of the rail, not clipped
  expect(t.width).toBeLessThan(200); // a small label, not a full-width bar
  expect(t.height).toBeLessThan(40);
  // Same colours as the editor's own tooltips (.ui-tip uses --solid / --on-solid).
  const c = await tip.evaluate((el) => {
    const probe = document.createElement("span");
    probe.style.cssText = "background: var(--solid); color: var(--on-solid)";
    document.body.append(probe);
    const want = getComputedStyle(probe), got = getComputedStyle(el);
    const r = { bg: [got.backgroundColor, want.backgroundColor], fg: [got.color, want.color] };
    probe.remove();
    return r;
  });
  expect(c.bg[0]).toBe(c.bg[1]);
  expect(c.fg[0]).toBe(c.fg[1]);
  await page.mouse.move(700, 500);
  await expect(tip).toBeHidden();
});

test("no tooltip when names are already visible", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/tools/pdf/merge-pdf");
  await page.locator('nav.tool-nav a[href="/tools/pdf/split-pdf"]').hover();
  await expect(page.locator(".tn-tip")).toBeHidden();
});

// Each piece of content has one visible home: no section shown twice on the same screen.
for (const w of [1280, 1600]) {
  for (const slug of ["protect-pdf", "merge-pdf", "pdf-editor"]) {
    test(`no repeated sections on ${slug} at ${w}px`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: 900 });
      await page.goto(`/tools/pdf/${slug}`);
      const seen = await page.evaluate(() => {
        const vis = (el) => !!el.offsetParent || getComputedStyle(el).position === "fixed";
        const steps = [...document.querySelectorAll(".ta-steps, .howto")].filter(vis).length;
        const related = [...document.querySelectorAll(".ta-rel, .tool-about .related")].filter(vis).length;
        const faqQs = [...document.querySelectorAll(".tool-about dt, .tool-aside summary")].filter(vis).map((e) => e.textContent.trim());
        const feats = [...document.querySelectorAll(".ta-feat li, .tool-about .feat li")].filter(vis).map((e) => e.textContent.trim());
        return { steps, related, faqQs, feats };
      });
      expect(seen.steps).toBe(1);
      expect(seen.related).toBeLessThanOrEqual(1);
      expect(new Set(seen.faqQs).size).toBe(seen.faqQs.length);
      expect(new Set(seen.feats).size).toBe(seen.feats.length);
      // The privacy promise lives in the "Stays on your device" badge, not repeated as a feature bullet.
      for (const f of seen.feats) expect(f).not.toMatch(/never leaves? your device|nothing is uploaded/i);
      // Only one privacy question in the FAQ.
      expect(seen.faqQs.filter((q) => /uploaded|sent anywhere/i.test(q)).length).toBeLessThanOrEqual(1);
    });
  }
}
