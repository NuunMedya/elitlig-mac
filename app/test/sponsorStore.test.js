"use strict";
// Sponsor içerikleri bir kez iner, sonra diskten oynar.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createSponsorStore } = require("../studio/sponsorStore");

const A = "https://cdn.example.com/a.mp4", B = "https://cdn.example.com/b.png", BAD = "https://cdn.example.com/yok.mp4";
const make = (t, fetchFn) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "elitlig-sponsor-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const hits = [];
  const fetch = (u, init) => { hits.push(u); return fetchFn(u, init); };
  const open = (stallMs) => createSponsorStore({ dir, fetch, stallMs, allow: (p) => ({ url: `elitlig-studio://media/x/${path.basename(p)}` }) });
  return { dir, hits, open };
};
const until = async (fn) => { for (let i = 0; i < 200; i++) { if (fn()) return; await new Promise((r) => setTimeout(r, 10)); } assert.fail("zaman aşımı"); };
const ok = async (u) => (/yok/.test(u) ? new Response("", { status: 404 }) : new Response(Buffer.from("0123456789"), { headers: { "content-type": u.endsWith("png") ? "image/png" : "video/mp4", "content-length": "10" } }));

test("indirir, yeniden açılışta sunucuya gitmez, hata yeniden denenir", async (t) => {
  const { hits, open, dir } = make(t, ok);
  const s = open();
  s.sync([A, B, BAD, A, "file:///etc/hosts"]);
  await until(() => s.state().files[BAD]?.state === "error");
  assert.equal(s.state().files[A].state, "ok");
  assert.match(s.state().files[A].local, /\.mp4$/);
  assert.match(s.state().files[B].local, /\.png$/);
  assert.deepEqual(hits, [A, B, BAD]);
  assert.equal(fs.readdirSync(dir).some((f) => f.endsWith(".part")), false);
  const s2 = open();
  assert.equal(s2.sync([A, B]).files[A].state, "ok");
  assert.equal(hits.length, 3, "kayıtlı dosya yeniden inmez");
  s.sync([A, BAD]);
  await until(() => hits.length === 4 && s.state().files[BAD]?.state === "error");
});

test("yarım kalan ya da bozulan dosya kayıtlı sayılmaz; silinince temizlenir", async (t) => {
  let short = true;
  const { open, dir, hits } = make(t, async (u) => (short ? new Response(Buffer.from("012"), { headers: { "content-type": "video/mp4", "content-length": "10" } }) : ok(u)));
  const s = open();
  s.sync([A]);
  await until(() => s.state().files[A]?.state === "error");
  short = false;
  s.sync([A]);
  await until(() => s.state().files[A]?.state === "ok");
  const file = fs.readdirSync(dir).find((f) => f.endsWith(".mp4"));
  fs.writeFileSync(path.join(dir, file), "x");
  s.sync([A]);
  await until(() => s.state().files[A]?.state === "ok" && hits.length === 3);
  s.clear();
  assert.deepEqual(s.state().files, {});
  assert.deepEqual(fs.readdirSync(dir), ["index.json"]);
});

test("takılan indirme bırakılır, sıradaki iner", async (t) => {
  const { open } = make(t, (u, { signal }) => (u === A ? new Promise((_, no) => { signal.addEventListener("abort", () => no(new Error("abort"))); }) : ok(u)));
  const s = open(40);
  s.sync([A, B]);
  await until(() => s.state().files[B]?.state === "ok");
  assert.equal(s.state().files[A].state, "error");
});
