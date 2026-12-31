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
  assert.equal(isQueueable("POST", "/api/tools/notes/12/relink"), true); // ad değişince bağlantılar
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

/* Not düzenleyicisinin çevrimdışı kayıtları */
const noteServer = () => {
  const db = { version: 1, body: "ilk", title: "T" };
  db.handler = (url, init) => {
    if (init.method !== "PATCH") return { body: { item: {} } };
    const b = JSON.parse(init.body);
    const item = () => ({ id: 5, version: db.version, body: db.body, title: db.title });
    if (b.base_version != null && b.base_version !== db.version) return { status: 409, body: { message: "Not başka yerde değişti", code: "VERSION_CONFLICT", details: [item()] } };
    if ("body" in b) db.body = b.body;
    if ("title" in b) db.title = b.title;
    db.version += 1;
    return { body: { item: item() } };
  };
  return db;
};
const P5 = "/api/tools/notes/5";
const save = (api, body, key = "k", from) => api.request({ method: "PATCH", path: P5, body, draft: { key, from } });

test("çevrimdışı not kayıtları tek kayıtta birleşir: ilk sürüm, son değerler", async () => {
  const db = noteServer();
  const { api, state, calls } = setup(db.handler);
  state.down = true;
  await save(api, { body: "a", base_version: 1 });
  await save(api, { title: "Başlık", base_version: 1 });
  assert.equal((await save(api, { body: "a b c", base_version: 1 })).queued, true);
  assert.equal(api.pending(), 1);
  state.down = false;
  calls.length = 0;
  const done = [];
  api.events.on("synced", (r) => done.push(r));
  const r = await api.flush();
  assert.deepEqual(calls.map((c) => c.body), [{ body: "a b c", title: "Başlık", base_version: 1 }]);
  assert.equal(r.failed.length, 0);
  assert.equal(db.body, "a b c");
  assert.equal(done[0].notes[0].item.version, 2);
});

test("başka pencerenin kaydı birleşmez; 409 sunucudaki notla birlikte döner", async () => {
  const db = noteServer();
  const { api, state } = setup(db.handler);
  state.down = true;
  await save(api, { body: "pencere 1", base_version: 1 }, "k1");
  await save(api, { body: "pencere 2", base_version: 1 }, "k2");
  assert.equal(api.pending(), 2);
  state.down = false;
  const { notes } = await api.flush();
  assert.equal(notes[0].ok, true);
  assert.equal(notes[1].ok, false);
  assert.equal(notes[1].error.status, 409);
  assert.equal(notes[1].error.details[0].body, "pencere 1");
});

test("gönderim sürerken eklenen kayıt silinmez, gönderilen kayıt değişmez, sürüm zincirlenir", async () => {
  const db = noteServer();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "elitlig-api-"));
  let down = true;
  let gate = null;
  const make = () => createApi({ origin: "https://api.test", dataDir: dir, sessionStore: { load: () => ({ token: "T" }) }, userAgent: "x", onUnauthorized() {}, fetchImpl: async (url, init) => {
    if (down) throw new TypeError("fetch failed");
    if (gate) await gate;
    const { status = 200, body } = db.handler(url, init);
    return { ok: status < 400, status, text: async () => JSON.stringify(body) };
  } });
  const api = make();
  await save(api, { body: "a", base_version: 1 });
  down = false;
  let open;
  gate = new Promise((r) => { open = r; });
  const run = api.flush();
  const second = save(api, { body: "a b", base_version: 1 });
  gate = null;
  open();
  await run;
  const res = await second;
  assert.equal(res.ok, true);
  assert.equal(res.data.item.body, "a b");
  assert.equal(db.body, "a b");
  assert.equal(api.pending(), 0);
});

test("uygulama kapanıp açılınca kuyruk ve birleşme sürer", async () => {
  const db = noteServer();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "elitlig-api-"));
  let down = true;
  const make = () => createApi({ origin: "https://api.test", dataDir: dir, sessionStore: { load: () => ({ token: "T" }) }, userAgent: "x", onUnauthorized() {}, fetchImpl: async (url, init) => {
    if (down) throw new TypeError("fetch failed");
    const { status = 200, body } = db.handler(url, init);
    return { ok: status < 400, status, text: async () => JSON.stringify(body) };
  } });
  await save(make(), { body: "önce", base_version: 1 }, "eski");
  const api = make();
  assert.equal(api.pending(), 1);
  await save(api, { body: "önce ve sonra", base_version: 1 }, "yeni", "eski");
  assert.equal(api.pending(), 1);
  down = false;
  const r = await api.flush();
  assert.equal(r.failed.length, 0);
  assert.equal(db.body, "önce ve sonra");
});

test("kuyruk boşalırken yazmaya devam etmek sahte 409 üretmez; başka cihazınki yine 409 olur", async () => {
  const db = noteServer();
  const { api, state } = setup((url, init) => (init.method === "PATCH" ? db.handler(url, init) : { body: { item: { id: 9 } } }));
  state.down = true;
  await save(api, { body: "a", base_version: 1 });
  for (let i = 0; i < 5; i += 1) await api.request({ method: "POST", path: "/api/tools/focus", body: { i } });
  state.down = false;
  const run = api.flush();
  while (db.version === 1) await new Promise((r) => { setImmediate(r); }); // not gitti, kuyruk sürüyor
  const during = await save(api, { body: "a b", base_version: 1 });
  assert.equal(during.data?.item.body, "a b");
  await run;
  // Kuyruk bitti ama düzenleyici sonucu henüz duymadı.
  assert.equal((await save(api, { body: "a b c", base_version: 1 })).data?.item.version, 4);
  const other = await save(api, { body: "başka pencere", base_version: 1 }, "k2");
  assert.equal(other.error?.status, 409);
  assert.equal(db.body, "a b c");
});

test("öbür araçların kuyruğu birleşmez, sırasıyla gider", async () => {
  const { api, state, calls } = setup(() => ({ body: { item: {} } }));
  state.down = true;
  for (const n of [1, 2]) await api.request({ method: "PATCH", path: "/api/finance/entries/14", body: { n } });
  await api.request({ method: "PATCH", path: P5, body: { pinned: true } });
  await api.request({ method: "PATCH", path: P5, body: { pinned: false } });
  assert.equal(api.pending(), 4);
  state.down = false;
  calls.length = 0;
  assert.equal((await api.flush()).sent, 4);
  assert.deepEqual(calls.map((c) => c.body), [{ n: 1 }, { n: 2 }, { pinned: true }, { pinned: false }]);
});
