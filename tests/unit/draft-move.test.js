// Moving a draft from the old address: who may ask, and what the editor does with each answer. The real thing, with real
// storage and windows, is tests/brand-drafts.spec.js.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { appFor } from "../../src/lib/draftBridge.js";
import { draftOpened, moveDraft, moveState, takeDraft } from "../../src/lib/draftMove.js";
import { draftApps } from "../../src/brands.js";
import { draftBridgePolicy } from "../../scripts/brand-build.mjs";

const LM = "https://linemend.vshnoooooo.uk", PM = "https://picmend.vshnoooooo.uk", VM = "https://veilmend.vshnoooooo.uk";
const sw = (linemend, picmend) => ({ homes: true, tools: { linemend, picmend, veilmend: 302 } });

let kept;
beforeEach(() => {
  kept = {};
  vi.stubGlobal("localStorage", { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } });
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
const memory = () => JSON.parse(kept["draft-move"] ?? "{}");

describe("which subdomain may ask for which draft", () => {
  it("only brands whose tools have moved, and never Veilmend", () => {
    expect(draftApps(sw(0, 0))).toEqual({});
    expect(draftApps(sw(0, 302))).toEqual({ [PM]: "picmend-editor" });
    expect(draftApps(sw(301, 302))).toEqual({ [LM]: "pdf-editor", [PM]: "picmend-editor" });
  });

  it("puts the same addresses in the security policy, or nobody", () => {
    expect(draftBridgePolicy([], [])).toMatch(/frame-ancestors 'none'$/);
    expect(draftBridgePolicy(["'sha256-x'"], Object.keys(draftApps(sw(302, 302))))).toBe(`default-src 'none'; script-src 'self' 'sha256-x'; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors ${LM} ${PM}`);
  });

  const peer = {}, allow = draftApps(sw(302, 302));
  const msg = (o = {}) => ({ origin: LM, source: peer, ports: [{}], data: { v: 1, type: "get", app: "pdf-editor" }, ...o });
  it("answers the exact address, window, app and message", () => {
    expect(appFor(msg(), peer, allow)).toBe("pdf-editor");
    for (const o of [
      { origin: VM }, { origin: PM }, { origin: "https://vshnoooooo.uk" }, { origin: "http://linemend.vshnoooooo.uk" }, { origin: `${LM}.evil.com` }, { origin: "null" }, { origin: "toString" },
      { source: {} }, { source: null }, { ports: [] }, { ports: undefined }, { data: null }, { data: "get" },
      { data: { v: 2, type: "get", app: "pdf-editor" } }, { data: { v: 1, type: "send", app: "pdf-editor" } }, { data: { v: 1, type: "get", app: "picmend-editor" } }, { data: { v: 1, type: "get" } },
    ]) expect(appFor(msg(o), peer, allow), JSON.stringify(o)).toBeNull();
    expect(appFor(msg({ source: null }), null, allow)).toBeNull();
    expect(appFor(msg(), peer, {})).toBeNull();
  });
});

describe("the editor's side", () => {
  /** A bridge that gives these answers, by the type asked. */
  const bridge = (answers = {}) => {
    const { port1, port2 } = new MessageChannel(), asked = [];
    port2.onmessage = ({ data }) => { asked.push(data.type); if (answers[data.type]) port2.postMessage(answers[data.type]); };
    return { port: port1, asked, end: () => { port1.close(); port2.close(); } };
  };
  const draft = { type: "draft", stamp: 5, state: {} }, found = { type: "found", stamp: 5 };

  it("remembers that it was answered, so nobody waits twice", async () => {
    const b = bridge(), save = vi.fn();
    expect(await takeDraft(b.port, { type: "none" }, save)).toEqual({ type: "none" });
    expect(memory()).toEqual({ asked: true });
    b.end();
  });

  it("does not take blocked, or anything it doesn't know, for nothing", async () => {
    const b = bridge();
    for (const type of ["blocked", "?", undefined]) expect(await takeDraft(b.port, { type }, vi.fn())).toEqual({ type: "blocked" });
    expect(memory()).toEqual({});
    b.end();
  });

  it("saves a draft without asking for the old one to go, or counting it as moved", async () => {
    const b = bridge({ send: draft }), save = vi.fn(async () => true);
    expect(await takeDraft(b.port, found, save)).toEqual({ type: "saved", stamp: 5 });
    expect(save).toHaveBeenCalledWith(draft);
    expect(b.asked).toEqual(["send"]);
    expect(memory()).toEqual({ saved: 5 });
    b.end();
  });

  it("leaves the old draft alone when there is one here, or it can't be stored", async () => {
    const b = bridge({ send: draft });
    expect(await takeDraft(b.port, found, async () => false)).toEqual({ type: "kept" });
    await expect(takeDraft(b.port, found, async () => { throw new Error("full"); })).rejects.toThrow("full");
    expect(await takeDraft(b.port, found, vi.fn(), 4)).toEqual({ type: "kept" }); // another draft is open
    expect(b.asked).toEqual(["send", "send"]);
    expect(memory().stamp).toBeUndefined();
    b.end();
  });

  it("asks for the old draft to go once the same one is open here, or was before", async () => {
    const b = bridge({ delete: { type: "deleted" } }), save = vi.fn();
    expect(await takeDraft(b.port, found, save, 5)).toEqual({ type: "deleted" });
    expect(memory()).toEqual({ stamp: 5, saved: null, asked: true });
    kept["draft-move"] = JSON.stringify({ stamp: 5 });
    expect(await takeDraft(b.port, found, save)).toEqual({ type: "deleted" });
    expect(save).not.toHaveBeenCalled();
    b.end();
  });

  it("isn't answered when the old draft changed meanwhile", async () => {
    const b = bridge({ delete: { type: "changed" } });
    expect(await takeDraft(b.port, found, vi.fn(), 5)).toEqual({ type: "changed" });
    expect(memory()).toEqual({ stamp: 5, saved: null });
    b.end();
  });

  it("gives up after 10 s and closes the port, so a late draft can't land", async () => {
    vi.useFakeTimers();
    const port = { postMessage: vi.fn(), close: vi.fn() }, save = vi.fn();
    const p = expect(takeDraft(port, found, save)).rejects.toThrow("No answer");
    await vi.advanceTimersByTimeAsync(10_000);
    await p;
    expect(port.close).toHaveBeenCalled();
    port.onmessage({ data: draft });
    await vi.advanceTimersByTimeAsync(0);
    expect(save).not.toHaveBeenCalled();
  });
});

describe("when it asks", () => {
  const DAY = 86_400_000;
  /** The module as on a fresh visit, with a hidden frame that gives these answers ("get" is the first; none: it never loads). */
  async function visit(answers, vendor = "Google Inc.") {
    const asked = [];
    vi.resetModules();
    vi.stubGlobal("navigator", { vendor, onLine: true });
    vi.stubGlobal("location", { hostname: "linemend.vshnoooooo.uk" });
    vi.stubGlobal("addEventListener", vi.fn());
    const contentWindow = { postMessage: (m, origin, [port]) => {
      asked.push(m.type);
      port.onmessage = ({ data }) => { asked.push(data.type); if (answers[data.type]) port.postMessage(answers[data.type]); if (data.type === "delete") port.close(); };
      port.postMessage(answers.get);
    } };
    let load;
    vi.stubGlobal("document", {
      documentElement: { dataset: { draftFrom: "https://vshnoooooo.uk" } },
      createElement: () => ({ setAttribute() {}, remove() {}, contentWindow, addEventListener: (_, f) => { load = f; } }),
      body: { append: () => { asked.push("frame"); if (answers.get) queueMicrotask(load); } },
    });
    return { ...await import("../../src/lib/draftMove.js"), asked };
  }
  const remember = (v) => { kept["draft-move"] = JSON.stringify(v); };
  const settled = (f) => vi.waitFor(f, 1000);
  const blocked = { get: { type: "blocked" } }, none = { get: { type: "none" } };
  const withDraft = { get: found5(), send: { type: "draft", stamp: 5, state: {} }, delete: { type: "deleted" } };
  function found5() { return { type: "found", stamp: 5 }; }

  it("answered before: opens at once, looks again, and only offers what it finds", async () => {
    remember({ asked: true, stamp: 4 });
    const m = await visit(withDraft), save = vi.fn();
    expect(await m.moveDraft("pdf-editor", save)).toBe(false);
    await settled(() => expect(m.moveState()).toBe("found"));
    expect(save).not.toHaveBeenCalled();
    expect(m.asked).toEqual(["frame", "get"]);
  });

  it("answered before: a frame that never loads doesn't hold the editor", async () => {
    remember({ asked: true });
    const m = await visit({});
    expect(await Promise.race([m.moveDraft("pdf-editor", vi.fn()), new Promise((r) => { setTimeout(r, 200, "slow"); })])).toBe(false);
  });

  it("deletes an old copy it finds again only if that one was opened here", async () => {
    remember({ asked: true, stamp: 5 });
    let m = await visit(withDraft);
    await m.moveDraft("pdf-editor", vi.fn());
    await settled(() => expect(m.asked).toEqual(["frame", "get", "delete"]));
    remember({ saved: 5 }); // stored here once, but never opened
    m = await visit(withDraft);
    expect(await m.moveDraft("pdf-editor", async () => true)).toBe(true);
    expect(m.asked).toEqual(["frame", "get", "send"]);
  });

  it("a draft saved on an earlier visit counts as moved once it opens", async () => {
    remember({ saved: 5 });
    let m = await visit(withDraft);
    m.draftOpened("pdf-editor", 6); // another one
    expect([memory(), m.asked]).toEqual([{ saved: 5 }, []]);
    m = await visit(withDraft);
    m.draftOpened("pdf-editor", 5);
    expect(memory()).toMatchObject({ stamp: 5, saved: null });
    await settled(() => expect(m.asked).toEqual(["frame", "get", "delete"]));
  });

  it("an old draft without a time is never deleted", async () => {
    const m = await visit({ get: { type: "found" }, send: { type: "draft", state: {} } });
    expect(await m.moveDraft("pdf-editor", async () => true)).toBe(true);
    m.draftOpened("pdf-editor");
    await new Promise((r) => { setTimeout(r, 50); });
    expect(m.asked).toEqual(["frame", "get", "send"]);
  });

  it("after three failures it asks once a day, without holding the editor", async () => {
    for (let i = 1; i <= 3; i++) {
      const m = await visit(blocked);
      expect(await m.moveDraft("pdf-editor", vi.fn())).toBe(true);
      expect([m.moveState(), memory().tries]).toEqual(["blocked", i]);
    }
    let m = await visit(blocked);
    expect(await m.moveDraft("pdf-editor", vi.fn())).toBe(false);
    expect(m.asked).toEqual([]);
    remember({ tries: 3, triedAt: Date.now() - DAY - 1 });
    m = await visit(blocked);
    expect(await m.moveDraft("pdf-editor", vi.fn())).toBe(false);
    await settled(() => expect(memory().tries).toBe(4));
    expect(m.moveState()).toBe("");
    m = await visit(withDraft); // the same day
    await m.moveDraft("pdf-editor", vi.fn());
    expect(m.asked).toEqual([]);
    remember({ tries: 4, triedAt: Date.now() - DAY - 1 });
    m = await visit(withDraft);
    await m.moveDraft("pdf-editor", vi.fn());
    await settled(() => expect(m.moveState()).toBe("found"));
    expect(memory()).toMatchObject({ tries: 0, asked: true });
  });

  it("Safari: three visits in all, whatever the answers, and none later", async () => {
    for (let i = 1; i <= 3; i++) {
      remember({ ...memory(), asked: true });
      const m = await visit(blocked, "Apple Computer, Inc.");
      await m.moveDraft("pdf-editor", vi.fn());
      expect(m.moveState()).toBe("blocked");
    }
    remember({ ...memory(), triedAt: 1 });
    const m = await visit(none, "Apple Computer, Inc.");
    expect(await m.moveDraft("pdf-editor", vi.fn())).toBe(false);
    expect([m.asked, m.moveState()]).toEqual([[], ""]);
  });
});

it("does nothing at all on a page without the switch, or away from the brand's own address", async () => {
  const createElement = vi.fn(), save = vi.fn(), listen = vi.fn();
  vi.stubGlobal("addEventListener", listen);
  for (const [draftFrom, hostname] of [[undefined, "linemend.vshnoooooo.uk"], [undefined, "vshnoooooo.uk"], ["https://vshnoooooo.uk", "vshnoooooo.uk"], ["https://vshnoooooo.uk", "localhost"], ["https://vshnoooooo.uk", "evilvshnoooooo.uk"]]) {
    vi.stubGlobal("document", { documentElement: { dataset: { draftFrom } }, createElement });
    vi.stubGlobal("location", { hostname });
    expect(await moveDraft("pdf-editor", save)).toBe(false);
    draftOpened("pdf-editor", 5);
  }
  expect([createElement, save, listen].map((f) => f.mock.calls.length)).toEqual([0, 0, 0]);
  expect([moveState(), kept]).toEqual(["", {}]);
});
