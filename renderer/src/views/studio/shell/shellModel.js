// Yayın Stüdyosu · YENİ DÜZEN modeli (saf; localStorage "studio.shell.v1").
//
// Ekranın iskeleti sabittir (üst çubuk · ekranlar · sahneler · skor bandı · hızlı düğmeler ·
// sağ simgeler). Kullanıcının seçtiği yalnız şunlardır:
//   L, R   solda / sağda açık duran paneller (yan başına en çok 2; boyları kendiliğinden bölünür)
//   w      sağ yanın genişliği (s dar · m normal · l geniş)
//   q      hızlı düğmeler (sıralı anahtarlar; "mk:<makro>" ve "sc:<sahne>" da olur)
//   pv     "Sıradaki" ekranı açık mı (kapalıysa sahneye tık doğrudan yayına verir)
//   band   skor bandı açık mı
//   b      skor bandındaki düğmeler (sıralı; iki takımda aynı)
export const SHELL_KEY = "studio.shell.v1";
export const MAX_PER_SIDE = 2;
export const MAX_QUICK = 18;
export const WIDTHS = [["s", "Dar"], ["m", "Normal"], ["l", "Geniş"]];

/** Paneller (sağ simge sırası). full: "Tümünü aç" bölümleri (Kontrol merkezi anahtarları). */
export const PANELS = [
  { key: "maclar", label: "Maç", icon: "board", hint: "Olaylar, kadro, maç seçimi, maç sonu", full: ["yonetimMaclar", "yonetimReji", "yonetimKadro", "yonetimMacsonu", "yonetimTakimlar", "olaylar", "ozet", "ozetKontrol"] },
  { key: "tekrar", label: "Tekrar", icon: "repeat", hint: "Goller ve anlar, açılar, ağır çekim", full: ["tekrar", "yukleme"] },
  { key: "ses", label: "Ses", icon: "volume", hint: "Mikrofon, müzik, yayına giden sesler", full: ["ses", "muzikCalar", "golMuzigi"] },
  { key: "grafik", label: "Grafik", icon: "trophy", hint: "Skorbord, grafik paketi, bildirimler, altyazı", full: ["ayar:paketler", "ayar:altyazi"] },
  { key: "bilgi", label: "İçerik", icon: "sparkles", hint: "Oyuncu, takım ve lig kartları (interaktif içerik)", full: [] },
  { key: "sponsor", label: "Sponsor", icon: "handshake", hint: "Sponsor görsel ve videoları, otomatik yayın", full: ["ayar:sponsor"] },
  { key: "kaynak", label: "Kamera", icon: "camera", hint: "Kamera, telefon, ekran, görsel, video", full: ["kaynaklar", "sahne"] },
  { key: "roportaj", label: "Röportaj", icon: "mic", hint: "Konuk bandı, kayıt, yükleme", full: ["roportaj", "roportajKontrol"] },
  { key: "led", label: "LED", icon: "monitor", hint: "Saha ekranına giden görüntü", full: ["led"] },
  { key: "yayin", label: "Yayın", icon: "broadcast", hint: "YouTube, kalite, kayıt, bölümler", full: ["yayin", "bolumler"] },
];
const PANEL_KEYS = PANELS.map((p) => p.key);
/** Panorama ekranının panelleri (aynı kabuk; full: panorama/PanoramaStudio.jsx gövdeleri). */
export const PANO_SHELL_KEY = "studio.pano.shell.v1";
export const PANO_PANELS = [
  { key: "p_icerik", label: "İçerik", icon: "sparkles", hint: "Yayına ver, akışa ekle", full: ["kartlar", "icerik", "veri"] },
  { key: "p_yazi", label: "Yazılar", icon: "type", hint: "Alt yazı, tam ekran, bant", full: ["grafikler"] },
  { key: "p_tema", label: "Görünüm", icon: "palette", hint: "Yayının teması", full: ["tema", "hazir"] },
  { key: "p_medya", label: "Medya", icon: "image", hint: "Görsel ve video", full: ["medya"] },
  { key: "p_kamera", label: "Kamera", icon: "camera", hint: "Görüntü kaynakları", full: ["kaynaklar", "sahneler", "multiview"] },
  { key: "p_ses", label: "Ses", icon: "mic", hint: "Mikrofon ve müzik", full: ["ses", "muzik"] },
  { key: "p_led", label: "LED", icon: "monitor", hint: "Saha ekranı", full: ["led"] },
  { key: "p_yayin", label: "Yayın", icon: "broadcast", hint: "Hedef, kalite, kayıt", full: ["yayin"] },
];
const PANO_KEYS = PANO_PANELS.map((p) => p.key);
const PANO_DEFAULT = { L: [], R: ["p_icerik"], w: "m", pv: true, band: true };
export const panoPanelForSection = (key) => PANO_PANELS.find((p) => p.full.includes(key))?.key || null;
export const panelDef = (key) => PANELS.find((p) => p.key === key) || PANO_PANELS.find((p) => p.key === key) || null;

/** Eski panel / Kontrol merkezi anahtarı hangi yan panelin işi. */
export function panelForSection(section) {
  const s = String(section || "").replace(/^ayar:(skorbord|marka)$/, "ayar:paketler");
  if (s === "yonetim") return "maclar";
  return PANELS.find((p) => p.key === s || p.full.includes(s))?.key || null;
}

/** Hızlı düğmeler. hk: varsa klavye kısayolu eylemi (settings.hotkeys). */
export const QUICK = [
  { key: "songol", label: "Son golü göster", icon: "repeat", hk: "replay" },
  { key: "an", label: "Önemli an", icon: "star", hk: "moment" },
  { key: "var", label: "VAR", icon: "target", hk: "var" },
  { key: "mik", label: "Mikrofon", icon: "mic", hk: "mic" },
  { key: "sus", label: "5 sn sessiz", icon: "volumeX" },
  { key: "spon", label: "Sponsor göster", icon: "handshake" },
  { key: "alt", label: "Altyazı", icon: "type", hk: "subtitle" },
  { key: "bol", label: "Bölüm ekle", icon: "flag", hk: "chapter" },
  { key: "muz", label: "Gol müziği", icon: "music", hk: "goalMusic" },
  { key: "siy", label: "Siyah ekran", icon: "moon" },
  { key: "sko", label: "Skorbord", icon: "trophy" },
  { key: "olay", label: "Olay gir", icon: "pencil", hk: "event" },
  { key: "sonsahne", label: "Son sahneye dön", icon: "undo", hk: "lastScene" },
  { key: "dis", label: "Hoparlörü kapat", icon: "volumeX", hk: "outMute" },
  { key: "roband", label: "Röportaj bandı", icon: "users", hk: "interviewBand" },
  { key: "rokay", label: "Röportaj kaydı", icon: "mic", hk: "interview" },
  { key: "led", label: "LED ekranı", icon: "monitor" },
  { key: "tam", label: "Tam ekran", icon: "overview", hk: "fullscreen" },
  { key: "foto", label: "Ekran görüntüsü", icon: "image" },
  { key: "bas", label: "Başlıyor ekranı", icon: "clock" },
  { key: "dev", label: "Devre arası ekranı", icon: "coffee" },
  { key: "bit", label: "Maç bitti ekranı", icon: "check" },
  // Müzik çalar
  { key: "muzik", label: "Müzik çalar", icon: "music", group: "Müzik" },
  { key: "mcal", label: "Müzik çal", icon: "play", hk: "musicToggle", group: "Müzik" },
  { key: "msonra", label: "Sonraki şarkı", icon: "skip", hk: "musicNext", group: "Müzik" },
  { key: "monce", label: "Önceki şarkı", icon: "skipBack", hk: "musicPrev", group: "Müzik" },
  { key: "mrast", label: "Rastgele şarkı", icon: "arrows", group: "Müzik" },
  { key: "mkis", label: "Müziği kıs", icon: "sliders", group: "Müzik" },
  { key: "mdur", label: "Müziği durdur", icon: "stop", group: "Müzik" },
  // Maç
  { key: "saat", label: "Maç saati", icon: "clock", group: "Maç" },
  { key: "golev", label: "Ev sahibi gol", icon: "ball", hk: "goalHome", group: "Maç" },
  { key: "goldep", label: "Deplasman gol", icon: "ball", hk: "goalAway", group: "Maç" },
  // Ekrandaki içerik
  { key: "kart", label: "Ekrana kart", icon: "sparkles", group: "Ekrana kart" },
  { key: "bpuan", label: "Puan durumu", icon: "list", info: "table", group: "Ekrana kart" },
  { key: "bgol", label: "Gol krallığı", icon: "star", info: "scorers", group: "Ekrana kart" },
  { key: "basist", label: "Asist krallığı", icon: "users", info: "assists", group: "Ekrana kart" },
  { key: "bform", label: "Form tablosu", icon: "activity", info: "form", group: "Ekrana kart" },
  { key: "bmacgol", label: "Maçın golleri", icon: "ball", info: "matchGoals", group: "Ekrana kart" },
  { key: "bkars", label: "Takım karşılaştırma", icon: "columns", info: "compare", group: "Ekrana kart" },
  { key: "bsira", label: "Sıradaki maçlar", icon: "calendar", info: "fixtures", group: "Ekrana kart" },
  { key: "bsonuc", label: "Son sonuçlar", icon: "board", info: "results", group: "Ekrana kart" },
  // Yayın
  { key: "paket", label: "Grafik paketi", icon: "palette", group: "Yayın" },
  { key: "gecis", label: "Geçiş", icon: "swap", group: "Yayın" },
  { key: "sesler", label: "Sesler", icon: "volume", group: "Yayın" },
  { key: "yayina", label: "Yayına al", icon: "broadcast", hk: "transition", group: "Yayın" },
  { key: "yerel", label: "Bilgisayara kayıt", icon: "download", group: "Yayın" },
];
const PANEL_Q = /^pn:(.+)$/;
const QUICK_KEYS = new Set(QUICK.map((q) => q.key));
export const isQuickKey = (k) => QUICK_KEYS.has(k) || /^(mk|sc):.+/.test(String(k)) || PANEL_KEYS.includes(PANEL_Q.exec(String(k))?.[1]);
export const quickDef = (key) => QUICK.find((q) => q.key === key) || null;

/** Skor bandı düğmeleri. code: tek oyunculu olay (sunucunun olay kodu); yoksa kendi penceresi var. */
export const BAND_BUTTONS = [
  { key: "goal", label: "Gol" },
  { key: "card", label: "Kart" },
  { key: "sub", label: "Değişiklik" },
  { key: "pen", label: "Penaltı" },
  { key: "assist", label: "Asist", code: "ASSIST", ask: "Asisti kim yaptı?" },
  { key: "yellow", label: "Sarı kart", code: "YELLOW_CARD", card: "yellow", ask: "Sarı kart kime?" },
  { key: "red", label: "Kırmızı kart", code: "RED_CARD", card: "red", ask: "Kırmızı kart kime?" },
  { key: "save", label: "Kurtarış", code: "SAVE", ask: "Kurtarışı kim yaptı?" },
  { key: "chance", label: "Tehlike", code: "CHANCE_CREATED", ask: "Pozisyonu kim yarattı?" },
  { key: "block", label: "Müdahale", code: "CRITICAL_BLOCK", ask: "Kritik müdahaleyi kim yaptı?" },
  { key: "foul", label: "Faul", code: "FOUL", ask: "Faulü kim yaptı?" },
  { key: "injury", label: "Sakatlık", code: "INJURY", ask: "Kim sakatlandı?" },
  { key: "aerial", label: "Hava topu", code: "AERIAL_WON", ask: "Hava topunu kim kazandı?" },
];
export const BAND_DEFAULT = ["goal", "card", "sub", "pen"];
export const MAX_BAND = 6;
export const bandDef = (key) => BAND_BUTTONS.find((b) => b.key === key) || null;

export const PRESETS = [
  { key: "tek", label: "Tek kişi", hint: "Yayını ve maçı bir kişi yönetiyorsa. Yanda tek panel açık.", L: [], R: ["tekrar"], w: "m", q: ["songol", "an", "var", "mik", "muzik", "sko", "kart", "spon", "alt", "bol"], pv: true, band: true },
  { key: "reji", label: "Tam reji", hint: "Büyük ekranda tekrar ve ses hep açık, solda maç olayları.", L: ["maclar"], R: ["tekrar", "ses"], w: "m", q: ["songol", "an", "var", "sko", "kart", "muzik", "spon", "alt"], pv: true, band: true },
  { key: "yayinci", label: "Yalnız görüntü", hint: "Skoru başkası giriyorsa. Skor bandı kapalı, ekranlar büyük.", L: [], R: ["ses"], w: "s", q: ["songol", "an", "mik", "sus", "spon", "siy"], pv: true, band: false },
  { key: "sade", label: "En sade", hint: "Tek ekran, sahneler ve skor. Dizüstü ve ilk kez kullananlar için.", L: [], R: [], w: "m", q: ["songol", "an", "mik", "spon"], pv: false, band: true },
];

const uniq = (a) => [...new Set(a)];
const bool = (v, d) => (typeof v === "boolean" ? v : d);

/** Bozuk / eski kayıt güvenli hâle gelir. chosen: ilk açılış sorusu yanıtlandı mı. */
export function normalizeShell(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const pano = r.kind === "pano";
  const d = pano ? { ...PANO_DEFAULT, q: [] } : PRESETS[0];
  const keys = pano ? PANO_KEYS : PANEL_KEYS;
  const side = (a, not = []) => uniq((Array.isArray(a) ? a : []).filter((k) => keys.includes(k) && !not.includes(k))).slice(0, MAX_PER_SIDE);
  const L = side(Array.isArray(r.L) ? r.L : d.L);
  return {
    v: 1,
    ...(pano ? { kind: "pano" } : {}),
    chosen: Boolean(r.chosen),
    preset: PRESETS.some((p) => p.key === r.preset) ? r.preset : null,
    L,
    R: side(Array.isArray(r.R) ? r.R : d.R, L),
    w: WIDTHS.some(([k]) => k === r.w) ? r.w : d.w,
    q: uniq((Array.isArray(r.q) ? r.q : d.q).filter(isQuickKey)).slice(0, MAX_QUICK),
    pv: bool(r.pv, d.pv),
    band: bool(r.band, d.band),
    b: uniq((Array.isArray(r.b) ? r.b : BAND_DEFAULT).filter((k) => bandDef(k))).slice(0, MAX_BAND),
  };
}
export function loadShell(storage, kind = null) {
  const base = kind === "pano" ? { kind } : null;
  try { const r = JSON.parse(storage?.getItem(base ? PANO_SHELL_KEY : SHELL_KEY) || "null"); return normalizeShell(base ? { ...r, ...base } : r); } catch { return normalizeShell(base); }
}
export function saveShell(storage, shell) {
  try { storage?.setItem(shell.kind === "pano" ? PANO_SHELL_KEY : SHELL_KEY, JSON.stringify(shell)); return true; } catch { return false; }
}

/** Düzende elle değişiklik: hazır düzen işareti kalkar. */
const edit = (s, patch) => normalizeShell({ ...s, ...patch, preset: null });
export function applyPreset(s, key) {
  const p = PRESETS.find((x) => x.key === key);
  return p ? normalizeShell({ L: p.L, R: p.R, w: p.w, q: p.q, pv: p.pv, band: p.band, b: s.b, preset: p.key, chosen: true }) : s;
}
export const sideOf = (s, key) => (s.L.includes(key) ? "L" : s.R.includes(key) ? "R" : null);
export const removePanel = (s, key) => (sideOf(s, key) ? edit(s, { L: s.L.filter((k) => k !== key), R: s.R.filter((k) => k !== key) }) : s);
/** Paneli yana koy (yer doluysa en alttakinin yerine). index: yandaki sıra. */
export function putPanel(s, key, side = "R", index = null) {
  if (!(s.kind === "pano" ? PANO_KEYS : PANEL_KEYS).includes(key) || !["L", "R"].includes(side)) return s;
  const base = { L: s.L.filter((k) => k !== key), R: s.R.filter((k) => k !== key) };
  const list = base[side].slice(0, base[side].length >= MAX_PER_SIDE ? MAX_PER_SIDE - 1 : MAX_PER_SIDE);
  list.splice(index == null ? list.length : Math.max(0, Math.min(list.length, index)), 0, key);
  return edit(s, { ...base, [side]: list });
}
/** Karta tık (sürüklemeden): boş yere koy; ekrandaysa kaldır. */
export function togglePanel(s, key) {
  if (sideOf(s, key)) return removePanel(s, key);
  return putPanel(s, key, s.R.length < MAX_PER_SIDE ? "R" : s.L.length < MAX_PER_SIDE ? "L" : "R");
}
export const setWidth = (s, w) => edit(s, { w });
export const setFlag = (s, k, v) => edit(s, { [k]: Boolean(v) });
export const addQuick = (s, key) => (s.q.includes(key) ? s : edit(s, { q: [...s.q, key] }));
export const removeQuick = (s, key) => edit(s, { q: s.q.filter((k) => k !== key) });
/** Düğmeyi hedef düğmenin yerine taşı. */
export function moveQuick(s, key, toKey) {
  const from = s.q.indexOf(key), to = s.q.indexOf(toKey);
  if (from < 0 || to < 0 || from === to) return s;
  const q = s.q.filter((k) => k !== key);
  q.splice(to, 0, key);
  return edit(s, { q });
}
export const addBand = (s, key) => (s.b.includes(key) || s.b.length >= MAX_BAND ? s : edit(s, { b: [...s.b, key] }));
export const removeBand = (s, key) => edit(s, { b: s.b.filter((k) => k !== key) });
export function moveBand(s, key, toKey) {
  const from = s.b.indexOf(key), to = s.b.indexOf(toKey);
  if (from < 0 || to < 0 || from === to) return s;
  const b = s.b.filter((k) => k !== key);
  b.splice(to, 0, key);
  return edit(s, { b });
}
/** Hızlı düğme sırası: 9'dan çoksa ya da dar ekranda yazılar sığmıyorsa iki sıra. */
export const quickRows = (n, w = 0) => (n > 9 || (n > 3 && w > 0 && (w + 8) / n < 122) ? 2 : 1);

/* ───────── yayının aşaması ───────── */
export const STAGES = [["haz", "Hazırlık"], ["mac", "Maç"], ["dev", "Devre arası"], ["son", "Maç sonu"]];
/** Maçın durumundan aşama. Yayın / maç başlamadıysa hazırlık. */
export function stageFor({ phase, onAir }) {
  if (phase === "finished") return "son";
  if (phase === "halftime") return "dev";
  if (!phase || phase === "notStarted") return onAir ? "mac" : "haz";
  return "mac";
}

/* ───────── ekran yüksekliği ───────── */
/**
 * Orta sütunda ekranların yüksekliği: genişliğin izin verdiği kadar, ama sahneler, bant ve
 * düğmeler kendi en küçük boylarıyla her zaman sığar.
 */
export function stageHeight({ w, h, pv, focus = false, band, quickRows = 1, edit: ed = false }) {
  if (!w || !h) return 0;
  const gap = 12, head = 28;
  const share = !pv ? 1 : focus ? 0.62 : ed ? 1.8 / 2.8 : 2 / 3;
  // Tekrar / VAR düzenlenirken büyük ekran "Sıradaki"dir; altındaki düğmelerin yeri de eklenir.
  const under = pv && focus ? 100 : 0;
  const natural = ((w - (pv ? gap : 0)) * share * 9) / 16 + head + under;
  const strip = ed ? 74 : 92;
  const rows = strip + (band ? (ed ? 80 : 108) + gap : 0) + quickRows * (ed ? 50 : 54) + (quickRows - 1) * 8 + (ed ? 20 : 0) + gap * 2;
  return Math.round(Math.max(150, Math.min(natural, h - rows)));
}
