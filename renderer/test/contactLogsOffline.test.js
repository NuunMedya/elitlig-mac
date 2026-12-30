// @vitest-environment jsdom
import { createElement } from "react";
import { act } from "react-dom/test-utils";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

const post = vi.hoisted(() => vi.fn(async () => ({ ok: true, queued: true, offline: true, data: null })));
let n = 0;
vi.mock("../src/api", () => ({ post, get: vi.fn(async () => ({ ok: true, data: { items: [] } })), patch: vi.fn(), del: vi.fn(), onSyncDone: () => () => {}, tempId: () => { n += 1; return `tmp_${n}`; } }));
vi.mock("../src/components/ui", () => ({ Icon: () => null, MenuButton: () => null, Spinner: () => null, useConfirm: () => vi.fn(), useResult: () => (r) => r.ok }));
vi.mock("../src/views/notes/extras", () => ({ TimeMenu: () => null }));
import ContactLogs from "../src/views/contacts/ContactLogs";

it("çevrimdışı: kartı olmayan üyeye eklenen görüşme, açılan kartın geçici kimliğiyle kuyruğa girer; ikinci not yeni kart açmaz", async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const el = document.body.appendChild(document.createElement("div"));
  const root = createRoot(el);
  await act(async () => root.render(createElement(ContactLogs, { row: { id: 5, name: "Ali", card: null } })));
  const submit = () => act(async () => { el.querySelector("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
  await submit();
  await submit();
  const [card, first, second] = post.mock.calls;
  expect(post).toHaveBeenCalledTimes(3);
  expect(card[0]).toBe("/api/tools/contacts");
  const path = `/api/tools/contacts/${card[2].tempId}/logs`;
  expect([first[0], second[0]]).toEqual([path, path]);
  await act(async () => root.unmount());
});
