// Linemend and Picmend: a draft left at the old address moves to the brand's subdomain (src/lib/draftMove.js and draftBridge.js).
// tests/serve.mjs serves the switched-on build at site.localhost and its subdomains, which browsers treat as one site, as they
// do vshnoooooo.uk. Drafts are put in the old address's own storage by a page there, so "found" also proves that a frame on
// the subdomain sees that same storage. In WebKit it doesn't, so there the small window does the move.
import { test as base, expect } from "./fixtures.js";
import { ANALYTICS, fixture, hideDoneModal } from "./helpers.js";
import { newDoc } from "../src/lib/image/editor/doc.js";

const PORT = Number(process.env.PORT) || 4410;
const at = (brand) => `http://${brand ? `${brand}.` : ""}site.localhost:${PORT}`;
const MAIN = at(""), OFF = `http://localhost:${PORT}`;
const PDF = { app: "pdf-editor", url: `${at("linemend")}/pdf-editor`, off: `${OFF}/tools/pdf/pdf-editor`, moving: "Moving your saved PDF" };
const PHOTO = { app: "picmend-editor", url: `${at("picmend")}/image-editor`, off: `${OFF}/tools/image/image-editor`, moving: "Moving your saved photo" };

const test = base.extend({
  // Playwright's normal WebKit profile can't store photos (image-editor.spec.js:18 fails for that reason); one on disk can.
  context: async ({ context, browserName, playwright }, provide, info) => {
    if (browserName !== "webkit") return provide(context);
    const own = await playwright.webkit.launchPersistentContext(info.outputPath("profile"), { viewport: { width: 1280, height: 800 } });
    await own.route(ANALYTICS, (r) => r.abort());
    await provide(own);
    await own.close();
  },
});
// Playwright's Firefox shares storage between all sites unless told otherwise; this is what people have.
test.use({ launchOptions: async ({ browserName, launchOptions }, provide) => provide(browserName === "firefox"
  ? { ...launchOptions, firefoxUserPrefs: { "network.cookie.cookieBehavior": 5, "privacy.partition.always_partition_third_party_non_cookie_storage": true } } : launchOptions) });

test.beforeEach(async ({ page }) => { await hideDoneModal(page); });

/** Runs in the page. op: "put" (a draft made at `stamp`, with `mb` MB of PDF; `pages: false` leaves its pages out), "get", "clear", or "names" (databases there are). */
async function store({ app, op, stamp, text, mb = 0, late, photoDoc, pages = true }) {
  if (op === "names") return (await indexedDB.databases()).map((d) => d.name);
  const pdf = app === "pdf-editor", table = pdf ? "kv" : "session", key = pdf ? "persist:pdf-editor" : "last";
  const db = await new Promise((res, rej) => { const r = indexedDB.open(app, 1); r.onupgradeneeded = () => r.result.createObjectStore(table); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const tx = (mode, fn) => new Promise((res, rej) => { const t = db.transaction(table, mode), r = fn(t.objectStore(table)); t.oncomplete = () => res(r?.result); t.onabort = () => rej(t.error); });
  try {
    if (op === "clear") return await tx("readwrite", (s) => { s.delete(key); });
    if (op === "get") {
      const v = await tx("readonly", (s) => s.get(key));
      if (pdf) {
        const src = v?.draft?.doc?.srcId && await tx("readonly", (s) => s.get(`pe:src:${v.draft.doc.srcId}`));
        return v?.draft?.doc ? { stamp: v.draft.savedAt, text: v.draft.doc.pages[0]?.items[0].text, bytes: src?.length ?? 0, sum: src ? src[0] + src[src.length - 1] : 0 } : null;
      }
      return v ? { stamp: v.at, text: v.doc.name, bytes: v.blob.size, type: v.blob.type } : null;
    }
    if (pdf) {
      const bytes = new Uint8Array(mb * 1e6 + 3); bytes[0] = 7; bytes[bytes.length - 1] = 9;
      const item = { id: "t1", type: "text", x: 40, y: 40, w: 300, h: 24, size: 18, text, font: "Helvetica", color: "#000", opacity: 1, angle: 0 };
      const doc = { title: text, fileName: `${text}.pdf`, fontCss: "", srcId: `s${stamp}`, pages: pages ? [{ id: "p1", w: 600, h: 800, bg: "", thumb: "", items: [item], links: [] }] : [] };
      await tx("readwrite", (s) => { s.put(bytes, `pe:src:s${stamp}`); return s.put({ draft: { v: 1, doc, savedAt: stamp }, _persist: { version: -1, rehydrated: true } }, key); });
    } else {
      const c = document.createElement("canvas"); c.width = 300; c.height = 200; const x = c.getContext("2d"); x.fillStyle = "#20505F"; x.fillRect(0, 0, 300, 200);
      const blob = await new Promise((r) => { c.toBlob(r, "image/png"); });
      // Bytes after the end of a PNG are ignored, which makes a large photo cheaply.
      await tx("readwrite", (s) => s.put({ blob: new Blob([blob, new Uint8Array(mb * 1e6)], { type: "image/png" }), doc: photoDoc, photo: "ph|0", at: stamp }, key));
      if (late) localStorage.setItem("picmend-editor", JSON.stringify({ doc: { ...photoDoc, name: late.text }, photo: "ph|0", at: late.stamp }));
    }
  } finally { db.close(); }
}

/** A tab at one address, only for its storage. */
async function tab(context, origin) {
  const page = await context.newPage();
  await page.goto(`${origin}/about`).catch(() => {});
  return { page, run: (o) => page.evaluate(store, { ...o, photoDoc: newDoc(300, 200, o.text) }) };
}
const opened = (page, e) => expect(page.locator(e === PDF ? ".pe-page" : ".ie-canvas").first()).toBeVisible({ timeout: 25_000 });
const memory = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("draft-move") ?? "null"));
const frames = (page) => page.locator('iframe[src*="draft-bridge"]');
const lookFor = (page) => page.getByRole("button", { name: "Look for it" });
/** In the bridge, before its own code runs. */
const inBridge = (page, fn) => page.context().addInitScript(`if (location.pathname === "/draft-bridge") (${fn})();`);
const blockFrame = (page) => inBridge(page, "() => { document.hasStorageAccess = async () => false; }");
/** Press "Look for it". Returns the small window. */
const openWin = async (page) => (await Promise.all([page.context().waitForEvent("page"), lookFor(page).click()]))[0];
/** Open the editor; in WebKit, also go through the small window. */
async function visit(page, e, browserName) {
  await page.goto(e.url);
  if (browserName === "webkit") await (await openWin(page)).getByRole("button", { name: "Move it" }).click();
}

for (const e of [PDF, PHOTO]) {
  const { app } = e, name = e === PDF ? "Linemend" : "Picmend";

  test(`${name}: an old draft opens at the new address, and only then leaves the old one`, async ({ page, context, browserName }) => {
    const old = await tab(context, MAIN);
    await old.run({ app, op: "put", stamp: 1000, text: "old work", mb: 1 });
    await visit(page, e, browserName);
    await opened(page, e);
    if (e === PDF) await expect(page.locator(".pe-page").first()).toContainText("old work");
    await expect.poll(() => old.run({ app, op: "get" })).toBeNull();
    const here = await (await tab(context, new URL(e.url).origin)).run({ app, op: "get" });
    expect(here).toMatchObject({ text: "old work" });
    expect(here.bytes).toBeGreaterThan(1e6);
    if (e === PDF) expect(here).toMatchObject({ bytes: 1e6 + 3, sum: 16 });
    await expect(frames(page)).toHaveCount(0);
    expect(await memory(page)).toMatchObject({ stamp: 1000, asked: true });
    await page.reload(); // the usual restore from now on
    await opened(page, e);
    await expect(frames(page)).toHaveCount(0);
  });

  test(`${name}: no old draft: waits once, and no database made at the old address`, async ({ page, context, browserName }) => {
    await page.goto(e.url);
    if (browserName === "webkit") await expect((await openWin(page)).getByRole("status")).toHaveText(/^Nothing unfinished/);
    await expect(page.locator(".btn.pick").first()).toBeVisible();
    if (browserName === "webkit") return expect(await memory(page)).toMatchObject({ tries: 1 }); // asks again, up to three visits
    await expect.poll(() => memory(page)).toMatchObject({ asked: true });
    await expect(lookFor(page)).toHaveCount(0);
    expect(await (await tab(context, MAIN)).run({ app, op: "names" })).not.toContain(app);
    // Later visits don't wait, even for an address that never answers.
    await page.route("**/draft-bridge", () => {});
    await page.reload({ waitUntil: "commit" });
    const t = Date.now();
    await expect(page.locator(".btn.pick").first()).toBeVisible();
    expect(Date.now() - t).toBeLessThan(2500); // the wait would be 3 s
  });

  for (const first of ["a move", "nothing"]) {
    test(`${name}: work saved at the old address after ${first} is offered, and opens`, async ({ page, context, browserName }) => {
      test.skip(browserName === "webkit", "the frame can't tell there: known gap, see STATUS.md");
      const old = await tab(context, MAIN), here = await tab(context, new URL(e.url).origin);
      if (first === "a move") await old.run({ app, op: "put", stamp: 1000, text: "first part" });
      await page.goto(e.url);
      if (first === "a move") {
        await opened(page, e);
        await expect.poll(() => old.run({ app, op: "get" })).toBeNull();
        await page.goto("about:blank");
        await here.run({ app, op: "clear" }); // finished with it
      } else await expect.poll(() => memory(page)).toMatchObject({ asked: true });
      await old.run({ app, op: "put", stamp: 2000, text: "later work" });
      await page.goto(e.url);
      await expect(page.locator(".btn.pick").first()).toBeVisible();
      await expect(page.getByText("You have unfinished work at our old address.")).toBeVisible();
      expect(await here.run({ app, op: "get" })).toBeNull();
      expect(await old.run({ app, op: "get" })).toMatchObject({ stamp: 2000 });
      await page.getByRole("button", { name: "Open it" }).click();
      await opened(page, e);
      expect(await here.run({ app, op: "get" })).toMatchObject({ text: "later work" });
      await expect.poll(() => old.run({ app, op: "get" })).toBeNull();
    });
  }

  test(`${name}: work started before the old draft turns up stays, and so does the old draft`, async ({ page, context, browserName }) => {
    test.skip(browserName === "webkit", "the frame can't tell there");
    const old = await tab(context, MAIN), here = await tab(context, new URL(e.url).origin);
    await page.goto(e.url);
    await expect.poll(() => memory(page)).toMatchObject({ asked: true });
    await old.run({ app, op: "put", stamp: 2000, text: "later work" });
    let go;
    const held = new Promise((r) => { go = r; });
    await page.route("**/draft-bridge", async (r) => { await held; await r.continue(); });
    await page.goto(e.url, { waitUntil: "commit" });
    await page.locator('input[type="file"]').first().setInputFiles(fixture(e === PDF ? "one-page.pdf" : "photo-upright.jpg"));
    await opened(page, e);
    go();
    await page.waitForTimeout(2000);
    await opened(page, e);
    await expect(page.getByText("later work")).toHaveCount(0);
    expect((await here.run({ app, op: "get" }))?.text).not.toBe("later work");
    expect(await old.run({ app, op: "get" })).toMatchObject({ stamp: 2000 });
  });

  test(`${name}: a tab closed between save and open: the old copy goes once the draft opens, and doesn't come back`, async ({ page, context, browserName }) => {
    test.skip(browserName === "webkit", "the frame can't tell there");
    const old = await tab(context, MAIN), here = await tab(context, new URL(e.url).origin);
    for (const t of [old, here]) await t.run({ app, op: "put", stamp: 1000, text: "old work" });
    await here.page.evaluate(() => localStorage.setItem("draft-move", JSON.stringify({ saved: 1000 })));
    await page.goto(e.url);
    await opened(page, e);
    await expect.poll(() => old.run({ app, op: "get" })).toBeNull();
    expect(await here.run({ app, op: "get" })).toMatchObject({ text: "old work" });
    expect(await memory(page)).toMatchObject({ stamp: 1000, asked: true });
  });

  test(`${name}: a blocked small window says so`, async ({ page }) => {
    await blockFrame(page);
    await page.addInitScript(() => { window.open = () => null; });
    await page.goto(e.url);
    await lookFor(page).click();
    await expect(page.getByRole("alert")).toHaveText("Your browser blocked the small window. Allow pop-ups for this site, then press the button again.");
  });

  test(`${name}: a draft at the new address wins, even an older one`, async ({ page, context }) => {
    const old = await tab(context, MAIN), here = await tab(context, new URL(e.url).origin);
    await old.run({ app, op: "put", stamp: 2000, text: "old work" });
    await here.run({ app, op: "put", stamp: 1000, text: "new work" });
    await page.goto(e.url);
    await opened(page, e);
    await page.waitForTimeout(1500);
    expect(await here.run({ app, op: "get" })).toMatchObject({ text: "new work" });
    expect(await old.run({ app, op: "get" })).toMatchObject({ stamp: 2000, text: "old work" });
  });

  test(`${name}: work saved here while the old draft is on its way is kept, and so is the old draft`, async ({ page, context, browserName }) => {
    const old = await tab(context, MAIN), here = await tab(context, new URL(e.url).origin);
    await old.run({ app, op: "put", stamp: 2000, text: "old work" });
    // The bridge holds its answer back until the test has saved something at the new address.
    await inBridge(page, `() => {
      const post = MessagePort.prototype.postMessage;
      MessagePort.prototype.postMessage = function (m, t) { if (m.type === "draft") setTimeout(() => post.call(this, m, t), 2500); else post.call(this, m, t); };
    }`);
    await visit(page, e, browserName);
    if (browserName !== "webkit") await expect(page.getByText(e.moving)).toBeVisible();
    else await page.waitForTimeout(1000);
    await here.run({ app, op: "put", stamp: 3000, text: "new work" });
    if (browserName !== "webkit") await opened(page, e);
    await page.waitForTimeout(3000);
    expect(await here.run({ app, op: "get" })).toMatchObject({ text: "new work" });
    expect(await old.run({ app, op: "get" })).toMatchObject({ stamp: 2000 });
  });

  test(`${name}: 30 MB moves whole`, async ({ page, context, browserName }) => {
    const old = await tab(context, MAIN);
    await old.run({ app, op: "put", stamp: 1000, text: "big", mb: 30 });
    const t = Date.now();
    await visit(page, e, browserName);
    await opened(page, e);
    test.info().annotations.push({ type: "time", description: `${Date.now() - t} ms` });
    await expect.poll(() => old.run({ app, op: "get" })).toBeNull();
    const got = await (await tab(context, new URL(e.url).origin)).run({ app, op: "get" });
    expect(got.bytes).toBeGreaterThanOrEqual(30e6);
    if (e === PDF) expect(got).toMatchObject({ bytes: 30e6 + 3, sum: 16 });
  });

  test(`${name}: an old draft that changed during the move is not deleted`, async ({ page, context, browserName }) => {
    const old = await tab(context, MAIN);
    await old.run({ app, op: "put", stamp: 1000, text: "old work" });
    // Another tab at the old address saves again just before the editor asks for the old copy to go.
    await inBridge(page, `() => {
      const post = MessagePort.prototype.postMessage;
      MessagePort.prototype.postMessage = function (m, t) {
        post.call(this, m, t);
        if (m.type !== "draft") return;
        const r = indexedDB.open(${JSON.stringify(app)});
        r.onsuccess = () => {
          const s = r.result.transaction(r.result.objectStoreNames[0], "readwrite").objectStore(r.result.objectStoreNames[0]), key = ${JSON.stringify(e === PDF ? "persist:pdf-editor" : "last")};
          s.get(key).onsuccess = (x) => { const v = x.target.result; if (v.draft) v.draft.savedAt = 5000; else v.at = 5000; s.put(v, key); };
        };
      };
    }`);
    await visit(page, e, browserName);
    await opened(page, e);
    await expect.poll(() => old.run({ app, op: "get" }).then((v) => v?.stamp)).toBe(5000);
    await page.waitForTimeout(1500);
    expect(await old.run({ app, op: "get" })).toMatchObject({ stamp: 5000 });
    expect((await memory(page)).asked).toBeUndefined();
  });

  for (const [why, how] of [["says its storage is kept apart", blockFrame],
    ["doesn't load", (page) => page.route("**/draft-bridge", (r) => r.abort())]]) {
    test(`${name}: when the frame ${why}, a small window moves the draft`, async ({ page, context }) => {
      const old = await tab(context, MAIN);
      await old.run({ app, op: "put", stamp: 1000, text: "old work" });
      await how(page);
      await page.goto(e.url);
      await expect(page.getByText("Left something unfinished at our old address?")).toBeVisible({ timeout: 10_000 });
      expect(await old.run({ app, op: "get" })).toMatchObject({ stamp: 1000 });
      const win = await openWin(page);
      await expect(win.locator("h1")).toHaveText(`Move your unfinished ${e === PDF ? "PDF" : "photo"}`);
      await expect(win.locator(".js-direct")).toBeHidden();
      const closed = win.waitForEvent("close");
      await win.getByRole("button", { name: "Move it" }).click();
      await opened(page, e);
      await closed;
      expect(await old.run({ app, op: "get" })).toBeNull();
      expect(await memory(page)).toMatchObject({ stamp: 1000, asked: true });
    });
  }

  test(`${name}: the small window with nothing to move`, async ({ page }) => {
    await blockFrame(page);
    await page.goto(e.url);
    const win = await openWin(page);
    await expect(win.getByRole("status")).toHaveText("Nothing unfinished here. You can close this window.");
    await expect(win.getByRole("button")).toBeHidden();
  });

  test(`${name}: after three blocked visits it stops asking`, async ({ page, browserName }) => {
    await blockFrame(page);
    for (let i = 0; i < 3; i++) { await page.goto(e.url); await expect(lookFor(page)).toBeVisible(); }
    await page.goto(e.url);
    await expect(page.locator(".btn.pick").first()).toBeVisible();
    await expect(lookFor(page)).toHaveCount(0);
    // A day later the frame may try again, except in Safari's engine, where it can never tell.
    const seen = [];
    page.on("request", (r) => seen.push(r.url()));
    await page.evaluate(() => localStorage.setItem("draft-move", JSON.stringify({ tries: 3, triedAt: Date.now() - 90_000_000 })));
    await page.reload();
    await expect(page.locator(".btn.pick").first()).toBeVisible();
    await page.waitForTimeout(1000);
    expect(seen.some((u) => u.includes("draft-bridge"))).toBe(browserName !== "webkit");
    await expect(lookFor(page)).toHaveCount(0);
  });

  test(`${name}: switched off, nothing is looked for or shown`, async ({ page }) => {
    const seen = [];
    page.on("request", (r) => seen.push(r.url()));
    await page.goto(e.off);
    await expect(page.locator(".btn.pick").first()).toBeVisible();
    await page.waitForTimeout(500);
    expect(seen.filter((u) => u.includes("draft-bridge"))).toEqual([]);
    await expect(page.locator("iframe[src*=draft], html[data-draft-from]")).toHaveCount(0);
    await expect(lookFor(page)).toHaveCount(0);
    expect(await memory(page)).toBeNull();
  });
}

test("Linemend: a draft without pages stays where it is, and the editor opens empty", async ({ page, context, browserName }) => {
  const old = await tab(context, MAIN), here = await tab(context, at("linemend")), app = PDF.app;
  await old.run({ app, op: "put", stamp: 1000, text: "broken", pages: false });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(PDF.url);
  await expect(page.locator(".btn.pick").first()).toBeVisible();
  if (browserName === "webkit") await expect((await openWin(page)).getByRole("status")).toHaveText(/^Nothing unfinished/);
  await page.waitForTimeout(1000);
  expect(await here.run({ app, op: "get" })).toBeNull();
  expect(await old.run({ app, op: "get" })).toMatchObject({ stamp: 1000 });
  expect(errors).toEqual([]);
});

test("Picmend: edits saved as the old page closed are the ones that move", async ({ page, context, browserName }) => {
  const old = await tab(context, MAIN), app = PHOTO.app;
  await old.run({ app, op: "put", stamp: 1000, text: "first", late: { stamp: 1500, text: "last edits" } });
  await visit(page, PHOTO, browserName);
  await opened(page, PHOTO);
  await expect.poll(() => old.run({ app, op: "get" })).toBeNull();
  expect(await old.page.evaluate(() => localStorage.getItem("picmend-editor"))).toBeNull();
  expect(await (await tab(context, at("picmend"))).run({ app, op: "get" })).toMatchObject({ text: "last edits" });
});

test("opened directly, the page moves nothing", async ({ page, context }) => {
  await (await tab(context, MAIN)).run({ app: PDF.app, op: "put", stamp: 1000, text: "old work" });
  for (const u of [`${MAIN}/draft-bridge`, `${MAIN}/draft-bridge?app=pdf-editor`, `${OFF}/draft-bridge?app=pdf-editor`]) {
    await page.goto(u);
    await expect(page.getByText("Open this from")).toBeVisible();
    await expect(page.getByRole("button", { name: "Move it" })).toBeHidden();
  }
});

test.describe("who may ask", () => {
  /** Open the bridge from the current page, ask for a draft, and return every answer in 2.5 s. */
  const ask = (page, { url, app, how, times = 1 }) => page.evaluate(async ({ url, app, how, times }) => {
    const answers = [];
    let win;
    if (how === "frame") { const f = document.createElement("iframe"); f.src = url; document.body.append(f); await new Promise((r) => { f.onload = r; setTimeout(r, 3000); }); win = f.contentWindow; }
    else { win = window.open(url, "x"); await new Promise((r) => { setTimeout(r, 2000); }); }
    addEventListener("message", (e) => answers.push(["window", e.data]));
    for (let i = 0; i < times; i++) {
      const c = new MessageChannel();
      c.port1.onmessage = (e) => { answers.push(["port", e.data.type]); };
      win.postMessage({ v: 1, type: "get", app }, "*", [c.port2]);
    }
    await new Promise((r) => { setTimeout(r, 2500); });
    return answers;
  }, { url, app, how, times });

  test.beforeEach(async ({ context }) => {
    const old = await tab(context, MAIN);
    await old.run({ app: "pdf-editor", op: "put", stamp: 1000, text: "old work" });
    await old.run({ app: "picmend-editor", op: "put", stamp: 1000, text: "old work" });
  });
  const url = `${MAIN}/draft-bridge`;

  test("the right subdomain gets an answer for its own app (so the refusals below mean something)", async ({ page, browserName }) => {
    await page.goto(`${at("linemend")}/about`);
    expect(await ask(page, { url, app: "pdf-editor", how: "frame" })).toEqual([["port", browserName === "webkit" ? "blocked" : "found"]]);
    expect(await ask(page, { url: `${url}?app=pdf-editor`, app: "pdf-editor", how: "window" })).toEqual([["port", "found"]]);
  });

  for (const how of ["frame", "window"]) {
    test(`the wrong app is refused, in a ${how}`, async ({ page }) => {
      await page.goto(`${at("picmend")}/about`);
      expect(await ask(page, { url: `${url}?app=pdf-editor`, app: "pdf-editor", how })).toEqual([]);
    });
    for (const [who, origin] of [["Veilmend", at("veilmend")], ["another site", OFF], ["the main site itself", MAIN]]) {
      test(`${who} is refused, in a ${how}`, async ({ page }) => {
        await page.goto(`${origin}/about`);
        for (const app of ["pdf-editor", "picmend-editor"]) expect(await ask(page, { url: `${url}?app=${app}`, app, how }), app).toEqual([]);
      });
    }
  }

  test("only the subdomains whose tools have moved may frame it, and nobody while they are off", async ({ request }) => {
    const csp = async (host) => (await request.get(`${OFF}/draft-bridge`, { headers: { host } })).headers()["content-security-policy"];
    expect(await csp(`site.localhost:${PORT}`)).toMatch(new RegExp(`frame-ancestors ${at("linemend")} ${at("picmend")}$`));
    expect(await csp(`localhost:${PORT}`)).toMatch(/frame-ancestors 'none'$/);
  });

  test("switched off, the bridge answers no one", async ({ page }) => {
    await page.goto(`${at("linemend")}/about`);
    for (const how of ["frame", "window"]) expect(await ask(page, { url: `${OFF}/draft-bridge?app=pdf-editor`, app: "pdf-editor", how }), how).toEqual([]);
  });
});
