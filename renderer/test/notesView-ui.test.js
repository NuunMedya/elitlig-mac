// @vitest-environment jsdom
// Not Defteri kabuğu (masaüstü): geç gelen yanıt, bağlantı adları, satır tazeleme, başlık koruması.
import { createElement } from "react";
import { act } from "react-dom/test-utils";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const net = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn(), request: vi.fn() }));
const res = vi.hoisted(() => ({ reload: null }));
vi.mock("../src/api", async () => {
  const { useCallback, useEffect, useState } = await import("react");
  return {
    ...net, tempId: () => "tmp_1", useCommand: () => {}, onSyncDone: () => () => {}, useDebounced: (v) => v, refreshAll: () => {}, markPrintHandled: () => {},
    useResource: (path, query) => {
      const [state, setState] = useState({ data: null });
      const reload = useCallback(async () => { const r = await net.get(path, query); if (r?.ok) setState({ data: r.data }); return r; }, [path]); // eslint-disable-line
      const setData = useCallback((fn) => setState((s) => ({ data: typeof fn === "function" ? fn(s.data) : fn })), []);
      useEffect(() => { reload(); }, [reload]);
      if (path === "/api/tools/notes") res.reload = reload;
      return { ...state, loading: false, error: null, reload, setData };
    },
  };
});
import NotesView from "../src/views/notes/NotesView";
import { ConfirmProvider, ToastProvider } from "../src/components/ui";

const at = new Date().toISOString();
const note = (id, extra) => ({ id, kind: "text", title: `Not ${id}`, body: "", tags: [], checklist: [], pinned: false, archived: false, notebook_id: null, parent_id: null, version: 1, access: "owner", updatedAt: at, createdAt: at, ...extra });
let list; let single; let el; let root;
const wait = (ms) => act(async () => { await new Promise((r) => { setTimeout(r, ms); }); });
const type = (field, value) => act(async () => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value").set.call(field, value); field.dispatchEvent(new Event("input", { bubbles: true })); });
const click = (node) => act(async () => { node.click(); });
const byLabel = (label) => document.querySelector(`[aria-label="${label}"]`);
const draw = async (arg) => { await act(async () => root.render(createElement(ToastProvider, null, createElement(ConfirmProvider, null, createElement(NotesView, { arg, argSeq: 1, go: vi.fn() }))))); await wait(30); };

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  localStorage.clear();
  localStorage.setItem("elitlig:notes-surface", JSON.stringify("text"));
  localStorage.setItem("notes:surface", JSON.stringify("text"));
  window.elitlig = { platform: "linux", onCommand: () => () => {}, sync: { onDone: () => () => {} } };
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  list = [note(1, { title: "Saha", body: "ilk" }), note(2, { title: "Liste", body: "Bkz. [[Saha]]" }), note(30, { title: "Sponsorlar", page_type: "database" })];
  single = {};
  net.get.mockImplementation(async (path) => {
    if (path === "/api/tools/notes") return { ok: true, data: { items: list, notebooks: [], trash_count: 0 } };
    if (/\/page$/.test(path)) return { ok: true, data: { id: 1, access: "owner", can_add_child: true, path: [], children: [], backlinks: [], row: null, comment_count: 0 } };
    if (/\/database$/.test(path)) return { ok: true, data: { id: 30, access: "owner", rev: 1, properties: [], views: [{ id: "t", name: "Tablo", type: "table" }], rows: [{ id: 31, database_id: 30, title: "Atlas", props: {}, version: 1, sort_order: 0, createdAt: at, updatedAt: at }], refs: { teams: {}, people: {} }, limit: 2000 } };
    if (single[path]) return { ok: true, data: { item: single[path]() } };
    return { ok: true, data: { items: [] } };
  });
  net.post.mockResolvedValue({ ok: true, data: { items: [] } });
  net.patch.mockImplementation(async (path, values) => ({ ok: true, data: { item: { ...list.find((n) => path.endsWith(`/${n.id}`)), ...values, version: 2 } } }));
  el = document.body.appendChild(document.createElement("div"));
  root = createRoot(el);
});
afterEach(async () => { await act(async () => root.unmount()); el.remove(); });

it("ad değişince bağlantılar ilk adla bir kez sunucuda güncellenir; eski liste yeni adı geri almaz", async () => {
  net.post.mockImplementation(async (path) => (/relink$/.test(path) ? { ok: true, data: { items: [note(2, { title: "Liste", body: "Bkz. [[Stadyum]]", version: 2 })] } } : { ok: true, data: { items: [] } }));
  await draw(1);
  const title = el.querySelector(".nt-editor__title");
  title.focus();
  await type(title, "Stad");
  await wait(2300);
  expect(net.post.mock.calls.filter(([p]) => /relink$/.test(p))).toHaveLength(0);
  await type(title, "Stadyum");
  await act(async () => title.blur());
  await wait(3000);
  expect(net.post.mock.calls.filter(([p]) => /relink$/.test(p))).toEqual([["/api/tools/notes/1/relink", { from: "Saha" }]]);
  expect(net.patch.mock.calls.every(([p]) => p.endsWith("/1"))).toBe(true);
  await act(async () => { await res.reload(); }); // sunucu henüz eski listeyi verdi
  await wait(20);
  expect(el.querySelector(".nt-editor__title").value).toBe("Stadyum");
}, 15000);

it("veri tabanı: başlık kaydedilemezse metin kalır; satır her açılışta tazelenir", async () => {
  let version = 1;
  single["/api/tools/notes/31"] = () => note(31, { title: "Atlas", body: `metin ${version}`, version, parent_id: 30, database_id: 30 });
  await draw(30);
  const title = el.querySelector(".np-title");
  net.patch.mockResolvedValueOnce({ ok: false, error: { status: 500, message: "bağlantı yok" } });
  await type(title, "Sponsorlar 2027 ");
  await wait(1000);
  expect(title.value).toBe("Sponsorlar 2027 ");
  net.patch.mockClear();
  await act(async () => { window.dispatchEvent(new Event("online")); });
  expect(net.patch).toHaveBeenCalledWith("/api/tools/notes/30", { title: "Sponsorlar 2027" });
  await wait(20);
  expect(title.value).toBe("Sponsorlar 2027 ");
  const open = async () => { await click(byLabel("Atlas sayfasını aç")); await wait(60); return document.querySelector(".nt-peek, [role=dialog]").innerHTML; };
  expect(await open()).toContain("metin 1");
  await act(async () => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); });
  version = 2;
  expect(await open()).toContain("metin 2");
}, 15000);
