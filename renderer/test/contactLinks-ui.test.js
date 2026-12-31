// @vitest-environment jsdom
import { createElement } from "react";
import { act } from "react-dom/test-utils";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ get: vi.fn(), request: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn() }));
vi.mock("../src/api", () => ({ ...api, onSyncDone: () => () => {}, tempId: () => "tmp_1", useDebounced: (v) => v }));
vi.mock("../src/components/ui", async () => {
  const { createElement: h } = await import("react");
  return {
    Icon: () => null, Spinner: () => null, useConfirm: () => vi.fn(), useResult: () => (r) => r.ok, useToast: () => vi.fn(),
    MenuButton: ({ items, label }) => h("div", { "aria-label": label }, items.filter((i) => i && i !== "-").map((i) => h("button", { key: i.label, onClick: i.onClick }, i.label))),
    Modal: ({ title, children, footer }) => h("div", { role: "dialog", "aria-label": title }, children, footer),
  };
});
vi.mock("../src/views/notes/extras", () => ({ TimeMenu: () => null }));
vi.mock("../src/views/planning/shared", () => ({ TeamNotesPanel: () => null }));
import ContactLinks, { openRecord } from "../src/views/contacts/ContactLinks";
import ContactLogs from "../src/views/contacts/ContactLogs";
import { TeamTalks } from "../src/views/contacts/TeamDirectory";

const team = { source: "team", source_id: 7, name: "Kartal SK", source_label: "Takım yetkilisi", can_edit: true, differences: [{ field: "phone", label: "Telefon", from: "05000000001", to: "05000000002", state: "different" }] };
const staff = { ...team, source: "staff", source_id: 9, name: "Ali Hakem", can_edit: false };
let el; let root;
beforeEach(() => { globalThis.IS_REACT_ACT_ENVIRONMENT = true; vi.clearAllMocks(); el = document.body.appendChild(document.createElement("div")); root = createRoot(el); });
afterEach(async () => { await act(async () => root.unmount()); el.remove(); });
const draw = (node) => act(async () => root.render(node));
const click = (text) => act(async () => { [...el.querySelectorAll("button")].find((b) => b.textContent.startsWith(text)).click(); });

it("bağlı kayıtlar: fark uyarısı; yalnız yetkili olunan ve seçilen kayıt güncellenir", async () => {
  api.get.mockResolvedValue({ ok: true, data: { linked: [team, staff], suggestions: [] } });
  api.request.mockResolvedValue({ ok: true, data: { updated: [{}], failed: [], links: { linked: [{ ...team, differences: [] }], suggestions: [] } } });
  await draw(createElement(ContactLinks, { go: vi.fn(), row: { source: "manual", id: 1, name: "Ali", card: { id: 1, phones: [{ value: "05000000002" }] } } }));
  expect(el.textContent).toContain("2 kayıtta farklı telefon var.");
  await click("2 kayıtta");
  expect(el.querySelectorAll('input[type="checkbox"]:disabled')).toHaveLength(1);
  await click("Seçilenleri güncelle (1)");
  expect(api.request).toHaveBeenCalledWith({ method: "POST", path: "/api/tools/contacts/1/links/sync", body: { items: [{ source: "team", source_id: 7, field: "phone", from: "05000000001" }] }, queue: false });
  expect(el.querySelector('[role="dialog"]')).toBeNull();
});

it("öneri: Bu o değil karar olarak gider", async () => {
  api.get.mockResolvedValue({ ok: true, data: { linked: [], suggestions: [{ ...team, match: "phone" }] } });
  api.request.mockResolvedValue({ ok: true, data: { linked: [], suggestions: [] } });
  await draw(createElement(ContactLinks, { go: vi.fn(), row: { source: "manual", id: 1, name: "Ali", card: { id: 1 } } }));
  expect(el.textContent).toContain("Aynı telefon");
  await click("Bu o değil");
  expect(api.request.mock.calls[0][0].body).toEqual({ source: "team", source_id: 7, status: "rejected" });
});

it("görüşme çizgisi: kaynaklar karışık, süzgeçli; başka kaynağın kaydı buradan düzenlenmez", async () => {
  api.get.mockResolvedValue({ ok: true, data: { items: [
    { key: "call:k", source: "call", kind: "call", label: "Cevap yok", at: "2026-12-20T10:00:00Z", body: "Açmadı", context: "Kartal SK", reached: false },
    { key: "contact:3", source: "contact", kind: "call", label: "Telefon", at: "2026-12-10T10:00:00Z", body: "Anlaştık", log_id: 3, reached: true },
  ] } });
  await draw(createElement(ContactLogs, { row: { source: "manual", id: 1, name: "Ali", card: { id: 1 } } }));
  expect(api.get.mock.calls[0][0]).toBe("/api/tools/contacts/1/timeline");
  expect(el.textContent).toContain("Çağrı merkezi: Kartal SK");
  expect(el.querySelectorAll('[aria-label="Kayıt işlemleri"]')).toHaveLength(1);
  await click("Rehber 1");
  expect(el.querySelector("ol").textContent).not.toContain("Açmadı");
});

it("takım kartı: aynı telefonlu kişim önerilir, bağlanınca çizgi yenilenir", async () => {
  api.get.mockResolvedValueOnce({ ok: true, data: { items: [], contacts: [], suggestions: [{ contact_id: 4, name: "Ali", match: "phone" }] } }).mockResolvedValue({ ok: true, data: { items: [], contacts: [{ contact_id: 4, name: "Ali" }], suggestions: [] } });
  api.request.mockResolvedValue({ ok: true, data: {} });
  await draw(createElement(TeamTalks, { teamId: 7, go: vi.fn() }));
  await click("Bağla");
  expect(api.request.mock.calls[0][0]).toMatchObject({ path: "/api/tools/contacts/4/links", body: { source: "team", source_id: 7, status: "linked" } });
  expect(el.textContent).toContain("Rehberinizde: Ali");
});

it("kayıtlar kendi ekranında açılır", () => {
  const go = vi.fn();
  openRecord(go, { source: "lead", source_id: 3, project_id: 2 });
  openRecord(go, team);
  expect(go.mock.calls).toEqual([["projects", { id: 2, tab: "leads", lead: 3 }], ["contacts", { tab: "teams", teamId: 7 }]]);
});
