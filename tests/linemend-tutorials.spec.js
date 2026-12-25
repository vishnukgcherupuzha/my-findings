// Video pages for Linemend, Picmend and Veilmend: chapters render, YouTube's player loads only on click, chapters seek,
// and each video shows up only under its own product.
import { test, expect } from "./fixtures.js";
import { TUTORIALS, toSeconds, tutorialUrl, tutorialsFor } from "../src/tutorials.js";

for (const t of TUTORIALS) {
  test(`video page loads the player only after click and chapters seek: ${t.slug}`, async ({ page }) => {
    const yt = [];
    page.on("request", (r) => { if (/youtube/.test(r.url())) yt.push(r.url()); });
    await page.route(/youtube-nocookie\.com/, (r) => r.fulfill({ body: "<html></html>", contentType: "text/html" }));
    await page.goto(tutorialUrl(t));
    await expect(page).toHaveTitle(`${t.name} · ${t.brand}`);
    await expect(page.locator("h1")).toHaveText(t.title);
    await expect(page.locator(".chapters li")).toHaveCount(t.chapters.length);
    await expect(page.locator(".keys")).toHaveCount(t.shortcuts ? 1 : 0);
    await expect(page.locator(".cta")).toHaveAttribute("href", t.cta.url);
    expect(yt).toEqual([]);
    const [at, name] = t.chapters[3];
    await page.locator(".chapters button", { hasText: name }).click();
    await expect(page.locator(".player iframe")).toHaveAttribute("src", new RegExp(`youtube-nocookie\\.com/embed/${t.id}\\?.*start=${toSeconds(at)}&`));
    const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
    const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
    const video = ld.map((s) => JSON.parse(s)).flat().find((x) => x["@type"] === "VideoObject"), clips = video.hasPart;
    expect(video.contentUrl).toBeUndefined();
    expect(video.embedUrl).toContain(t.id);
    expect(clips).toHaveLength(t.chapters.length);
    for (const [i, c] of clips.entries()) {
      expect(c.endOffset, c.name).toBeGreaterThan(c.startOffset);
      if (clips[i + 1]) expect(c.endOffset, c.name).toBe(clips[i + 1].startOffset);
      expect(c.url).toBe(`${canonical}?t=${c.startOffset}`);
    }
    const [, min, sec] = /^PT(\d+)M(\d+)S$/.exec(video.duration);
    expect(clips.at(-1).endOffset).toBe(Number(min) * 60 + Number(sec));

    // A clip's link: Play starts at that time, and the canonical stays without the query.
    yt.length = 0;
    await page.goto(`${tutorialUrl(t)}?t=${clips[2].startOffset}`);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", canonical);
    expect(canonical).not.toContain("?");
    expect(yt).toEqual([]);
    await page.locator("[data-play]").click();
    await expect(page.locator(".player iframe")).toHaveAttribute("src", new RegExp(`start=${clips[2].startOffset}&`));
  });
}

test("the tutorials grid shows only Linemend videos and the PDF editor keeps its full tutorial", async ({ page }) => {
  const pdf = tutorialsFor("pdf");
  await page.goto("/tools/pdf/tutorials");
  await expect(page.locator("h1")).toHaveText("Linemend tutorials");
  await expect(page.locator(".tut-card")).toHaveCount(pdf.length);
  await page.locator(".tut-card").first().click();
  await expect(page).toHaveURL(new RegExp(`${tutorialUrl(pdf[0])}$`));
  await page.goto("/tools/pdf/pdf-editor");
  await expect(page.locator(".ta-video")).toHaveAttribute("data-video", pdf.find((v) => v.slug === "full-pdf-editor-tutorial").id);
});

for (const category of ["image", "privacy"]) {
  test(`${category} hub links to its own video`, async ({ page }) => {
    const [t] = tutorialsFor(category);
    await page.goto(`/tools/${category}`);
    await expect(page.locator(".hub-video .tut-card")).toHaveCount(tutorialsFor(category).length);
    await page.locator(".hub-video .tut-card").first().click();
    await expect(page).toHaveURL(new RegExp(`${tutorialUrl(t)}$`));
    await expect(page.locator(".back a").last()).toHaveAttribute("href", `/tools/${category}`);
  });
}

test("home page shows each video under its brand and Linemend nav has Tutorials", async ({ page }) => {
  await page.goto("/");
  const cards = page.locator("#tutorials .vcard"), shown = TUTORIALS.slice(0, 4);
  await expect(cards).toHaveCount(shown.length);
  for (const [i, t] of shown.entries()) {
    await expect(cards.nth(i)).toHaveAttribute("href", tutorialUrl(t));
    await expect(cards.nth(i).locator(".label")).toHaveText(t.brand);
  }
  await page.goto("/tools/pdf");
  await expect(page.locator('.lm-nav a.nav-link', { hasText: "Tutorials" })).toHaveAttribute("href", "/tools/pdf/tutorials");
});

test("pdf hub links to the tutorials and the editor to its full tutorial", async ({ page }) => {
  for (const [url, href] of [["/tools/pdf", "/tools/pdf/tutorials"], ["/tools/pdf/pdf-editor", "/tools/pdf/tutorials/full-pdf-editor-tutorial"]]) {
    await page.goto(url);
    await expect(page.locator(`a[href="${href}"]:visible`).first()).toBeVisible();
  }
});
