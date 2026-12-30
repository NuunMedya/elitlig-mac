// @vitest-environment jsdom
// Kişiler listesi: son görüşme notu tıklamadan görünür; satır açılınca bütün
// görüşmeler okunur ve satırdan yeni kayıt eklenir; arama notlarda da yapılır.
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vitest";

vi.mock("../src/api", () => ({ get: vi.fn(async () => ({ ok: true, data: {} })), post: vi.fn(), del: vi.fn(), patch: vi.fn(), put: vi.fn(), request: vi.fn(), useResource: () => ({ data: null, reload: () => {} }), useCommand: () => {}, onSynced: () => () => {} }));
const { default: Leads } = await import("../src/views/projects/Leads");
const { ConfirmProvider, ToastProvider } = await import("../src/components/ui");
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

test("notlar listede görünür, satırdan kayıt eklenir", async () => {
  const logActivity = vi.fn(async () => ({ item: {}, lead: null }));
  const lead = (id, name) => ({ id, name, kind: "customer", stage: "new", phone: "05332223317", contact_count: 1, tags: "" });
  const ctx = {
    project: { id: 1, name: "Kupa", owner_id: 7, owner_name: "Civan" }, me: 7, canEdit: true, isOwner: true, members: [], people: { 7: { id: 7, name: "Civan" } },
    settings: { lead_stages: [{ key: "new", label: "Yeni", color: "#123456" }], outcomes: [{ key: "ok", label: "Ulaşıldı" }], lead_sources: [], supplier_stages: [], supplier_outcomes: [], supplier_categories: [] },
    meta: { activity_types: [{ key: "call", label: "Telefon araması" }, { key: "note", label: "Not" }] }, steps: [], questions: [], portfolio: [], phases: [],
    stats: { leads: { total: 2, open: 2, due: 0, won_value: 0, won: 0, pipeline_value: 0, lost: 0, by_stage: {} }, suppliers: {}, steps: {} },
    leads: [lead(1, "Gökhan Kurt"), lead(2, "Hülya Doğan")],
    activities: [
      { id: 10, lead_id: 1, type: "call", note: "Fiyat listesi istedi", occurred_at: "2026-12-29T10:00:00Z", created_by: 7 },
      { id: 11, lead_id: 1, type: "note", note: "Okulda tanıştık", occurred_at: "2026-12-20T10:00:00Z", created_by: 7 },
      { id: 12, lead_id: 2, type: "call", note: "Otobüs sordu", occurred_at: "2026-12-28T10:00:00Z", created_by: 7 },
    ],
    actions: { logActivity }, openLead: () => {}, setTab: () => {},
  };
  const el = document.body.appendChild(document.createElement("div"));
  const h = React.createElement;
  await act(async () => { createRoot(el).render(h(ToastProvider, null, h(ConfirmProvider, null, h(Leads, { ctx })))); });
  const notes = () => [...el.querySelectorAll(".pw-note")].map((x) => x.textContent);
  expect(notes()).toHaveLength(2);
  expect(notes()[0]).toContain("Fiyat listesi istedi");
  const type = async (input, value) => act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value").set.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => { el.querySelector(".pw-toggle").click(); });
  expect(el.querySelector(".pw-threadrow").textContent).toContain("Okulda tanıştık");
  await type(el.querySelector(".pw-log textarea"), "Yarın arayacağım");
  await act(async () => { el.querySelector(".pw-log button[type=submit]").click(); });
  expect(logActivity.mock.calls[0][0]).toMatchObject({ lead_id: 1, type: "call", note: "Yarın arayacağım" });
  await type(el.querySelector("#lead-search"), "OTOBÜS");
  expect(el.querySelectorAll(".pw-row")).toHaveLength(1);
  expect(notes().join()).toContain("Otobüs sordu");
});
