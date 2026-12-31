// Satış masasının saf mantığı: sonuç tuşları, konuşma ve WhatsApp metinleri,
// vitrin sıralaması, boş saat listesi ve aday içe aktarma. Bu dosya sitede
// (elitlig-client/src/editor_pages/venues/sales) ve masaüstünde
// (elitlig-mac/renderer/src/views/planning/sales) AYNIDIR; birini değiştirince
// diğerine kopyalayın.

const pad = (value) => String(value).padStart(2, "0");
const DAYS = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];
const DAYS_SHORT = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];
const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const isoDay = (iso) => new Date(`${String(iso).slice(0, 10)}T12:00:00`);
const isoOf = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
export const fold = (value) => String(value ?? "").toLocaleLowerCase("tr-TR").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i").trim();
export const timeText = (slot) => `${pad(slot.hour)}:${pad(slot.minute || 0)}`;

/* ===================== sonuçlar ===================== */

/** Görüşme sonuçları; key = klavye tuşu. step: kaydetmeden önce sorulan. */
export const OUTCOMES = [
  { key: "1", outcome: "no_answer", label: "Ulaşılamadı", icon: "missed", tone: "gray" },
  { key: "2", outcome: "busy", label: "Meşgul", icon: "phone", tone: "gray" },
  { key: "3", outcome: "callback", label: "Sonra ara", icon: "clock", tone: "orange", step: "time" },
  { key: "4", outcome: "interested", label: "İlgileniyor", icon: "check", tone: "blue" },
  { key: "5", outcome: "offered", label: "Teklif verildi", icon: "message", tone: "purple", step: "time", optional: true },
  { key: "6", outcome: "booked", label: "Maç ayarlandı", icon: "ball", tone: "green", step: "book" },
  { key: "7", outcome: "declined", label: "İstemiyor", icon: "x", tone: "red", step: "reason" },
  { key: "8", outcome: "wrong_number", label: "Yanlış numara", icon: "alert", tone: "red" },
  { key: "9", outcome: "dnc", label: "Aranmasın", icon: "x", tone: "red", step: "dnc" },
];
export const outcomeLabel = (key) => OUTCOMES.find((item) => item.outcome === key)?.label || "Görüşme";
export const STEPS = [["opening", "Açılış"], ["needs", "İhtiyaç"], ["pitch", "Teklif"], ["objections", "İtiraz"], ["closing", "Kapanış"]];
export const GROUPS = [
  { key: "due", label: "Zamanı gelen", tone: "red" }, { key: "hot", label: "Sıcak", tone: "orange" }, { key: "campaign", label: "Kampanya", tone: "purple" },
  { key: "new", label: "Yeni aday", tone: "blue" }, { key: "team", label: "Takımlar", tone: "teal" }, { key: "later", label: "Bugün ileride", tone: "gray" },
];
export const groupTone = (key) => GROUPS.find((item) => item.key === key)?.tone || "gray";
export const STATUS_TONES = { new: "blue", calling: "gray", interested: "orange", offered: "purple", won: "green", lost: "red", dnc: "red" };
export const personKey = (item) => (item ? `${item.kind}:${item.id}` : "");

/** Kaydettikten ya da atladıktan sonra sıradaki kişi; ileri saatli ve başkasının aradığı kendiliğinden gelmez. */
export function nextPerson(queue = [], currentKey = "", skipped = []) {
  const usable = queue.filter((item) => personKey(item) !== currentKey && item.group !== "later" && !item.claimed_by);
  return usable.find((item) => !skipped.includes(personKey(item))) || usable[0] || null;
}
/** Yazı alanındayken ve pencere/menü açıkken kısayol çalışmaz. */
export const keyAllowed = (event, dialogOpen) => !event.ctrlKey && !event.metaKey && !event.altKey && !event.repeat && !dialogOpen && !event.target?.closest?.("input, textarea, select, [contenteditable='true']");

/* ===================== telefon ===================== */

const digits = (phone) => { let value = String(phone || "").replace(/\D/g, "").replace(/^00/, ""); if (value.length === 11 && value.startsWith("0")) value = value.slice(1); if (value.length === 10) value = `90${value}`; return value.length >= 11 ? value : ""; };
export const telLink = (phone) => (digits(phone) ? `tel:+${digits(phone)}` : "");
export const whatsappLink = (phone, text = "") => (digits(phone) ? `https://wa.me/${digits(phone)}${text ? `?text=${encodeURIComponent(text)}` : ""}` : "");

/* ===================== metinler ===================== */

export const TEXT_FIELDS = [["{takim}", "takım adı"], ["{yetkili}", "aranan kişi"], ["{temsilci}", "sizin adınız"], ["{saat}", "seçilen gün ve saat"], ["{saha}", "seçilen saha"], ["{ucret}", "maç ücreti"]];
export const dayLong = (iso) => { const date = isoDay(iso); return `${date.getDate()} ${MONTHS[date.getMonth()]} ${DAYS[date.getDay()]}`; };
export const dayCompact = (iso) => { const date = isoDay(iso); return `${date.getDate()} ${MONTHS[date.getMonth()].slice(0, 3)} ${DAYS_SHORT[date.getDay()]}`; };
/**
 * Saat takvimde ertesi güne mi düşüyor? Sahanın açılışını bilen sunucu söyler
 * (starts_at, yoksa label); ikisi de yoksa 06:00'dan küçük saat gecedir.
 */
export function isNight(slot) {
  if (!slot?.date || slot.hour === null || slot.hour === undefined) return false;
  const start = slot.starts_at ? new Date(slot.starts_at).getTime() : NaN;
  if (!Number.isNaN(start)) return new Date(start + 3 * 3600000).toISOString().slice(0, 10) > String(slot.date).slice(0, 10);
  if (/ gecesi /.test(slot.label || "")) return true;
  if (/^\d\d\.\d\d /.test(slot.label || "")) return false;
  return Number(slot.hour) < 6;
}
export const nextDay = (iso) => { const date = isoDay(iso); date.setDate(date.getDate() + 1); return `${date.getDate()} ${MONTHS[date.getMonth()]}`; };
/** "2 Ocak Cumartesi 20:00" ya da "1 Ocak Cuma gecesi 01:00 (2 Ocak)" */
export const slotTitle = (slot) => (isNight(slot) ? `${dayLong(slot.date)} gecesi ${timeText(slot)} (${nextDay(slot.date)})` : `${dayLong(slot.date)} ${timeText(slot)}`);
export const slotCompact = (slot) => `${dayCompact(slot.date)}${isNight(slot) ? " gecesi" : ""} ${timeText(slot)}`;
export const feeText = (fee) => (fee === null || fee === undefined ? "" : `${new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 }).format(Number(fee))} TL`);
const EMPTY_TEXT = { takim: "[takım]", temsilci: "[adınız]", saat: "[saat]", saha: "[saha]", ucret: "[ücret]" };
/** Yer tutucuları doldurur. Bilinmeyen yetkili cümleden çıkar, diğer eksikler köşeli ayraçla görünür. */
export function fillSales(text, { person = null, slot = null, me = "" } = {}) {
  const vars = { takim: person?.name || "", yetkili: String(person?.contact_name || "").trim().split(/\s+/)[0] || "", temsilci: me, saat: slot ? slotTitle(slot) : "", saha: slot?.venue_name || "", ucret: feeText(slot?.fee) };
  const cleaned = vars.yetkili ? String(text || "") : String(text || "").replace(/\s*\{yetkili\}/g, "");
  return cleaned.replace(/\{(\w+)\}/g, (all, key) => (key in vars ? vars[key] || EMPTY_TEXT[key] || "" : all));
}
/** Metinde hâlâ boş kalan bilgiler ("[ücret]" gibi). */
export const missingIn = (text) => [...new Set(String(text || "").match(/\[(takım|adınız|saat|saha|ücret)\]/g) || [])];

/* ===================== vitrin ===================== */

export const slotKeyOf = (slot) => slot?.key || (slot ? `${slot.venue_id}:${slot.date}:${slot.hour}:${slot.minute || 0}` : "");
export const slotBody = (slot) => ({ venue_id: slot.venue_id, date: slot.date, hour: slot.hour, minute: slot.minute || 0 });
/** Sıralama saati: gece yarısını geçen saat akşamın devamıdır, 23:00'ten sonra gelir. */
export const slotOrder = (slot) => Number(slot.hour) + (isNight(slot) ? 24 : 0);
/** İki saat arasındaki fark (gece yarısı üzerinden). */
const hourGap = (a, b) => { const gap = Math.abs(Number(a) - Number(b)); return Math.min(gap, 24 - gap); };
/** range: "" hepsi | today | tomorrow | weekend | 1-7 (gün) */
export function filterSlots(items = [], { district = "", venue = "", range = "" } = {}, now = new Date()) {
  const today = isoOf(now);
  const tomorrow = isoOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  return items.filter((slot) => (!district || slot.district === district) && (!venue || String(slot.venue_id) === String(venue))
    && (!range || (range === "today" ? slot.date <= today : range === "tomorrow" ? slot.date === tomorrow : range === "weekend" ? slot.day >= 6 : String(slot.day) === String(range))));
}
/** Kişinin söylediği gün/saate uyuyor mu? Tercih yoksa null. */
export function fitsWish(slot, preferred = []) {
  if (!preferred?.length) return null;
  return preferred.some((item) => (!item.day || Number(item.day) === slot.day) && (item.hour === null || item.hour === undefined || hourGap(slot.hour, item.hour) <= 1));
}
/** Vitrin: rakip bekleyenler tek tek; boş saatler gün → saha → saat. */
export function groupInventory(items = [], preferred = []) {
  const byWish = (a, b) => Number(Boolean(fitsWish(b, preferred))) - Number(Boolean(fitsWish(a, preferred)));
  const half = items.filter((slot) => slot.status === "half").sort((a, b) => byWish(a, b) || b.priority - a.priority);
  const days = new Map();
  items.filter((slot) => slot.status !== "half").sort((a, b) => a.date.localeCompare(b.date) || slotOrder(a) - slotOrder(b) || a.minute - b.minute).forEach((slot) => {
    if (!days.has(slot.date)) days.set(slot.date, new Map());
    const venues = days.get(slot.date);
    if (!venues.has(slot.venue_id)) venues.set(slot.venue_id, { venue_id: slot.venue_id, venue_name: slot.venue_name, district: slot.district, slots: [] });
    venues.get(slot.venue_id).slots.push(slot);
  });
  return { half, open: [...days.entries()].map(([date, venues]) => ({ date, venues: [...venues.values()] })) };
}
/** Dağıtılacak boş saat listesi. style: "whatsapp" (kalın yazılı) | "plain" (görsele konacak düz metin). */
export function hoursText(items = [], { style = "whatsapp", city = "", signature = "" } = {}) {
  const usable = items.filter((slot) => !slot.hold);
  if (!usable.length) return "";
  const bold = (value) => (style === "whatsapp" ? `*${value}*` : value);
  const days = new Map();
  [...usable].sort((a, b) => a.date.localeCompare(b.date) || a.venue_name.localeCompare(b.venue_name, "tr") || slotOrder(a) - slotOrder(b) || a.minute - b.minute).forEach((slot) => {
    if (!days.has(slot.date)) days.set(slot.date, new Map());
    const title = slot.district && !fold(slot.venue_name).includes(fold(slot.district)) ? `${slot.venue_name} (${slot.district})` : slot.venue_name;
    const venues = days.get(slot.date);
    venues.set(title, [...(venues.get(title) || []), slot]);
  });
  const half = usable.some((slot) => slot.status === "half");
  const lines = [bold(style === "whatsapp" ? `${city ? `${city} ` : ""}boş maç saatleri` : `${city ? `${city} ` : ""}boş maç saatleri`.toLocaleUpperCase("tr-TR")), ""];
  days.forEach((venues, date) => {
    lines.push(bold(dayLong(date)));
    venues.forEach((slots, title) => lines.push(`${title}: ${slots.map((slot) => `${timeText(slot)}${isNight(slot) ? ` (gece, ${nextDay(slot.date)})` : ""}${slot.status === "half" ? " (rakip hazır)" : ""}`).join(", ")}`));
    lines.push("");
  });
  if (style === "whatsapp") lines.push(half ? "Rakip hazır yazan saatlerde maç hemen kesinleşir. Yer ayırtmak için bu mesajı yanıtlayın." : "Yer ayırtmak için bu mesajı yanıtlayın.");
  if (signature) lines.push(signature);
  return lines.join("\n").replace(/^./, (char) => char.toLocaleUpperCase("tr-TR")).replace(/^\*(.)/, (all, char) => `*${char.toLocaleUpperCase("tr-TR")}`).trim();
}
export const holdLeft = (hold, now = Date.now()) => Math.max(0, Math.ceil((new Date(hold.expires_at).getTime() - now) / 60000));

/* ===================== içe aktarma ===================== */

export const IMPORT_FIELDS = [["team_name", "Takım adı"], ["phone", "Telefon"], ["contact_name", "Yetkili"], ["district", "İlçe"], ["preferred", "Gün / saat"], ["level", "Seviye"], ["source", "Kaynak"], ["note", "Not"]];
const HEADS = {
  team_name: ["takim adi", "takim", "team", "takimi", "takim ismi"], phone: ["telefon", "tel", "gsm", "cep", "cep telefonu", "phone", "numara", "telefon numarasi", "whatsapp", "iletisim"],
  contact_name: ["yetkili", "ad soyad", "isim", "adi soyadi", "kaptan", "sorumlu", "kisi", "name", "ad"], district: ["ilce", "semt", "bolge"], preferred: ["gun", "saat", "gun / saat", "gun saat", "tercih", "uygun saat", "musait"],
  level: ["seviye", "duzey"], source: ["kaynak", "nereden"], note: ["not", "aciklama", "notlar"],
};
const isPhone = (value) => /^(90|0)?5\d{9}$/.test(String(value || "").replace(/\D/g, "").replace(/^00/, ""));
/** Yapıştırılan metin → satırlar. Excel (sekme), noktalı virgül, virgül ya da "Takım 0532…" biçimi. */
export function parsePaste(text) {
  const lines = String(text || "").replace(/\r/g, "").split("\n").filter((line) => line.trim());
  if (!lines.length) return [];
  const mark = ["\t", ";", ","].find((item) => lines.filter((line) => line.includes(item)).length >= Math.ceil(lines.length / 2));
  if (mark) return lines.map((line) => line.split(mark).map((cell) => cell.trim().replace(/^"(.*)"$/, "$1")));
  // Ayraç yoksa telefon satırdan ayrılır, kalan takım adıdır.
  return lines.map((line) => { const found = line.match(/(\+?\d[\d\s().-]{8,}\d)/); return found ? [line.replace(found[0], " ").replace(/[-–:|]\s*$/, "").replace(/^\s*[-–:|]/, "").replace(/\s+/g, " ").trim(), found[0].trim()] : [line.trim()]; });
}
/** İlk satır başlık mı ve hangi sütun neye karşılık geliyor? */
export function guessMapping(rows = []) {
  const width = Math.max(0, ...rows.slice(0, 50).map((row) => row.length));
  const first = (rows[0] || []).map(fold);
  const mapping = Array(width).fill("");
  const used = new Set();
  const put = (index, field) => { if (index >= 0 && field && !mapping[index] && !used.has(field)) { mapping[index] = field; used.add(field); } };
  const exact = (cell) => Object.entries(HEADS).find(([, names]) => names.includes(cell))?.[0];
  const near = (cell) => Object.entries(HEADS).find(([, names]) => names.some((name) => name.length > 3 && cell.startsWith(name)))?.[0];
  const header = first.some((cell) => exact(cell) || near(cell)) && !(rows[0] || []).some(isPhone);
  if (header) { first.forEach((cell, index) => put(index, exact(cell))); first.forEach((cell, index) => put(index, near(cell))); }
  const body = rows.slice(header ? 1 : 0, 30);
  const phoneCol = Array.from({ length: width }, (_, index) => body.filter((row) => isPhone(row[index])).length);
  if (!used.has("phone") && Math.max(0, ...phoneCol) > 0) { const index = phoneCol.indexOf(Math.max(...phoneCol)); mapping[index] = ""; put(index, "phone"); }
  if (!used.has("team_name")) put(mapping.findIndex((field, index) => !field && body.some((row) => row[index])), "team_name");
  if (!header && !used.has("contact_name")) put(mapping.findIndex((field, index) => !field && body.some((row) => /^[^\d]+$/.test(row[index] || ""))), "contact_name");
  return { header, mapping };
}
export function buildRows(rows = [], { header = false, mapping = [] } = {}) {
  return rows.slice(header ? 1 : 0).filter((row) => row.some((cell) => String(cell ?? "").trim())).map((row) => {
    const out = {};
    mapping.forEach((field, index) => { const value = String(row[index] ?? "").trim(); if (field && value) out[field] = out[field] ? `${out[field]} ${value}` : value; });
    return out;
  });
}
/** Tercih metni: "Salı 21:00, Cumartesi" */
const WEEK = ["", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
export const preferredText = (preferred = []) => (preferred || []).map((item) => [WEEK[item.day] || "", item.hour === null || item.hour === undefined ? "" : `${pad(item.hour)}:00`].filter(Boolean).join(" ")).filter(Boolean).join(", ");
export const newClientId = () => (window.crypto?.randomUUID ? window.crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (char) => (Number(char) ^ (Math.random() * 16 >> (Number(char) / 4))).toString(16)));
export const share = (part, whole) => (whole ? Math.min(100, Math.round((part / whole) * 100)) : 0);

/* ---------- fikstür: lig + sezon ---------- */
export const leaguesOf = (items) => [...new Map((items || []).map((item) => [String(item.league_id), { id: String(item.league_id), name: item.league_name }])).values()];
export const seasonsOf = (items, leagueId) => (items || []).filter((item) => String(item.league_id) === String(leagueId)).map((item) => ({ id: String(item.season_id), name: item.season_name }));
/** Lig seçilince: tek sezonu varsa o da seçilir, çoksa görevli seçer. */
export function pickLeague(items, leagueId) {
  const seasons = seasonsOf(items, leagueId);
  return { league_id: String(leagueId || ""), season_id: leagueId && seasons.length === 1 ? seasons[0].id : "" };
}
export const fixtureBody = (value) => ({ league_id: Number(value.league_id), season_id: Number(value.season_id) });
