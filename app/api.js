// Elitlig API istemcisi (ana süreç).
//
// Arayüz sunucuya hiçbir zaman doğrudan bağlanmaz; tüm istekler buradan geçer.
// Böylece jeton arayüze verilmez ve uygulama çevrimdışı çalışabilir:
//   - Başarılı her GET yanıtı diske yazılır. Bağlantı yokken aynı istek
//     önbellekten yanıtlanır (offline: true, savedAt).
//   - Bağlantı yokken yapılan yazma işlemleri (not, görev, etkinlik, muhasebe
//     kaydı, kişi; projelerde arama sonucu, not, soru-cevap, adım/kişi
//     güncellemesi; hesap hareketi ve proje bütçe kalemi ekleme / ödendi
//     yapma) kuyruğa alınır ve bağlantı gelince sırayla gönderilir.
//     Çevrimdışı oluşturulan kaydın geçici kimliği ("tmp_…") gönderim sırasında
//     sunucunun verdiği gerçek kimlikle değiştirilir.
//   - Mesajlar: çevrimdışı yazılan metin mesajı kuyruğa alınır (client_id ile).
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { EventEmitter } = require("node:events");

// Düzenli ödeme ve bütçe tanımları (ekle / düzenle / sil) da kuyruğa alınır;
// bir dönemi işlemek ya da atlamak (/api/tools/recurring/:id/post|skip) sunucuda
// çift kayıt denetimi gerektirdiği için bağlantı ister.
const QUEUEABLE = /^\/api\/(tools\/(notes|events|ledger|contacts|recurring|budgets)|todos)(\/[\w-]+)?$/;
// Projeler: sahada en çok yapılan, sırası önemsiz ve kimliğe bağımlı olmayan
// yazmalar kuyruğa alınır: iletişim kaydı (arama sonucu, not), soru ekleme ve
// cevaplama, adımın ve kişinin alan güncellemesi. Proje, aşama, adım ve kişi
// oluşturma / silme bağlantı ister (sıra ve kimlikler sunucuda belirlenir).
// Saha ve maç planlama (/api/match-requests/admin: saat, havuz, kart, görüşme
// kaydı ve düzenlemesi, maç oluşturma) kuyruğa alınmaz: saat ve kart durumları
// sunucuda birbirine bağlıdır, maç sitede oluşur; bu işlemler çevrimdışıyken
// açık hata verir. Okumalar (program, talepler, takım listeleri) önbellekten gelir.
const PROJECT_QUEUEABLE = /^\/api\/tools\/projects\/\d+\/(activities|questions(\/[\w-]+)?|(steps|leads)\/\d+)$/;
// Gelir / gider kayıtları: hesap hareketi ve proje bütçe kalemi ekleme ve
// güncelleme (ör. "Ödendi" yapma) kuyruğa alınır; çevrimdışı eklenen kaydın
// geçici kimliği sonraki düzenlemede eşlenir. Yetki sunucuda gönderim sırasında
// denetlenir (yetkisizse kayıt "gönderilemedi" listesine düşer). Kayıt silme,
// hesap / virman / yetki değişikliği, görüşme kapanışı ve rehberden aktarma
// bağlantı ister.
const FINANCE_QUEUEABLE = /^\/api\/(finance\/entries|tools\/projects\/\d+\/finance)(\/[\w-]+)?$/;
// Mesajlar: bağlantı yokken yazılan METİN mesajı kuyruğa alınır ve saat
// simgesiyle gösterilir. Sunucu client_id ile çift kaydı önlediğinden yeniden
// gönderim güvenlidir. Diğer sohbet yazmaları (tepki, düzenleme, dosya, grup
// işlemleri) bağlantı ister.
const CHAT_QUEUEABLE = /^\/api\/chat\/conversations\/\d+\/messages$/;
// Ekipman: kart ekleme ve alan güncellemesi (konum, not, kondisyon…), bakım
// kaydı ve arıza bildirimi kuyruğa alınır (depoda bağlantı zayıf olabilir).
// Zimmet / iade, rezervasyon, toplu işlem, içe aktarma ve silme bağlantı ister:
// stok ve çakışma denetimi sunucuda o anki duruma göre yapılmalıdır.
const EQUIPMENT_QUEUEABLE = /^\/api\/tools\/equipment\/items(\/(\d+|tmp_[\w-]+)(\/(maintenance|fault))?)?$/;
const isChatQueueable = (method, pathname, body) => method === "POST" && CHAT_QUEUEABLE.test(pathname)
  && (!body?.kind || body.kind === "text") && Boolean(body?.client_id) && Boolean(String(body?.body || "").trim());
// Not Defteri ve Rehber (v2): defter ekle / düzenle / sil, çöpten geri alma,
// hedef kitle ekle / düzenle / sil ve kitleye kişi ekleme-çıkarma kuyruğa
// alınır (not ve kişi CRUD'u yukarıdaki QUEUEABLE'da). Paylaşım, sürüm geri
// yükleme, kitle birleştirme, kişi birleştirme ve içe aktarma bağlantı ister.
const NOTES_CONTACTS_QUEUEABLE = /^\/api\/tools\/(notes\/(notebooks(\/[\w-]+)?|[\w-]+\/restore)|contacts\/audiences(\/[\w-]+(\/members)?)?)$/;
// Görüşme kaydı ekleme, notlarda toplu işlem ve tamamlanan odak oturumu da
// güvenle kuyruklanır: görüşme zamanı gövdede gider, toplu işlem yinelense de
// sonucu değişmez, odak oturumunda client_key çift kaydı önler.
const TOOL_EXTRA_QUEUEABLE = /^\/api\/tools\/(contacts\/[\w-]+\/logs|notes\/bulk|focus)$/;
// Not Defteri sayfaları: satır özelliği (hücre) yazma kuyruğa alınır, yinelense de
// sonucu değişmez. Şablonla ya da toplu sayfa açma, taşıma, yorum ve veri tabanı
// ayarı bağlantı ister (kimlik ve sıra sunucuda belirlenir).
const NOTE_PROPS_QUEUEABLE = /^\/api\/tools\/notes\/\d+\/props$/;
// Ad değişince bağlantıların güncellenmesi: başlık kaydından sonra sırayla gider, yinelense de sonucu değişmez.
const NOTE_RELINK_QUEUEABLE = /^\/api\/tools\/notes\/(\d+|tmp_[\w-]+)\/relink$/;
const NOTE_ONLINE_ONLY = /^\/api\/tools\/notes\/(tree|templates)$/;
const isQueueable = (method, pathname, body) => !NOTE_ONLINE_ONLY.test(pathname) && ((method === "PATCH" && NOTE_PROPS_QUEUEABLE.test(pathname)) || (method === "POST" && NOTE_RELINK_QUEUEABLE.test(pathname)) || (method === "POST" && TOOL_EXTRA_QUEUEABLE.test(pathname)) || QUEUEABLE.test(pathname) || NOTES_CONTACTS_QUEUEABLE.test(pathname)
  || ((method === "POST" || method === "PATCH") && (PROJECT_QUEUEABLE.test(pathname) || FINANCE_QUEUEABLE.test(pathname)))
  || ((method === "POST" || method === "PATCH") && EQUIPMENT_QUEUEABLE.test(pathname))
  || isChatQueueable(method, pathname, body));
const TEMP_ID = /^tmp_[\w-]+$/;
// Not düzenleyicisinin kayıtları: istek "draft: { key, from }" taşır (düzenleyici oturumu ve
// devraldığı taslak). Aynı oturumun bekleyen kayıtları tek kayıtta birleşir; ilk base_version
// kalır, son değerler geçerli olur. Başka pencerenin kaydıyla birleşmez, çakışma sorulur.
const NOTE_PATCH = /^\/api\/tools\/notes\/(?:\d+|tmp_[\w-]+)$/;
const isNoteDraft = (method, pathname, draft) => method === "PATCH" && Boolean(draft?.key) && NOTE_PATCH.test(pathname);
const sameLine = (entry, draft) => Boolean(entry?.key) && (entry.key === draft.key || entry.key === draft.from);

class ApiError extends Error {
  constructor(status, message, code, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const buildUrl = (origin, pathname, query) => {
  const url = new URL(pathname, origin);
  for (const [key, value] of Object.entries(query || {})) {
    if (value === undefined || value === null || value === "") continue;
    url.searchParams.set(key, String(value));
  }
  return url.toString();
};

const cacheName = (key) => `${crypto.createHash("sha1").update(key).digest("hex")}.json`;

function createApi({ origin, dataDir, fetchImpl, sessionStore, userAgent, timeoutMs = 20000, installId = null, onUnauthorized = () => {} }) {
  const events = new EventEmitter();
  const cacheDir = path.join(dataDir, "cache");
  const outboxFile = path.join(dataDir, "outbox.json");
  fs.mkdirSync(cacheDir, { recursive: true });

  let online = true;
  const setOnline = (value) => {
    if (online === value) return;
    online = value;
    events.emit("online", value);
  };

  /* ------------------------------ önbellek ------------------------------ */
  const readCache = (key) => {
    try { return JSON.parse(fs.readFileSync(path.join(cacheDir, cacheName(key)), "utf8")); } catch { return null; }
  };
  const writeCache = (key, data) => {
    try { fs.writeFileSync(path.join(cacheDir, cacheName(key)), JSON.stringify({ savedAt: new Date().toISOString(), data })); } catch { /* yoksay */ }
  };
  const clearCache = () => {
    for (const name of fs.readdirSync(cacheDir)) { try { fs.unlinkSync(path.join(cacheDir, name)); } catch { /* yoksay */ } }
  };

  /* -------------------------------- kuyruk -------------------------------- */
  const readOutbox = () => {
    try { return JSON.parse(fs.readFileSync(outboxFile, "utf8")); } catch { return []; }
  };
  const writeOutbox = (items) => {
    fs.writeFileSync(outboxFile, JSON.stringify(items));
    events.emit("outbox", items.length);
  };

  let flushing = null; // süren gönderim
  let sendingId = null; // şu an gönderilen kayıt değiştirilmez
  const idMap = {}; // geçici kimlik -> sunucudaki kimlik
  const swapIds = (s) => s.replace(/tmp_[\w-]+/g, (m) => idMap[m] || m);
  // Kuyruktan giden not kayıtları. Düzenleyici sonucu duymadan yazmaya devam ederse eski
  // base_version ile gelir; kendi oturumunun kaydıysa yeni sürüme ilerletilir (sahte 409 olmaz).
  const steps = [];
  const noteStep = (pathname, draft, from, to) => { if (from != null && to) { steps.push({ path: pathname, draft, from, to }); if (steps.length > 200) steps.shift(); } };
  const ahead = (pathname, draft, body) => {
    let version = body?.base_version;
    for (const s of steps) if (s.path === pathname && s.from === version && sameLine(s.draft, draft)) version = s.to;
    return version === body?.base_version ? body : { ...body, base_version: version };
  };
  const enqueue = (entry) => {
    const items = readOutbox();
    items.push({ id: crypto.randomUUID(), at: new Date().toISOString(), ...entry });
    writeOutbox(items);
    return items[items.length - 1].id;
  };
  const noteQueued = (pathname, draft) => readOutbox().some((x) => x.path === pathname && x.draft && sameLine(x.draft, draft));
  function enqueueNote({ method, path: pathname, query, body, draft }) {
    const items = readOutbox();
    let i = -1;
    items.forEach((x, k) => { if (x.path === pathname) i = k; });
    const last = items[i];
    if (last && last.id !== sendingId && last.draft && sameLine(last.draft, draft)) {
      const merged = { ...last.body, ...body };
      if (body.base_version == null) delete merged.base_version; // "Benimkini kaydet"
      else if (last.body.base_version == null) delete merged.base_version;
      else merged.base_version = last.body.base_version;
      items[i] = { ...last, body: merged, draft };
      writeOutbox(items);
      return last.id;
    }
    return enqueue({ method, path: pathname, query, body, tempId: null, draft });
  }
  /** Kuyruktaki kaydı hemen göndermeyi dener; sonucu çevrimiçi istek gibi döner. */
  async function settleNote(id) {
    for (let k = 0; k < 2; k += 1) {
      const hit = (await flush()).notes.find((n) => n.id === id);
      if (hit?.ok) return { ok: true, data: { item: hit.item } };
      if (hit) return { ok: false, offline: false, error: hit.error };
      if (!online || !readOutbox().some((x) => x.id === id)) break;
    }
    return { ok: true, queued: true, offline: true, data: null };
  }

  /* ------------------------------- istek ------------------------------- */
  async function send(method, pathname, { query, body } = {}) {
    const session = sessionStore.load();
    const headers = {
      Accept: "application/json",
      "X-Client-Platform": "desktop",
      "User-Agent": userAgent,
      ...(installId ? { "X-Elitlig-Install": installId } : {}), // kurulum başına YouTube kanalı (installId.js)
    };
    if (session?.token) headers.Authorization = `Bearer ${session.token}`;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response;
    try {
      response = await fetchImpl(buildUrl(origin, pathname, query), {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
        credentials: "omit",
      });
    } catch (error) {
      const err = new ApiError(0, "Sunucuya ulaşılamıyor. İnternet bağlantınızı kontrol edin.", "NETWORK");
      err.network = true;
      err.cause = error;
      throw err;
    } finally {
      clearTimeout(timer);
    }
    setOnline(true);
    const text = await response.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = { message: text.slice(0, 300) }; }
    if (!response.ok) {
      if (response.status === 401 && session?.token) onUnauthorized(data);
      throw new ApiError(response.status, data?.message || `Sunucu hatası (${response.status}).`, data?.code, data?.details);
    }
    return data;
  }

  /**
   * Arayüzün kullandığı tek giriş noktası. Hiç fırlatmaz:
   * { ok, data, offline?, savedAt?, queued?, error? } döner.
   */
  async function request({ method = "GET", path: pathname, query, body, cache = true, queue = true, tempId, draft } = {}) {
    method = String(method).toUpperCase();
    const noteDraft = isNoteDraft(method, pathname, draft);
    if (noteDraft) { pathname = swapIds(pathname); body = ahead(pathname, draft, body); }
    // Kuyruk boşalırken ya da aynı oturumun bekleyen kaydı varken doğrudan gönderilirse sıra bozulur.
    if (noteDraft && queue && (flushing || noteQueued(pathname, draft))) return settleNote(enqueueNote({ method, path: pathname, query, body, draft }));
    const key = `${pathname}?${JSON.stringify(query || {})}`;
    try {
      const data = await send(method, pathname, { query, body });
      if (method === "GET" && cache) writeCache(key, data);
      return { ok: true, data };
    } catch (error) {
      if (error.network) {
        setOnline(false);
        if (method === "GET") {
          const hit = cache ? readCache(key) : null;
          if (hit) return { ok: true, data: hit.data, offline: true, savedAt: hit.savedAt };
        } else if (queue && isQueueable(method, pathname, body)) {
          if (noteDraft) enqueueNote({ method, path: pathname, query, body, draft });
          else enqueue({ method, path: pathname, query, body, tempId: tempId || null });
          return { ok: true, queued: true, offline: true, data: null };
        }
      }
      return { ok: false, offline: Boolean(error.network), error: { status: error.status, message: error.message, code: error.code, details: error.details } };
    }
  }

  /**
   * Dosya yükleme (multipart). Gövde hazır gelir (chat.js buildMultipart);
   * kuyruğa alınmaz, önbelleğe yazılmaz.
   */
  async function upload(pathname, { body, contentType }, { timeout = 180000 } = {}) {
    const session = sessionStore.load();
    const headers = { Accept: "application/json", "X-Client-Platform": "desktop", "User-Agent": userAgent, "Content-Type": contentType, ...(installId ? { "X-Elitlig-Install": installId } : {}) };
    if (session?.token) headers.Authorization = `Bearer ${session.token}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    let response;
    try {
      response = await fetchImpl(buildUrl(origin, pathname), { method: "POST", headers, body, signal: controller.signal, credentials: "omit" });
    } catch {
      // Süre doldu (yavaş yükleme hattı) ile bağlantı yok ayrı bildirilir.
      if (controller.signal.aborted) {
        return { ok: false, offline: true, timeout: true, error: { status: 0, code: "TIMEOUT", message: `Yükleme ${Math.round(timeout / 1000)} sn içinde bitmedi (yükleme hızı yetersiz).` } };
      }
      setOnline(false);
      return { ok: false, offline: true, error: { status: 0, code: "NETWORK", message: "Bağlantı yok: dosya gönderilemedi." } };
    } finally {
      clearTimeout(timer);
    }
    setOnline(true);
    const text = await response.text().catch(() => "");
    let data = null;
    // JSON olmayan yanıt (ör. Heroku "Application error" sayfası, H12 zaman aşımı): HTML iletiye konmaz.
    try { data = text ? JSON.parse(text) : null; } catch { data = { message: `Sunucu yanıtı okunamadı (HTTP ${response.status}).`, code: `HTTP_${response.status}` }; }
    if (!response.ok) {
      if (response.status === 401 && session?.token) onUnauthorized(data);
      return { ok: false, error: { status: response.status, message: data?.message || data?.error || `Yükleme başarısız (${response.status}).`, code: data?.code } };
    }
    return { ok: true, status: response.status, data };
  }

  /** Kuyruktaki yazmaları sırayla gönderir. Ağ hatasında durur, kalanlar kalır. */
  function flush() {
    if (flushing) return flushing;
    flushing = (async () => {
      let sent = 0;
      const failed = [];
      const notes = []; // not düzenleyicisine dönen sonuçlar
      // Kuyruk her adımda yeniden okunur: gönderim sürerken eklenen kayıt silinmesin.
      for (let items = readOutbox(); items.length; items = readOutbox()) {
        const item = items[0];
        const target = swapIds(item.path);
        // Sunucuya hiç gitmemiş kaydın silinmesi ya da düzenlenmesi: kimliği eşlenmediyse atla.
        const unresolved = target.split("/").some((part) => TEMP_ID.test(part));
        let next = null; // aynı oturumun sıradaki not kaydına geçecek sürüm
        let created = null;
        sendingId = item.id;
        try {
          if (!unresolved) {
            const data = await send(item.method, target, { query: item.query, body: item.body });
            if (item.tempId) {
              created = data?.item || data?.items?.[0];
              if (created?.id) idMap[item.tempId] = String(created.id);
            }
            if (item.draft) { next = data?.item?.version; noteStep(target, item.draft, item.body?.base_version, next); notes.push({ id: item.id, path: item.path, draft: item.draft, ok: true, item: data?.item || null }); }
            sent += 1;
          } else if (item.draft) notes.push({ id: item.id, path: item.path, draft: item.draft, ok: false, error: { status: 404, message: "Not sunucuda oluşturulamadı." } });
        } catch (error) {
          if (error.network) { setOnline(false); break; }
          if (item.draft) notes.push({ id: item.id, path: item.path, draft: item.draft, ok: false, error: { status: error.status, message: error.message, code: error.code, details: error.details } });
          failed.push({ ...item, error: error.message });
        } finally {
          sendingId = null;
        }
        writeOutbox(readOutbox().filter((x) => x.id !== item.id).map((x) => {
          let y = x;
          // Uygulama arada kapansa da geçici kimlik kaybolmasın.
          if (created?.id && x.path.split("/").includes(item.tempId)) y = { ...y, path: x.path.split("/").map((part) => (part === item.tempId ? String(created.id) : part)).join("/") };
          if (next && x.path === item.path && x.draft && sameLine(item.draft, x.draft) && x.body?.base_version === item.body.base_version) y = { ...y, body: { ...x.body, base_version: next } };
          return y;
        }));
      }
      const result = { sent, failed, notes, ids: { ...idMap }, pending: readOutbox().length };
      if (sent || failed.length || notes.length) events.emit("synced", result);
      return result;
    })().finally(() => { flushing = null; });
    return flushing;
  }

  return {
    request,
    send,
    upload,
    outbox: () => readOutbox(),
    flush,
    events,
    clearCache,
    pending: () => readOutbox().length,
    clearOutbox: () => { steps.length = 0; Object.keys(idMap).forEach((k) => delete idMap[k]); writeOutbox([]); },
    isOnline: () => online,
    setOnline,
  };
}

module.exports = { createApi, ApiError, buildUrl, QUEUEABLE, PROJECT_QUEUEABLE, FINANCE_QUEUEABLE, CHAT_QUEUEABLE, EQUIPMENT_QUEUEABLE, isQueueable, isChatQueueable };
