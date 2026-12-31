// @vitest-environment jsdom
// Not kaydı + gerçek çevrimdışı kuyruk (app/api.js): bağlantı kopar, uygulama kapanıp açılır, iki pencere yazar.
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { createRequire } from "node:module";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { forgetSessions, readDrafts, settleQueued, useNoteSave } from "../src/views/notes/blocks/useNoteSave";
import { setNoteUser } from "../src/lib/noteUser";

const { createApi } = createRequire(import.meta.url)("../../app/api.js");
const N = { id: 5, kind: "text", title: "T", body: "ilk", version: 1, checklist: [], tags: [] };
const wait = (ms) => act(async () => { await new Promise((r) => { setTimeout(r, ms); }); });
let net; let open;

/** Bir uygulama penceresi: kendi createApi'si, aynı ya da ayrı veri klasörü. */
const app = (dir) => {
  const api = createApi({ origin: "https://api.test", dataDir: dir, userAgent: "x", onUnauthorized() {}, sessionStore: { load: () => ({ token: "T" }) }, fetchImpl: async (_u, init) => {
    if (net.down) throw new TypeError("net");
    const b = JSON.parse(init.body);
    if (b.base_version != null && b.base_version !== net.item.version) return { ok: false, status: 409, text: async () => JSON.stringify({ message: "çakışma", details: [net.item] }) };
    const { base_version: _b, ...values } = b;
    net.item = { ...net.item, ...values, version: net.item.version + 1 };
    return { ok: true, status: 200, text: async () => JSON.stringify({ item: net.item }) };
  } });
  api.events.on("synced", (r) => act(() => settleQueued(r)));
  return api;
};
const mount = (api, note = N) => {
  const out = {};
  const root = createRoot(document.createElement("div"));
  const send = async (changes, { version, force, id, draft }) => {
    const r = await api.request({ method: "PATCH", path: `/api/tools/notes/${id}`, body: force ? changes : { ...changes, base_version: version }, draft });
    return r.ok ? { ok: true, item: r.data?.item, queued: r.queued } : { ok: false, conflict: r.error?.status === 409, theirs: r.error?.details?.[0] || null, message: r.error?.message };
  };
  const Host = () => { out.h = useNoteSave({ note, send, createCopy: async () => ({ ok: true, item: {} }) }); return null; };
  act(() => root.render(React.createElement(Host)));
  out.close = () => { act(() => root.unmount()); open = open.filter((x) => x !== out); };
  open.push(out);
  return out;
};

beforeEach(() => { globalThis.IS_REACT_ACT_ENVIRONMENT = true; localStorage.clear(); forgetSessions(); net = { down: false, item: { ...N } }; open = []; });
afterEach(() => { [...open].forEach((o) => o.close()); forgetSessions(); });

it("çevrimdışı art arda yazılanların tamamı eşitlenir; taslak o zamana dek durur", async () => {
  const api = app(mkdtempSync(join(tmpdir(), "not-")));
  net.down = true;
  const e = mount(api);
  for (const body of ["a", "a b", "a b c"]) { act(() => e.h.change({ body })); await wait(850); }
  expect(e.h.state).toBe("queued");
  expect(api.pending()).toBe(1);
  expect(readDrafts(5)[0].changes.body).toBe("a b c");
  net.down = false;
  await act(async () => { await api.flush(); });
  expect(net.item.body).toBe("a b c");
  expect(e.h.state).toBe("saved");
  expect(readDrafts(5)).toEqual([]);
  act(() => e.h.change({ body: "a b c d" }));
  await wait(900);
  expect(net.item).toMatchObject({ body: "a b c d", version: 3 });
});

it("uygulama kapanıp açılınca çevrimdışı yazı durur, yazmaya devam edilince çakışma çıkmaz", async () => {
  const dir = mkdtempSync(join(tmpdir(), "not-"));
  net.down = true;
  const a = mount(app(dir));
  act(() => a.h.change({ body: "önce" }));
  await wait(850);
  a.close();
  forgetSessions();
  const api = app(dir);
  const b = mount(api);
  expect(b.h.draft.body).toBe("önce");
  act(() => b.h.change({ body: "önce ve sonra" }));
  await wait(900);
  expect(api.pending()).toBe(1);
  net.down = false;
  await act(async () => { await api.flush(); });
  expect(net.item.body).toBe("önce ve sonra");
  expect(b.h.state).toBe("saved");
});

it("çevrimdışıyken başka cihaz yazdıysa çakışma düzenleyiciye döner, iki metin de durur", async () => {
  const api = app(mkdtempSync(join(tmpdir(), "not-")));
  net.down = true;
  const e = mount(api);
  act(() => e.h.change({ body: "benim" }));
  await wait(850);
  net.item = { ...net.item, body: "telefondan", version: 2 };
  net.down = false;
  await act(async () => { await api.flush(); });
  expect(e.h.state).toBe("conflict");
  expect(e.h.theirs.body).toBe("telefondan");
  expect(e.h.draft.body).toBe("benim");
  expect(readDrafts(5)[0].changes.body).toBe("benim");
  expect(net.item.body).toBe("telefondan");
});

it("çıkıştan sonra giren başka hesap adına kayıt gitmez; yazı ilk hesaba geri gelir", async () => {
  setNoteUser(1);
  const api = app(mkdtempSync(join(tmpdir(), "not-")));
  net.down = true;
  const a = mount(api);
  act(() => a.h.change({ body: "A'nın yazısı" }));
  await wait(850);
  setNoteUser(null);
  api.clearOutbox();
  a.close();
  net.down = false;
  setNoteUser(2);
  act(() => settleQueued({ notes: [], ids: {}, pending: 0 }));
  const b = mount(api);
  await wait(900);
  expect(net.item.body).toBe("ilk");
  expect(b.h.draft.body).toBe("ilk");
  b.close();
  setNoteUser(1);
  const c = mount(api);
  expect(c.h.draft.body).toBe("A'nın yazısı");
  await wait(900);
  expect(net.item.body).toBe("A'nın yazısı");
  c.close();
  setNoteUser(null);
});

it("not düzenleyicisinin kayıt satırı (draft) ana sürece ulaşır", async () => {
  const { patch } = await import("../src/api");
  const seen = [];
  window.elitlig = { request: (o) => { seen.push(o); return Promise.resolve({ ok: true }); } };
  await patch("/api/tools/notes/5", { body: "a" }, { draft: { key: "k" } });
  await patch("/api/todos/1", { done: true });
  expect(seen).toEqual([{ method: "PATCH", path: "/api/tools/notes/5", body: { body: "a" }, draft: { key: "k" } }, { method: "PATCH", path: "/api/todos/1", body: { done: true } }]);
  delete window.elitlig;
});
