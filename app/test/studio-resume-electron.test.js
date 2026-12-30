// 2.37.0 · ARAYÜZ ÇÖKMESİ — gerçek Electron ile: RTMP yayını sürerken arayüz süreci çökertilir.
// Pencere kendiliğinden yeniden yüklenir ve yayını devralır: AYNI RTMP bağlantısına görüntü akmaya
// devam eder, damgalar geri sıçramaz ve gerçek zamandan ileri kaçmaz.
// Xvfb (DISPLAY), ffmpeg ve derlenmiş arayüz gerekir; yoksa atlanır.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const { spawn, spawnSync } = require("node:child_process");
const link = require("../studioLink");
const { createRtmpSink } = require("./rtmp-sink");

const ROOT = path.join(__dirname, "..", "..");
const ELECTRON = path.join(ROOT, "node_modules", "electron", "dist", process.platform === "win32" ? "electron.exe" : "electron");
const READY = process.env.DISPLAY && fs.existsSync(path.join(ROOT, "renderer", "dist", "studio.html")) && fs.existsSync(ELECTRON) && spawnSync("ffmpeg", ["-version"]).status === 0;

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const sec = Math.floor(Date.now() / 1000);
const TOKEN = `${b64({ alg: "HS256" })}.${b64({ id: 7, iat: sec, exp: sec + 86400 })}.imza`;
const USER = { id: 7, username: "test.admin", fullName: "Test", role: "admin", isManagement: true, permissions: [] };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms) {
  const t0 = Date.now();
  for (;;) {
    const v = await Promise.resolve(fn()).catch(() => null);
    if (v) return v;
    if (Date.now() - t0 > ms) return null;
    await wait(250);
  }
}

test("arayüz çökünce yayın aynı RTMP bağlantısında sürer", { skip: !READY && "Electron, Xvfb, ffmpeg ya da renderer/dist yok", timeout: 180000 }, async () => {
  const api = http.createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    if (req.url.startsWith("/api/users/verify")) { res.end(JSON.stringify({ user: USER })); return; }
    res.end(req.url.includes("matches") || req.url.includes("list") ? "[]" : "{}");
  });
  const apiUrl = await new Promise((r) => api.listen(0, "127.0.0.1", () => r(`http://127.0.0.1:${api.address().port}`)));
  const sink = createRtmpSink();
  const port = await sink.listen();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "elitlig-devral-"));
  const xdg = path.join(tmp, "config");
  const shared = path.join(xdg, link.SHARED_DIR_NAME);
  const key = link.createHandoff({ dir: shared, session: { token: TOKEN, user: USER, loginAt: Date.now() } });
  // Playwright çöken sayfadan sonra kopar: uygulama ana süreçten sürülür (fixtures/resume-driver.js).
  const child = spawn(ELECTRON, ["--no-sandbox", "--disable-gpu", "-r", path.join(__dirname, "fixtures", "resume-driver.js"), path.join(ROOT, "app", "studio-app", "main.js"), `elitlig-studyo://open?k=${key}`], {
    env: { ...process.env, NODE_OPTIONS: "", XDG_CONFIG_HOME: xdg, ELITLIG_USER_DATA: path.join(tmp, "studyo"), ELITLIG_API_ORIGIN: apiUrl, ELITLIG_SITE_ORIGIN: apiUrl, ELITLIG_TEST_RTMP: `rtmp://127.0.0.1:${port}/live2` },
    stdio: ["ignore", "pipe", "pipe", "ipc"],
  });
  const steps = [];
  child.on("message", (m) => { steps.push(m); if (process.env.ELITLIG_SHOT) console.error(new Date().toISOString().slice(14, 23), JSON.stringify(m), video().length); });
  let out = "";
  for (const st of [child.stdout, child.stderr]) st.on("data", (d) => { out = (out + d).slice(-4000); });
  const step = (name, ms) => until(async () => steps.find((x) => x.step === name || x.step === "hata"), ms);
  const video = () => sink.sessions[0]?.messages.filter((m) => m.type === 9) || [];
  try {
    const st = await step("başlatıldı", 60000);
    assert.equal(st?.step, "başlatıldı", `${JSON.stringify(st)} ${out}`);
    assert.ok(await until(async () => video().length > 60, 40000), "yayın başladı");
    const t0 = Date.now();
    const ts0 = video().at(-1).ts;
    const before = video().length;
    child.send("crash");
    assert.equal((await step("geri geldi", 40000))?.step, "geri geldi", out);
    const mark = video().length;
    assert.ok(await until(async () => video().length > mark + 90, 45000), `görüntü yeniden akıyor (${before} → ${mark} → ${video().length}) ${out}`);
    assert.equal(sink.sessions.length, 1, "RTMP bağlantısı kopmadı");
    const v = video().slice(before);
    for (let i = 1; i < v.length; i += 1) assert.ok(v[i].ts >= v[i - 1].ts, `damga geri gitti: ${v[i - 1].ts} → ${v[i].ts}`);
    const ahead = (v.at(-1).ts - ts0) - (Date.now() - t0);
    assert.ok(Math.abs(ahead) < 6000, `damga gerçek zamandan saptı: ${ahead} ms`);
    child.send("durum");
    assert.match((await step("durum", 10000))?.text || "", /Yayındasın|\d\d:\d\d/);
  } finally {
    child.kill("SIGKILL");
    api.close();
    await sink.close();
  }
});
