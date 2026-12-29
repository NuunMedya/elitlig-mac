"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createApi } = require("../api");

const setup = (handler) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "elitlig-api-"));
  const calls = [];
  const state = { down: false };
  const fetchImpl = async (url, init) => {
    calls.push({ url, ...init, body: init.body ? JSON.parse(init.body) : undefined });
    if (state.down) throw new TypeError("fetch failed");
    const { status = 200, body = {} } = handler(url, init) || {};
    return { ok: status < 400, status, text: async () => JSON.stringify(body) };
  };
  const unauthorized = [];
  const api = createApi({ origin: "https://api.test", dataDir: dir, fetchImpl, sessionStore: { load: () => ({ token: "T" }) }, userAgent: "UA ElitligDesktop/2", onUnauthorized: (d) => unauthorized.push(d) });
  return { api, calls, state, unauthorized };
};

test("istekler masaüstü başlıkları ve jetonla gider", async () => {
  const { api, calls } = setup(() => ({ body: { items: [1] } }));
  const res = await api.request({ path: "/api/tools/notes", query: { archived: 0, empty: "" } });
  assert.deepEqual(res, { ok: true, data: { items: [1] } });
  assert.equal(calls[0].url, "https://api.test/api/tools/notes?archived=0");
  assert.equal(calls[0].headers.Authorization, "Bearer T");
  assert.equal(calls[0].headers["X-Client-Platform"], "desktop");
});

test("bağlantı yokken son veri önbellekten gelir", async () => {
  const { api, state } = setup(() => ({ body: { items: ["eski"] } }));
  await api.request({ path: "/api/tools/contacts" });
  state.down = true;
  const res = await api.request({ path: "/api/tools/contacts" });
  assert.equal(res.ok, true);
  assert.equal(res.offline, true);
  assert.deepEqual(res.data, { items: ["eski"] });
  assert.equal(api.isOnline(), false);
  const miss = await api.request({ path: "/api/tools/ledger" });
  assert.equal(miss.ok, false);
  assert.equal(miss.offline, true);
});

test("çevrimdışı yazmalar kuyruğa girer; geçici kimlik gerçek kimlikle değiştirilerek gönderilir", async () => {
  let nextId = 41;
  const { api, state, calls } = setup((url, init) => (init.method === "POST" ? { status: 201, body: { item: { id: (nextId += 1) } } } : { body: { item: {} } }));
  state.down = true;
  assert.equal((await api.request({ method: "POST", path: "/api/tools/notes", body: { title: "a" }, tempId: "tmp_1" })).queued, true);
  assert.equal((await api.request({ method: "PATCH", path: "/api/tools/notes/tmp_1", body: { pinned: true } })).queued, true);
  assert.equal((await api.request({ method: "DELETE", path: "/api/tools/notes/7" })).queued, true);
  // Kuyruğa alınmayan uç (tablolar) hata döner.
  assert.equal((await api.request({ method: "PATCH", path: "/api/tools/sheets/3", body: {} })).ok, false);
  assert.equal(api.pending(), 3);
  state.down = false;
  calls.length = 0;
  const result = await api.flush();
  assert.equal(result.sent, 3);
  assert.equal(api.pending(), 0);
  assert.deepEqual(calls.map((c) => `${c.method} ${new URL(c.url).pathname}`), ["POST /api/tools/notes", "PATCH /api/tools/notes/42", "DELETE /api/tools/notes/7"]);
});

test("401 oturumu kapatır, hata mesajı arayüze iletilir", async () => {
  const { api, unauthorized } = setup(() => ({ status: 401, body: { message: "Oturum sona erdi", code: "TOKEN_STALE" } }));
  const res = await api.request({ path: "/api/todos" });
  assert.equal(res.ok, false);
  assert.equal(res.error.status, 401);
  assert.equal(res.error.message, "Oturum sona erdi");
  assert.equal(unauthorized.length, 1);
});

test("projeler: iletişim kaydı, soru ve adım/kişi güncellemesi kuyruğa girer; oluşturma ve silme bağlantı ister", async () => {
  const { isQueueable } = require("../api");
  assert.equal(isQueueable("POST", "/api/tools/projects/12/activities"), true);
  assert.equal(isQueueable("POST", "/api/tools/projects/12/questions"), true);
  assert.equal(isQueueable("PATCH", "/api/tools/projects/12/questions/tmp_ab1"), true);
  assert.equal(isQueueable("PATCH", "/api/tools/projects/12/steps/5"), true);
  assert.equal(isQueueable("PATCH", "/api/tools/projects/12/leads/9"), true);
  // Çağrı merkezi yazmaları (görüşme kaydı / düzenlemesi dahil) bağlantı ister.
  assert.equal(isQueueable("PATCH", "/api/tools/projects/12/matches/701"), false);
  assert.equal(isQueueable("PATCH", "/api/match-requests/admin/calls/abc"), false);
  assert.equal(isQueueable("POST", "/api/match-requests/admin/venues/abc/slots/pair"), false);
  assert.equal(isQueueable("PATCH", "/api/match-requests/admin/tasks/abc"), false);
  assert.equal(isQueueable("POST", "/api/match-requests/admin/calls"), false);
  assert.equal(isQueueable("DELETE", "/api/tools/projects/12/leads/9"), false);
  assert.equal(isQueueable("POST", "/api/tools/projects/12/leads"), false);
  assert.equal(isQueueable("POST", "/api/tools/projects"), false);
  assert.equal(isQueueable("PATCH", "/api/tools/projects/12"), false);
  assert.equal(isQueueable("POST", "/api/tools/projects/12/leads/9/portfolio"), false);
  const { api, state } = setup(() => ({ status: 201, body: { item: { id: 3 }, lead: null } }));
  state.down = true;
  assert.equal((await api.request({ method: "POST", path: "/api/tools/projects/12/activities", body: { lead_id: 9, type: "call", outcome: "ulasilamadi" } })).queued, true);
  const refused = await api.request({ method: "POST", path: "/api/tools/projects/12/leads", body: { name: "X" } });
  assert.equal(refused.ok, false);
  assert.equal(refused.offline, true);
  state.down = false;
  assert.equal((await api.flush()).sent, 1);
});

test("muhasebe: gelir / gider ekleme ve ödendi yapma kuyruğa girer; silme, yetki ve kapanış bağlantı ister", async () => {
  const { isQueueable } = require("../api");
  assert.equal(isQueueable("POST", "/api/finance/entries"), true);
  assert.equal(isQueueable("PATCH", "/api/finance/entries/14"), true);
  assert.equal(isQueueable("PATCH", "/api/finance/entries/tmp_x1"), true);
  assert.equal(isQueueable("POST", "/api/tools/projects/12/finance"), true);
  assert.equal(isQueueable("PATCH", "/api/tools/projects/12/finance/7"), true);
  assert.equal(isQueueable("DELETE", "/api/finance/entries/14"), false);
  assert.equal(isQueueable("DELETE", "/api/tools/projects/12/finance/7"), false);
  assert.equal(isQueueable("PUT", "/api/finance/accounts/3/access"), false);
  assert.equal(isQueueable("POST", "/api/finance/accounts"), false);
  assert.equal(isQueueable("POST", "/api/finance/transfers"), false);
  assert.equal(isQueueable("POST", "/api/tools/projects/12/leads/9/close"), false);
  assert.equal(isQueueable("POST", "/api/tools/projects/12/directory/import"), false);
  let next = 40;
  const { api, state, calls } = setup((url, init) => (init.method === "POST" ? { status: 201, body: { item: { id: ++next } } } : { body: { item: { id: 41, status: "paid" } } }));
  state.down = true;
  // Çevrimdışı eklenen kalem, aynı oturumda "ödendi" yapılır: gönderimde geçici kimlik gerçek kimlikle değişir.
  assert.equal((await api.request({ method: "POST", path: "/api/tools/projects/12/finance", body: { type: "expense", estimate: 500, status: "planned" }, tempId: "tmp_k1" })).queued, true);
  assert.equal((await api.request({ method: "PATCH", path: "/api/tools/projects/12/finance/tmp_k1", body: { status: "paid" } })).queued, true);
  const refused = await api.request({ method: "DELETE", path: "/api/finance/entries/3" });
  assert.equal(refused.ok, false);
  assert.equal(refused.offline, true);
  state.down = false;
  assert.equal((await api.flush()).sent, 2);
  assert.equal(calls.at(-1).url, "https://api.test/api/tools/projects/12/finance/41");
  assert.deepEqual(calls.at(-1).body, { status: "paid" });
});

test("Not Defteri ve Rehber v2: defter, çöpten geri alma ve hedef kitle yazmaları kuyruğa alınır", () => {
  const { isQueueable } = require("../api");
  assert.equal(isQueueable("POST", "/api/tools/notes/notebooks"), true);
  assert.equal(isQueueable("PATCH", "/api/tools/notes/notebooks/tmp_ab1"), true);
  assert.equal(isQueueable("POST", "/api/tools/notes/12/restore"), true);
  assert.equal(isQueueable("POST", "/api/tools/contacts/audiences"), true);
  assert.equal(isQueueable("POST", "/api/tools/contacts/audiences/4/members"), true);
  // Paylaşım, sürüm geri yükleme ve kitle birleştirme bağlantı ister.
  assert.equal(isQueueable("PUT", "/api/tools/notes/12/shares"), false);
  assert.equal(isQueueable("POST", "/api/tools/notes/12/versions/3/restore"), false);
  assert.equal(isQueueable("POST", "/api/tools/contacts/audiences/4/merge"), false);
});

test("kurulum kimliği (2.37.0): bir kez üretilir, uygulamalar ayrıdır, her isteğe eklenir", async () => {
  const { getInstallId } = require("../installId");
  const mk = () => fs.mkdtempSync(path.join(os.tmpdir(), "elitlig-inst-"));
  const a = mk();
  const id = getInstallId({ dir: a, product: "studio" });
  assert.match(id, /^studio:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
  assert.equal(getInstallId({ dir: a, product: "studio" }), id);
  assert.notEqual(getInstallId({ dir: mk(), product: "studio" }), id);
  fs.writeFileSync(path.join(a, "install-id.json"), "bozuk");
  assert.match(getInstallId({ dir: a, product: "studio" }), /^studio:/);
  const seen = [];
  const api = createApi({ origin: "https://api.test", dataDir: mk(), fetchImpl: async (_u, init) => { seen.push(init.headers["X-Elitlig-Install"]); return { ok: true, status: 200, text: async () => "{}" }; }, sessionStore: { load: () => null }, userAgent: "UA", installId: id });
  await api.request({ path: "/x" });
  await api.upload("/y", { body: Buffer.from("a"), contentType: "text/plain" });
  assert.deepEqual(seen, [id, id]);
});
