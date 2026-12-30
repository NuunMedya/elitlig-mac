"use strict";
// elitlig-media:// : sponsor videosu parça parça (Range) çalınır ve tuvale çizilebilir (CORS başlığı).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createMediaProxy } = require("../mediaProxy");

test("medya vekili: tam yanıt, aralık yanıtı, önbellek ve hatalı adres", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "elitlig-proxy-"));
  let hits = 0;
  const body = Buffer.from("0123456789");
  const px = createMediaProxy({ dataDir: () => dir, userAgent: () => "test", fetch: async (u) => { hits += 1; return /yok/.test(u) ? new Response("", { status: 404 }) : new Response(body, { headers: { "content-type": "video/mp4" } }); } });
  let handler;
  px.register({ handle: (_s, f) => { handler = f; } });
  const get = (url, range) => handler(new Request(`elitlig-media://m/${encodeURIComponent(url)}`, range ? { headers: { range } } : {}));
  const full = await get("https://cdn.example.com/a.mp4");
  assert.equal(full.status, 200);
  assert.equal(full.headers.get("access-control-allow-origin"), "*");
  assert.equal(full.headers.get("accept-ranges"), "bytes");
  const part = await get("https://cdn.example.com/a.mp4", "bytes=2-4");
  assert.equal(part.status, 206);
  assert.equal(part.headers.get("content-range"), "bytes 2-4/10");
  assert.equal(await part.text(), "234");
  assert.equal(await (await get("https://cdn.example.com/a.mp4", "bytes=7-")).text(), "789");
  assert.equal(hits, 1, "ikinci istek önbellekten");
  assert.equal((await get("https://cdn.example.com/yok.mp4")).status, 404);
  assert.equal((await get("file:///etc/hosts")).status, 404);
  fs.rmSync(dir, { recursive: true, force: true });
});
