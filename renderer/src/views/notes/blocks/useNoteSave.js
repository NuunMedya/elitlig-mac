// Notun kaydedilmesi: gecikmeli otomatik kayıt, tek seferde tek istek, bu cihazda taslak koruması
// (sekme kapansa, bağlantı kopsa da yazı durur) ve sürüm çakışması. İki istemcide aynı.
//
// Kayıt durumu bileşende değil, not kimliğine göre bu modülde yaşar (NoteSession): yan panelden tam
// sayfaya geçmek ya da nottan çıkıp dönmek süren kaydı bölmez, iki bölme aynı metni görür.
//
// İsteği istemci gönderir: send(changes, { version, force, draft, id }) ->
//   { ok, item?, queued?, conflict?, theirs?, message? }
// queued: istek çevrimdışı kuyruğa girdi; taslak silinmez, sonuç settleQueued ile gelince silinir.
import { useCallback, useEffect, useMemo, useState } from "react";
import { currentUser, onUserChange } from "./noteBase";

export const EDITABLE = ["kind", "title", "body", "checklist", "tags", "color", "emoji", "notebook_id", "pinned", "project_id", "contact_ids", "remind_at"];
/** Sunucunun sürüm tuttuğu alanlar; ötekiler (etiket, renk…) sürümü artırmaz. */
export const CONTENT = ["kind", "title", "body", "checklist"];
/** Sunucu daha uzununu reddeder (services/personalTools.js MAX_NOTE_BODY): gönderilmez, bu cihazda durur. */
export const BODY_LIMIT = 200000;
export const bodyTooLong = (body) => String(body || "").length > BODY_LIMIT;

const plain = (v) => JSON.stringify(v == null || v === "" || (Array.isArray(v) && !v.length) ? null : v);
/** Sunucu başlığın ve maddelerin kenar boşluğunu atar, boş değeri null yapar: bunlar fark sayılmaz. */
function same(a, b, key) {
  if (key === "title") return plain(String(a ?? "").trim()) === plain(String(b ?? "").trim());
  if (key === "checklist") { const f = (l) => (Array.isArray(l) ? l : []).map((x) => ({ t: String(x?.text ?? x ?? "").trim(), d: Boolean(x?.done) })).filter((x) => x.t); return plain(f(a)) === plain(f(b)); }
  return plain(a) === plain(b);
}
const keysOf = (o) => Object.keys(o || {});
const pickKeys = (o, fn) => Object.fromEntries(Object.entries(o || {}).filter(([k, v]) => fn(k, v)));
const hasContent = (changes) => CONTENT.some((k) => k in changes);

/* ------------------------------- cihazdaki taslak ------------------------------ */

// Her düzenleyici oturumu kendi kaydına yazar: iki sekme birbirinin taslağını silmez.
const PREFIX = (id) => `elitlig:note-draft:${id}`;
const nameOf = (id, key) => (key ? `${PREFIX(id)}~${key}` : PREFIX(id));

/** Bu nottaki bütün taslaklar, en yenisi önce. */
export function readDrafts(id) {
  const out = [];
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const name = localStorage.key(i);
      if (name === PREFIX(id) || name.startsWith(`${PREFIX(id)}~`)) {
        let d = null;
        try { d = JSON.parse(localStorage.getItem(name)); } catch { /* bozuk kayıt */ }
        if (d?.changes && typeof d.changes === "object") out.push({ ...d, name });
      }
    }
  } catch { return []; }
  return out.sort((a, b) => (b.at || 0) - (a.at || 0));
}
export const readDraft = (id) => readDrafts(id)[0] || null;
/** Taslağı yazar (changes boşsa siler). Yazılamazsa false döner. */
export function writeDraft(id, changes, version, { base, key, user } = {}) {
  try {
    if (keysOf(changes).length) localStorage.setItem(nameOf(id, key), JSON.stringify({ changes, version, at: Date.now(), ...(base ? { base } : {}), ...(key ? { key } : {}), ...(user != null ? { user } : {}) }));
    else localStorage.removeItem(nameOf(id, key));
    return true;
  } catch { return false; }
}
const dropDraft = (name) => { try { localStorage.removeItem(name); } catch { /* depo kapalı */ } };

/**
 * Taslak bu hesabın mı? Kimliksiz eski taslak yalnız kişisel notta gösterilir: o notu başka hesap
 * zaten açamaz. Paylaşılan notta yazan bilinemez; gösterilmez, silinmez, gönderilmez.
 */
export function draftIsMine(stored, note, user) {
  if (stored?.user != null) return stored.user === user;
  return (note.access || "owner") === "owner" && !note.share_count;
}

/**
 * Bu cihazda kalan taslaktan geri alınacaklar: null | { changes, conflict }.
 * conflict: not başka yerde değişmiş. Etiket, renk gibi sürümsüz alanlar yalnız notta o
 * günden beri değişmediyse geri gelir; yoksa eski taslak yeni değeri sessizce ezerdi.
 */
export function pendingDraft(note, stored) {
  if (!stored) return null;
  const changes = pickKeys(stored.changes, (k, v) => EDITABLE.includes(k) && !same(v, note[k], k)
    && (CONTENT.includes(k) || Boolean(stored.base && k in stored.base && same(stored.base[k], note[k], k))));
  if (!keysOf(changes).length) return null;
  return { changes, conflict: Number(stored.version || 1) !== Number(note.version || 1) && hasContent(changes) };
}

/* -------------------------------- not oturumu -------------------------------- */

const newKey = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const sessions = new Map();
const IDLE_MS = 60000; // boşta kalan oturum: geç gelen eski liste yeni metni ekrandan silmesin

class NoteSession {
  constructor(note, readOnly) {
    this.id = note.id;
    this.target = note.id; // çevrimdışı açılan notun geçici kimliği eşitlenince değişir
    this.readOnly = readOnly;
    this.key = newKey();
    this.user = currentUser();
    this.was = {}; // son kaydımızın değiştirdiği alanların önceki değeri (bayat yanıtı tanımak için)
    this.hosts = new Set();
    this.calls = {};
    this.version = note.version || 1;
    this.server = { ...note };
    this.pending = {};
    this.flying = null;
    this.queued = null;
    this.base = {};
    this.halted = false;
    let found = null;
    if (!readOnly) {
      for (const d of readDrafts(note.id)) {
        if (!draftIsMine(d, note, this.user)) continue; // eslint-disable-line no-continue
        const p = pendingDraft(note, d);
        if (!p) dropDraft(d.name); // sunucuda zaten var
        else if (!found) found = { ...p, stored: d };
      }
    }
    if (found) {
      this.from = found.stored.key;
      this.adopted = found.stored.name;
      this.pending = { ...found.changes };
      this.base = found.stored.base || {};
      this.halted = found.conflict;
      if (found.conflict) this.version = found.stored.version || 1;
    }
    this.latest = { current: { ...note, ...this.pending } };
    this.snap = {
      draft: this.latest.current, state: found ? (found.conflict ? "conflict" : "dirty") : "saved", error: "", savedAt: null,
      recovered: Boolean(found && !found.conflict), theirs: found?.conflict ? note : null,
    };
  }

  set(patch) { this.snap = { ...this.snap, ...patch }; this.hosts.forEach((h) => h.update()); }

  /** Oturumu başka hesap açtı: metin onun adına gönderilmez, taslak sahibini bekler. */
  get foreign() { return this.user !== currentUser(); }

  get idle() { return !keysOf(this.pending).length && !this.flying && !this.queued && !this.halted; }

  attach(host) {
    window.clearTimeout(this.drop);
    this.hosts.add(host);
    if (keysOf(this.pending).length && !this.halted && !this.flying && !this.timer) this.later(400);
    return () => {
      this.hosts.delete(host);
      if (this.hosts.size) return;
      // Kapanırken bekleyen kayıt gönderilir; gitmezse taslak bu cihazda ve oturumda kalır.
      if (keysOf(this.pending).length) this.keep(true);
      this.flush();
      this.rest();
    };
  }

  stop() {
    if (keysOf(this.pending).length || this.flying || this.queued) this.keep(true);
    [this.timer, this.store, this.drop].forEach((t) => window.clearTimeout(t));
    this.timer = null;
  }

  rest() {
    window.clearTimeout(this.drop);
    if (!this.hosts.size && this.idle) this.drop = window.setTimeout(() => { if (!this.hosts.size && this.idle && sessions.get(String(this.id)) === this) sessions.delete(String(this.id)); }, IDLE_MS);
  }

  /**
   * Listeden gelen not. Metin yalnız daha yeni sürümde ve bekleyen değişiklik yokken alınır.
   * Etiket, renk, sabitleme gibi sürümsüz alanlar bekleyenlerde değilse her zaman alınır; geç
   * gelen eski yanıt updatedAt'ten, aynı saniyedekiler kaydımızdan önceki değerden anlaşılır.
   */
  adopt(note) {
    const v = Number(note.version || 1);
    if (this.idle && v > this.version) {
      this.version = v;
      this.server = { ...note };
      this.was = {};
      this.latest.current = { ...note };
      this.set({ draft: this.latest.current, state: "saved", error: "" });
      return;
    }
    const age = this.age(note);
    if (v < this.version || age < 0) return;
    const busy = { ...(this.queued || {}), ...(this.flying || {}), ...this.pending };
    const news = pickKeys(note, (k, x) => !CONTENT.includes(k) && k !== "version" && !(k in busy) && !same(x, this.latest.current[k], k) && !(age === 0 && k in this.was && same(x, this.was[k], k)));
    if (!keysOf(news).length) return;
    if (age > 0) this.was = {};
    this.server = { ...this.server, ...news };
    this.latest.current = { ...this.latest.current, ...news };
    this.set({ draft: this.latest.current });
  }

  age(note) { const n = Date.parse(note.updatedAt) - Date.parse(this.server.updatedAt); return Number.isNaN(n) ? 0 : n; }

  /* Yazarken en çok 200 ms'de bir yazılır (ertelenmez): düzenleyici çökse de son yazılanlar bu cihazda durur. */
  keep(now) {
    const run = () => {
      window.clearTimeout(this.store);
      this.store = null;
      const changes = { ...(this.queued || {}), ...(this.flying || {}), ...this.pending };
      const ok = writeDraft(this.id, changes, this.version, { key: this.key, user: this.user, base: pickKeys(this.base, (k) => k in changes) });
      // Devralınan taslak ancak yenisi yazıldıktan sonra silinir.
      if (ok && this.adopted) { dropDraft(this.adopted); this.adopted = null; }
    };
    if (now) run(); else if (!this.store) this.store = window.setTimeout(run, 200);
  }

  later(ms) { window.clearTimeout(this.timer); this.timer = window.setTimeout(() => { this.timer = null; this.flush(); }, ms); }

  change(patch) {
    if (this.readOnly) return;
    this.latest.current = { ...this.latest.current, ...patch };
    const keys = keysOf(patch).filter((k) => EDITABLE.includes(k));
    keys.forEach((k) => { if (!(k in this.base)) this.base[k] = this.server[k] ?? null; this.pending[k] = patch[k]; });
    this.set({ draft: this.latest.current, ...(keys.length && !this.halted ? { state: "dirty" } : {}) });
    if (!keys.length) return;
    this.keep();
    if (!this.halted) this.later(800);
  }

  /** Sunucunun aldığı değişiklikler: sürüm ilerler, taslaktan düşer. */
  accept(changes, item) {
    if (item?.version && item.version > this.version) this.version = item.version;
    if (item?.id != null) this.target = item.id;
    this.was = Object.fromEntries(keysOf(changes).filter((k) => !CONTENT.includes(k)).map((k) => [k, this.server[k] ?? null]));
    this.server = { ...this.server, ...changes, ...(item || {}) };
    keysOf(this.base).forEach((k) => { if (k in this.pending) this.base[k] = this.server[k] ?? null; else delete this.base[k]; });
  }

  async flush({ force = false } = {}) {
    window.clearTimeout(this.timer);
    this.timer = null;
    if (this.readOnly || !keysOf(this.pending).length || (this.halted && !force)) return false;
    if (this.foreign) { this.keep(true); this.set({ state: "error", error: "Oturum değişti; bu yazı kaydedilmedi." }); return false; }
    if (this.flying) { this.again = true; return false; } // süren istek bitince gönderilir
    if (bodyTooLong(this.pending.body)) { this.keep(true); this.set({ state: "error" }); return false; }
    if (force) { this.halted = false; this.blind = !this.snap.theirs; } // güncel sürüm bilinmiyorsa sürümsüz gönderilir
    const changes = { ...(this.queued || {}), ...this.pending };
    this.pending = {};
    this.flying = changes;
    this.set({ state: "saving" });
    let res;
    try { res = await this.calls.send(changes, { version: this.version, force: Boolean(this.blind), id: this.target, draft: { key: this.key, from: this.from } }); } catch (err) { res = { ok: false, message: err?.message }; }
    if (!res) res = { ok: false };
    this.flying = null;
    const again = this.again;
    this.again = false;
    let done = false;
    if (res.ok && res.queued) {
      this.queued = changes;
      this.blind = false;
      this.keep(true);
      this.set({ error: "", theirs: null, savedAt: new Date(), recovered: false, ...(keysOf(this.pending).length ? {} : { state: "queued" }) });
      done = true;
    } else if (res.ok) {
      this.queued = null;
      this.finish(changes, res.item);
      done = true;
    } else {
      this.queued = null;
      this.pending = { ...changes, ...this.pending };
      this.fail(res);
    }
    if (keysOf(this.pending).length && !this.halted && !this.timer && !this.failedAlone) this.later(again ? 0 : 800);
    this.failedAlone = false; // düzenleyici kapalıyken durmadan denenmez; açılınca ya da bağlantı gelince denenir
    this.rest();
    return done;
  }

  finish(changes, item) {
    this.halted = false;
    this.blind = false;
    this.accept(changes, item);
    this.keep(true);
    this.set({ error: "", theirs: null, savedAt: new Date(), ...(keysOf(this.pending).length ? {} : { state: "saved", recovered: false }) });
    this.calls.onSaved?.(item || { ...this.latest.current, updatedAt: new Date().toISOString() });
  }

  fail(res) {
    const theirs = res.theirs || null;
    if (res.conflict && theirs) {
      const left = pickKeys(this.pending, (k, v) => !same(v, theirs[k], k));
      if (!hasContent(left)) {
        // Sunucudaki içerik zaten bizimki (yanıtı kaybolan ya da öteki bölmeden giden kayıt): çakışma yok.
        this.pending = left;
        this.finish({}, theirs);
        if (keysOf(left).length) this.later(0);
        return;
      }
    }
    this.keep(true);
    if (res.conflict) {
      this.halted = true;
      this.set({ theirs, state: "conflict", error: "" });
      this.calls.onConflict?.(theirs);
    } else {
      this.set({ error: res.message || "", state: "error" });
      if (this.hosts.size) this.later(15000); else this.failedAlone = true;
    }
  }

  /** Çevrimdışı kuyruğun sonucu (yalnız masaüstü): { notes, ids, pending }. */
  settle(result) {
    if (result?.ids?.[this.id]) this.target = result.ids[this.id];
    if (this.foreign || this.flying) return; // süren isteğin kendi yanıtı gelecek
    if (!this.queued) {
      // Uygulama kapanmadan önceki oturumun kaydı gitti: üstüne yazdığımız sürüm artık o.
      const old = this.from && !this.halted ? (result?.notes || []).filter((n) => n.ok && n.item && n.draft?.key === this.from).pop() : null;
      if (old && String(old.item.id) === String(this.target)) this.accept({}, old.item);
      return;
    }
    const mine = (result?.notes || []).filter((n) => n.draft?.key === this.key).pop();
    if (!mine) {
      if (result?.pending !== 0) return;
      // Kuyrukta da sonuçlarda da yok (ör. kuyruk temizlendi): yeniden gönderilir.
      this.pending = { ...this.queued, ...this.pending };
      this.queued = null;
      this.later(0);
      return;
    }
    const changes = this.queued;
    this.queued = null;
    if (mine.ok) this.finish(changes, mine.item);
    else {
      this.pending = { ...changes, ...this.pending };
      this.fail({ conflict: mine.error?.status === 409, theirs: mine.error?.details?.[0] || null, message: mine.error?.message });
    }
    this.failedAlone = false;
    if (mine.ok && keysOf(this.pending).length) this.later(0);
    this.rest();
  }

  /** Çakışma: "both" benim metnim ayrı not olur, güncel hâl açılır · "mine" benimki kaydedilir. */
  async resolve(how) {
    const { theirs } = this.snap;
    const { createCopy } = this.calls;
    const mine = this.latest.current;
    if (this.foreign) { this.keep(true); this.set({ error: "Oturum değişti; bu yazı kaydedilmedi." }); return null; }
    if (bodyTooLong(mine.body)) { this.keep(true); this.set({ error: "Metniniz tek nota sığmayacak kadar uzun. Bir bölümünü yeni sayfaya taşıyıp yeniden deneyin." }); return null; }
    if (how === "both") {
      const res = await createCopy({ kind: mine.kind || "text", title: `${(mine.title || "Başlıksız not").slice(0, 170)} (benim yazdıklarım)`, body: mine.body || "", checklist: mine.checklist || [], tags: mine.tags || [], emoji: mine.emoji || null });
      if (!res?.ok) { this.set({ error: res?.message || "Kopya oluşturulamadı." }); return null; }
      if (CONTENT.some((k) => !same(mine[k], this.latest.current[k], k))) { this.set({ error: "Kopyalanırken yazmaya devam ettiniz; son yazdıklarınız kopyada yok. Yeniden \"İkisini de sakla\" deyin." }); return { copy: res.item }; }
      this.pending = {};
      this.base = {};
      this.halted = false;
      this.keep(true);
      if (theirs) {
        this.version = theirs.version || this.version;
        this.server = { ...theirs };
        this.latest.current = { ...theirs };
        this.calls.onSaved?.(theirs);
      }
      this.set({ draft: this.latest.current, theirs: null, state: "saved", error: "", recovered: false });
      this.rest();
      return { copy: res.item, reload: !theirs };
    }
    // Aynı kişinin öteki sekmesinde yazılan sürüm geçmişine girmeyebilir: kopyası saklanır.
    if (theirs && !theirs.updated_by_name && !same(theirs.body, mine.body) && String(theirs.body || "").trim()) {
      const res = await createCopy({ kind: theirs.kind || "text", title: `${(theirs.title || "Başlıksız not").slice(0, 170)} (diğer sürüm)`, body: theirs.body || "", checklist: theirs.checklist || [], tags: theirs.tags || [] });
      if (!res?.ok) { this.set({ error: res?.message || "Diğer sürümün kopyası oluşturulamadı; kayıt yapılmadı." }); return null; }
    }
    // Gördüğümüz sürümün üstüne yazılır; o arada yine değiştiyse yeniden sorulur.
    if (theirs?.version) this.version = theirs.version;
    await this.flush({ force: true });
    return {};
  }
}

const sessionFor = (note, readOnly) => {
  const id = String(note.id);
  let s = sessions.get(id);
  if (s?.foreign) { s.stop(); sessions.delete(id); s = null; }
  if (!s || (s.readOnly !== readOnly && s.idle)) { s = new NoteSession(note, readOnly); sessions.set(id, s); } else if (!s.hosts.size) s.adopt(note);
  return s;
};
/** Masaüstünde kuyruk eşitlenince çağrılır (api.js onSyncDone sonucu). */
export const settleQueued = (result) => [...sessions.values()].forEach((s) => s.settle(result));
/** Hesap değişince (ve sınamada uygulama yeniden açılmış gibi) bellekteki oturumlar unutulur; yazılanlar taslakta kalır. */
export const forgetSessions = () => { sessions.forEach((s) => s.stop()); sessions.clear(); };
onUserChange(forgetSessions);

// Pencere kapanırken, gizlenirken ve bağlantı gelince açık bütün notlar için.
if (typeof window !== "undefined") {
  const all = (fn) => sessions.forEach((s) => { if (keysOf(s.pending).length || s.flying) fn(s); });
  const leave = (e) => {
    let open = false;
    all((s) => { open = open || Boolean(s.hosts.size || s.flying); s.keep(true); s.flush(); });
    // Masaüstünde sorulmaz: Electron pencereyi sessizce kapatmaz; taslak zaten cihazda.
    if (open && !window.elitlig && e.type === "beforeunload") { e.preventDefault(); e.returnValue = ""; }
  };
  window.addEventListener("beforeunload", leave);
  window.addEventListener("pagehide", leave);
  window.addEventListener("online", () => all((s) => s.flush()));
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") all((s) => { s.keep(true); s.flush(); }); });
}

export function useNoteSave({ note, readOnly = false, send, createCopy, onSaved, onConflict }) {
  const [, update] = useState(0);
  const s = useMemo(() => sessionFor(note, readOnly), [note.id, readOnly]); // eslint-disable-line react-hooks/exhaustive-deps
  // Kapanan düzenleyicinin son işlevleri oturumda kalır: süren kayıt bitince liste yine güncellenir.
  s.calls = { send, createCopy, onSaved, onConflict };
  useEffect(() => { if (sessions.get(String(s.id)) !== s && (s.hosts.size || !sessions.has(String(s.id)))) sessions.set(String(s.id), s); return s.attach({ update: () => update((n) => n + 1) }); }, [s]);
  useEffect(() => { s.adopt(note); }, [s, note]);
  const change = useCallback((patch) => s.change(patch), [s]);
  const flush = useCallback((opts) => s.flush(opts), [s]);
  const resolve = useCallback((how) => s.resolve(how), [s]);
  return { ...s.snap, latest: s.latest, change, flush, resolve };
}

/** Yazarken beklemeden, durunca hesaplanacak değer (kelime sayısı, bağlantılar, başlıklar). */
export function useSettled(value, ms = 350) {
  const [out, setOut] = useState(value);
  useEffect(() => { const t = window.setTimeout(() => setOut(value), ms); return () => window.clearTimeout(t); }, [value, ms]);
  return out;
}
