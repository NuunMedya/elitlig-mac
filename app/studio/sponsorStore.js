// Yayın Stüdyosu — sponsor görsel ve videolarının bu bilgisayardaki kopyaları (userData/sponsor-media/).
//
// Liste gelince eksik dosyalar sırayla indirilir ve yayında diskten oynatılır; her yayında sunucudan
// çekilmez, internet kesilse de çalışır. Dosya önce ".part" olarak yazılır, tamamlanınca adı değişir
// (yarım dosya oynatılmaz). Webde dosya değişince adresi de değişir, yenisi iner.
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const MAX_BYTES = 200 * 1024 * 1024;
const KEEP_MS = 90 * 24 * 3600 * 1000; // bu süre hiçbir listede görünmeyen dosya silinir
const STALL_MS = 30_000;
const EXT = { "image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp", "image/gif": ".gif", "video/mp4": ".mp4", "video/quicktime": ".mov", "video/webm": ".webm", "video/x-m4v": ".m4v" };
const extOf = (type, url) => {
  const byType = EXT[String(type || "").split(";")[0].trim().toLowerCase()];
  if (byType) return byType;
  let e = "";
  try { e = path.extname(new URL(url).pathname).toLowerCase(); } catch { /* yoksay */ }
  return Object.values(EXT).includes(e) || e === ".jpeg" ? e : null;
};

/** deps: { dir, fetch, allow(path) → { url } | null, onChange(state) } */
function createSponsorStore({ dir, fetch, allow, onChange = () => {}, stallMs = STALL_MS }) {
  const indexFile = path.join(dir, "index.json");
  let index = {};
  try { const v = JSON.parse(fs.readFileSync(indexFile, "utf8")); if (v && typeof v === "object" && !Array.isArray(v)) index = v; } catch { /* ilk açılış */ }
  for (const [u, e] of Object.entries(index)) if (!e || typeof e.file !== "string" || e.file !== path.basename(e.file)) delete index[u];
  const live = new Map(); // url → { state: "wait" | "loading" | "error", progress }
  let queue = [];
  let busy = null; // { url, ctrl }

  const saveIndex = () => {
    try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(`${indexFile}.tmp`, JSON.stringify(index)); fs.renameSync(`${indexFile}.tmp`, indexFile); } catch { /* yoksay */ }
  };
  const has = (url) => {
    const e = index[url];
    if (!e) return false;
    try { return fs.statSync(path.join(dir, e.file)).size === e.bytes; } catch { return false; }
  };
  const drop = (url) => { const e = index[url]; if (e) { delete index[url]; try { fs.rmSync(path.join(dir, e.file), { force: true }); } catch { /* açık olabilir */ } } };

  function state() {
    const files = {};
    for (const [u, e] of Object.entries(index)) if (has(u)) { const m = allow(path.join(dir, e.file)); if (m) files[u] = { state: "ok", local: m.url, bytes: e.bytes }; }
    for (const [u, v] of live) if (!files[u]) files[u] = v;
    return { files };
  }
  const emit = () => onChange(state());

  async function download(url, ctrl) {
    let timer = null;
    const beat = () => { clearTimeout(timer); timer = setTimeout(() => ctrl.abort(), stallMs); };
    const name = crypto.createHash("sha1").update(url).digest("hex");
    const part = path.join(dir, `${name}.part`);
    let fd = null;
    try {
      beat();
      const res = await fetch(url, { signal: ctrl.signal });
      const ext = extOf(res.headers.get("content-type"), url);
      const total = Number(res.headers.get("content-length")) || 0;
      if (!res.ok || !res.body || !ext || total > MAX_BYTES) throw new Error("indirilemedi");
      fs.mkdirSync(dir, { recursive: true });
      fd = await fs.promises.open(part, "w");
      let got = 0, shown = 0;
      for await (const chunk of res.body) {
        beat();
        got += chunk.length;
        if (got > MAX_BYTES) throw new Error("çok büyük");
        await fd.write(chunk);
        const p = total ? Math.min(99, Math.round((got / total) * 100)) : 0;
        if (p >= shown + 5) { shown = p; live.set(url, { state: "loading", progress: p }); emit(); }
      }
      await fd.close(); fd = null;
      if (ctrl.signal.aborted || !got || (total && !res.headers.get("content-encoding") && got !== total)) throw new Error("yarım kaldı");
      const file = `${name}${ext}`;
      fs.renameSync(part, path.join(dir, file));
      index[url] = { file, bytes: got, usedAt: Date.now() };
      saveIndex();
    } finally {
      clearTimeout(timer);
      if (fd) await fd.close().catch(() => {});
      try { fs.rmSync(part, { force: true }); } catch { /* yoksay */ }
    }
  }
  async function pump() {
    if (busy || !queue.length) return;
    const url = queue.shift();
    const ctrl = new AbortController();
    busy = { url, ctrl };
    live.set(url, { state: "loading", progress: 0 });
    emit();
    try { await download(url, ctrl); live.delete(url); }
    catch { if (live.has(url)) live.set(url, { state: "error", progress: 0 }); }
    busy = null;
    emit();
    pump();
  }

  /** Listeyi verir: eksikler indirilir, kayıtlılar korunur. Başarısız olan her çağrıda yeniden denenir. */
  function sync(urls) {
    const list = [...new Set((Array.isArray(urls) ? urls : []).filter((u) => typeof u === "string" && /^https?:\/\//i.test(u)))].slice(0, 100);
    const now = Date.now();
    for (const u of list) if (index[u]) index[u].usedAt = now;
    for (const [u, e] of Object.entries(index)) if (!list.includes(u) && now - (e.usedAt || 0) > KEEP_MS) drop(u);
    saveIndex();
    for (const u of live.keys()) if (!list.includes(u) && busy?.url !== u) live.delete(u);
    queue = list.filter((u) => !has(u) && busy?.url !== u);
    for (const u of queue) live.set(u, { state: "wait", progress: 0 });
    pump();
    return state();
  }
  /** Kayıt kapatıldı: inen durur, kopyalar silinir. */
  function clear() {
    queue = [];
    live.clear();
    busy?.ctrl.abort();
    for (const u of Object.keys(index)) drop(u);
    saveIndex();
    emit();
    return state();
  }
  return { sync, clear, state };
}

module.exports = { createSponsorStore };
