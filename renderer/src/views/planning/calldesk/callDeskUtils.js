// Çağrı merkezi arama masasının saf mantığı: sonuç tuşları, geri arama
// zamanları, metin değişkenleri, takım bazında birleşik görüşme satırları,
// süzgeç ve dışa aktarma. Bu dosya sitede ve masaüstünde AYNIDIR
// (elitlig-client/src/editor_pages/venues/calldesk ve
//  elitlig-mac/renderer/src/views/planning/calldesk); birini değiştirince
// diğerine kopyalayın.

const pad = (value) => String(value).padStart(2, "0");
const DAYS = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];
const DAYS_SHORT = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];
const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const DAY_MS = 86400000;
const toDate = (value) => { const date = value instanceof Date ? value : new Date(value); return Number.isNaN(date.getTime()) ? null : date; };
const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const dayDiff = (a, b) => Math.round((startOfDay(a) - startOfDay(b)) / DAY_MS);
const isoDay = (iso) => new Date(`${String(iso).slice(0, 10)}T12:00:00`);
export const lower = (value) => String(value || "").toLocaleLowerCase("tr-TR").trim();
export const hhmm = (hour, minute = 0) => `${pad(hour)}:${pad(minute || 0)}`;

/* ===================== sonuçlar ===================== */

/** Arama masasının altı sonucu; key = klavye tuşu. step: kaydetmeden önce sorulan. */
export const RESULTS = [
  { key: "1", outcome: "interested", label: "Maç istiyor", icon: "check", tone: "green", step: "slots" },
  { key: "2", outcome: "thinking", label: "Düşünüyor", icon: "pause", tone: "amber", step: "time", optional: true },
  { key: "3", outcome: "callback", label: "Geri ara", icon: "clock", tone: "orange", step: "time" },
  { key: "4", outcome: "no_answer", label: "Cevap yok", icon: "missed", tone: "gray" },
  { key: "5", outcome: "messaged", label: "Mesaj attım", icon: "message", tone: "purple" },
  { key: "6", outcome: "declined", label: "İstemiyor", icon: "x", tone: "red", step: "reason", optional: true },
];
/** Yakındaki maçı için aranan takımın sonuçları (maç teyidi). */
export const CONFIRM_RESULTS = [
  { key: "1", confirm: "confirmed", outcome: "confirmed", label: "Geliyor", icon: "check", tone: "green" },
  { key: "4", confirm: "no_answer", outcome: "no_answer", label: "Cevap yok", icon: "missed", tone: "gray" },
  { key: "5", confirm: "messaged", outcome: "messaged", label: "Mesaj attım", icon: "message", tone: "purple" },
  { key: "6", confirm: "cancel", outcome: "declined", label: "Gelmiyor", icon: "x", tone: "red" },
];
/** Maçı biten takımın sonuçları: "nasıldı, haftaya aynı saat olur mu?" */
export const AFTER_RESULTS = [
  { key: "1", outcome: "interested", id: "rebook", rebook: true, label: "Haftaya aynı saat", icon: "check", tone: "green" },
  { key: "2", outcome: "interested", label: "Başka saat", icon: "calendar", tone: "blue", step: "slots" },
  ...RESULTS.filter((item) => ["callback", "no_answer", "messaged", "declined"].includes(item.outcome)),
];
export const RATINGS = [["good", "Memnun", "green"], ["bad", "Sorun yaşadı", "red"]];
export const ratingOf = (key) => { const found = RATINGS.find((item) => item[0] === key); return { label: found?.[1] || "", tone: found?.[2] || "gray" }; };
export const FEE_METHODS = [["nakit", "Nakit"], ["havale", "Havale / EFT"], ["kart", "Kredi kartı"], ["diger", "Diğer"]];
// Nedenler sunucudaki services/callCenter/reasons.js ile aynıdır.
export const DECLINE_REASONS = [["squad", "Kadro eksik"], ["time", "Gün / saat uymadı"], ["price", "Ücret"], ["venue", "Saha uzak / uygun değil"], ["opponent", "Rakip uygun değil"], ["other_league", "Başka yerde oynuyor"], ["break", "Ara verdi"], ["other", "Diğer"]];
export const CANCEL_REASONS = [["squad", "Kadro eksik"], ["time", "Gün / saat uymadı"], ["price", "Ücret"], ["venue", "Saha uygun değil"], ["opponent", "Rakip uygun değil"], ["weather", "Hava"], ["no_reply", "Teyit vermedi"], ["other", "Diğer"]];
export const OUTCOMES = {
  confirmed: { label: "Maça geliyor", tone: "green" },
  interested: { label: "Maç istiyor", tone: "green" }, other_slot: { label: "Başka saat istiyor", tone: "blue" }, will_return: { label: "Geri dönecek", tone: "teal" },
  thinking: { label: "Düşünüyor", tone: "amber" }, callback: { label: "Geri aranacak", tone: "orange" }, no_answer: { label: "Cevap yok", tone: "gray" },
  messaged: { label: "Mesaj atıldı", tone: "purple" }, declined: { label: "İstemiyor", tone: "red" }, note: { label: "Not", tone: "gray" },
};
export const outcomeOf = (value) => OUTCOMES[value] || { label: value || "Görüşme", tone: "gray" };

/** "Geri ara" için hazır zamanlar (geçmişte kalan önerilmez). */
export function callbackPresets(now = new Date()) {
  const at = (days, hour) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour, 0);
  const monday = ((8 - now.getDay()) % 7) || 7;
  return [
    { key: "hour", label: "1 saat sonra", at: new Date(now.getTime() + 3600000) },
    { key: "evening", label: "Bu akşam 19:00", at: at(0, 19) },
    { key: "tomorrow", label: "Yarın 11:00", at: at(1, 11) },
    { key: "tomorrow-evening", label: "Yarın 19:00", at: at(1, 19) },
    ...(monday > 1 ? [{ key: "monday", label: "Pazartesi 11:00", at: at(monday, 11) }] : []),
    { key: "week", label: "Haftaya", at: at(7, 11) },
  ].filter((item) => item.at.getTime() > now.getTime() + 20 * 60000);
}
export const toLocalInput = (value) => { const date = toDate(value); return date ? `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}` : ""; };

/* ===================== zaman yazıları ===================== */

export const clock = (seconds) => { const total = Math.max(0, Math.floor(seconds || 0)); return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`; };
export const durationText = (seconds) => (!seconds ? "" : seconds < 60 ? `${Math.round(seconds)} sn` : `${Math.floor(seconds / 60)} dk${Math.round(seconds % 60) ? ` ${Math.round(seconds % 60)} sn` : ""}`);
export function ago(value, now = new Date()) {
  const date = toDate(value);
  if (!date || !value) return "";
  const minutes = Math.round((now - date) / 60000);
  if (minutes < 1) return "az önce";
  if (minutes < 60) return `${minutes} dk önce`;
  const days = dayDiff(now, date);
  if (days <= 0) return `${Math.round(minutes / 60)} sa önce`;
  if (days === 1) return "dün";
  if (days < 30) return `${days} gün önce`;
  return `${date.getDate()} ${MONTHS[date.getMonth()].slice(0, 3)}${date.getFullYear() === now.getFullYear() ? "" : ` ${date.getFullYear()}`}`;
}
/** Vade: "2 gün gecikti", "Bugün 19:00", "Cum 11:00". */
export function dueText(value, now = new Date()) {
  const date = toDate(value);
  if (!date || !value) return { label: "", late: false };
  const time = hhmm(date.getHours(), date.getMinutes());
  const diff = dayDiff(date, now);
  if (date <= now) return { late: true, label: diff === 0 ? `${time} · gecikti` : diff === -1 ? "Dünden kaldı" : `${-diff} gün gecikti` };
  return { late: false, label: diff === 0 ? `Bugün ${time}` : diff === 1 ? `Yarın ${time}` : diff < 7 ? `${DAYS_SHORT[date.getDay()]} ${time}` : `${date.getDate()} ${MONTHS[date.getMonth()].slice(0, 3)} ${time}` };
}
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
export const dayTitle = (iso) => { const date = isoDay(iso); return `${date.getDate()} ${MONTHS[date.getMonth()]} ${DAYS[date.getDay()]}`; };
export const slotShort = (slot) => { const date = isoDay(slot.date); return `${date.getDate()} ${MONTHS[date.getMonth()].slice(0, 3)} ${DAYS_SHORT[date.getDay()]} ${hhmm(slot.hour, slot.minute)}`; };

/* ===================== kuyruk ===================== */

export const QUEUE_GROUPS = [
  { key: "confirm", label: "Maç teyidi", tone: "red" },
  { key: "overdue", label: "Geciken", tone: "red" },
  { key: "today", label: "Bugün aranacak", tone: "orange" },
  { key: "new", label: "Yeni talep", tone: "purple" },
  { key: "after", label: "Maç sonrası", tone: "teal" },
  { key: "lapsed", label: "Kopan takım", tone: "amber" },
  { key: "list", label: "Listeden", tone: "blue" },
  { key: "waiting", label: "Haber bekleyen", tone: "amber" },
  { key: "stale", label: "Uzun süredir aranmayan", tone: "gray" },
];
export const groupOf = (key) => QUEUE_GROUPS.find((item) => item.key === key) || QUEUE_GROUPS[1];

/** "Cuma 21:00 oynuyordu · 18 gündür yok" */
export const lapsedText = (item) => `${item.usual ? `${WEEKDAYS[item.usual.day]} ${hhmm(item.usual.hour, item.usual.minute)} oynuyordu · ` : ""}${item.days_since} gündür yok`;

/** Takımın neden sırada olduğu (tek kısa cümle). */
export function reasonText(item, now = new Date()) {
  const main = item?.reasons?.[0] || {};
  if (item?.group === "confirm") return `Maç teyidi · ${slotShort(main.match.slot)}`;
  if (item?.group === "overdue" || item?.group === "today") return dueText(item.at, now).label;
  if (item?.group === "new") return `Yeni talep · ${ago(item.at, now)}`;
  if (item?.group === "after") return `Maç sonrası · ${slotShort(main.match.slot)}`;
  if (item?.group === "lapsed") return lapsedText(main);
  if (item?.group === "list") return main.attempts ? `${main.list_name} · ${main.attempts}. denemede ulaşılamadı` : main.list_name || "Listeden";
  if (item?.group === "waiting") return `${Math.max(1, dayDiff(now, toDate(item.at) || now))} gündür haber bekleniyor`;
  return item?.at ? `Son arama ${ago(item.at, now)}` : "Hiç aranmadı";
}

/** Sıradaki takım: atlananlar sona kalır. */
export function nextTeam(items = [], currentId = null, skipped = []) {
  const others = items.filter((item) => item.team_id !== currentId);
  return others.find((item) => !skipped.includes(item.team_id)) || others[0] || null;
}
/** Boş saatler günlere ayrılır; [{ date, title, slots }]. */
export function slotsByDay(slots = []) {
  const map = new Map();
  slots.forEach((slot) => { if (!map.has(slot.date)) map.set(slot.date, []); map.get(slot.date).push(slot); });
  return [...map.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, list]) => ({ date, title: dayTitle(date), slots: list }));
}
export const slotKey = (slot) => `${slot.venue_public_id || slot.venueId}|${slot.date}|${Number(slot.hour)}|${Number(slot.minute || 0)}`;

/* ===================== konuşma metni ve mesajlar ===================== */

export const TEXT_VARS = ["takım", "yetkili", "tarih", "saat", "saha", "ben"];
const VAR_RE = /\{([^{}\n]{1,24})\}/g;
/** Metnin değişkenleri: seçili saat ve takım bilgisinden. */
export function textVars({ teamName = "", contactName = "", slot = null, me = "" } = {}) {
  const first = String(contactName || "").trim().split(/\s+/)[0] || "";
  // Gece yarısını geçen saat yazıldığı günün gecesidir: "1 Ocak Cuma gecesi saat 01:00 (2 Ocak)".
  const night = isNight(slot);
  const day = slot?.date ? `${dayTitle(slot.date)}${night ? " gecesi" : ""}` : "";
  const next = night ? isoDay(slot.date) : null;
  if (next) next.setDate(next.getDate() + 1);
  return {
    takım: teamName, yetkili: first, kişi: first, ben: String(me || "").trim().split(/\s+/)[0] || "",
    tarih: day, gün: day,
    saat: slot?.hour != null ? `${hhmm(slot.hour, slot.minute)}${next ? ` (${next.getDate()} ${MONTHS[next.getMonth()]})` : ""}` : "", saha: slot?.venue_name || slot?.venueName || "",
  };
}
/** Değişkenleri doldurur; bilinmeyen yetkili adı cümleyi bozmadan düşer, diğerleri "…" olur. */
export function fillText(text = "", vars = {}) {
  return String(text).replace(/\s*\{(yetkili|kişi)\}/g, (whole, key) => (vars[key] ? whole.replace(`{${key}}`, vars[key]) : ""))
    .replace(VAR_RE, (whole, key) => { const value = vars[key.trim()]; return value ? String(value) : key.trim() in vars ? "…" : whole; });
}
export const missingVars = (text = "", vars = {}) => [...new Set([...String(text).matchAll(VAR_RE)].map((match) => match[1].trim()))].filter((key) => !vars[key] && key !== "yetkili" && key !== "kişi");
export const messageLink = (waHref, text) => (waHref ? `${waHref}${waHref.includes("?") ? "&" : "?"}text=${encodeURIComponent(text)}` : "");

/* ===================== görüşmeler: takım bazında satırlar ===================== */

export const STATUSES = [
  { key: "callback", label: "Geri aranacak", tone: "orange" },
  { key: "new", label: "Yeni", tone: "purple" },
  { key: "ready", label: "Eşleşmeye hazır", tone: "teal" },
  { key: "candidate", label: "Aday", tone: "amber" },
  { key: "waiting", label: "Haber bekleniyor", tone: "blue" },
  { key: "scheduled", label: "Maç ayarlandı", tone: "green" },
  { key: "declined", label: "Olumsuz", tone: "gray" },
];
export const statusOf = (key) => STATUSES.find((item) => item.key === key) || STATUSES[1];
const statusRank = (key) => { const at = STATUSES.findIndex((item) => item.key === key); return at < 0 ? 99 : at; };

export function taskStatus(task) {
  if (task.status === "done") return task.stage === "matched" ? "scheduled" : "declined";
  if (task.board_status) return task.board_status;
  if (task.stage === "waiting_us" || task.due_at) return "callback";
  if (task.stage === "waiting_them") return "waiting";
  if ((task.options || []).some((option) => option.status === "waiting" && !option.is_past)) return "candidate";
  return "new";
}

const ms = (value) => toDate(value || NaN)?.getTime() || 0;

/**
 * Talepler + liste satırları + görüşmeler → takım başına tek satır.
 * records: takımın bütün kayıtları (en acil önce); last_note: son yazılan not.
 */
export function buildTeamRows({ tasks = [], leads = [], calls = [], cityOf = () => "" } = {}) {
  const rows = new Map();
  const rowFor = (teamId, name) => {
    const key = teamId ? `t${teamId}` : `n${lower(name)}`;
    if (!rows.has(key)) rows.set(key, { key, team_id: teamId ? Number(teamId) : null, team_name: name || "Adsız", city: teamId ? cityOf(teamId) : "", records: [], calls: [] });
    return rows.get(key);
  };
  tasks.forEach((task) => {
    if (task.kind === "personal" || (!task.team_id && !task.team_name)) return;
    rowFor(task.team_id, task.team_name).records.push({
      id: task.task_id, type: "task", status: taskStatus(task), note: task.note || "", due_at: task.status === "open" ? task.due_at || null : null, closed: task.status === "done",
      assigned_to: task.assigned_to || null, assigned_name: task.assigned_name || "", created_at: task.created_at, updated_at: task.updated_at, from_app: Boolean(task.from_app), title: task.title || "", opponent: task.opponent_name || "",
      slots: task.stage === "matched" && task.date ? [{ date: task.date, hour: task.hour, minute: task.minute || 0, venue_name: task.venue_name }] : (task.options || []).filter((option) => option.status === "waiting" && !option.is_past),
    });
  });
  leads.forEach((lead) => rowFor(lead.team_id, lead.team_name).records.push({
    id: lead.id, type: "lead", status: lead.status, note: lead.note || "", due_at: null, closed: ["scheduled", "declined"].includes(lead.status), assigned_to: null, assigned_name: "",
    created_at: lead.created_at, updated_at: lead.updated_at, from_app: false, title: "", opponent: "", slots: (lead.slots || []).map((slot) => ({ ...slot, venue_name: lead.venue_name || "" })),
  }));
  calls.forEach((call) => { const row = rows.get(`t${call.team_id}`) || rowFor(call.team_id, call.team_name); row.calls.push(call); });
  return [...rows.values()].map((row) => {
    const records = [...row.records].sort((a, b) => a.closed - b.closed || (ms(a.due_at) || Infinity) - (ms(b.due_at) || Infinity) || statusRank(a.status) - statusRank(b.status) || ms(b.updated_at) - ms(a.updated_at));
    const list = [...row.calls].sort((a, b) => ms(b.created_at) - ms(a.created_at));
    const main = records[0] || null;
    const last = list.find((call) => call.outcome !== "note") || null;
    const notes = [
      ...list.filter((call) => call.note).map((call) => ({ text: call.note, at: call.created_at, by: call.created_by_name || "" })),
      ...records.filter((record) => record.note).map((record) => ({ text: record.note, at: record.created_at, by: "" })),
    ].sort((a, b) => ms(b.at) - ms(a.at)).filter((note, index, all) => all.findIndex((other) => other.text === note.text) === index);
    const open = records.filter((record) => !record.closed);
    const slots = open.flatMap((record) => record.slots).filter((slot, index, all) => all.findIndex((other) => other.date === slot.date && Number(other.hour) === Number(slot.hour) && other.venue_name === slot.venue_name) === index);
    return {
      ...row, records, calls: list, notes,
      status: main ? main.status : last ? ({ interested: "new", callback: "callback", declined: "declined" }[last.outcome] || "waiting") : "new",
      open: open.length > 0, due_at: open.map((record) => record.due_at).filter(Boolean).sort((a, b) => ms(a) - ms(b))[0] || null,
      assigned_to: open.find((record) => record.assigned_to)?.assigned_to || null, assigned_name: open.find((record) => record.assigned_to)?.assigned_name || "",
      last_call: last, last_note: notes[0] || null, slots: slots.length ? slots : main?.slots || [], from_app: open.some((record) => record.from_app),
      touched: Math.max(ms(last?.created_at), ...records.map((record) => ms(record.updated_at || record.created_at)), 0),
    };
  });
}

export const EMPTY_FILTER = { status: "", assigned: "", query: "", quiet: "", sort: "urgent" };
/** assigned: "" | "me" | "none" | <kullanıcı no>; status: "" = açık olanlar, "all" = hepsi; quiet: en az N gündür aranmayan. */
export function filterTeams(rows = [], filter = EMPTY_FILTER, { me = null, now = new Date() } = {}) {
  const query = lower(filter.query);
  const list = rows.filter((row) => {
    if (!filter.status ? !row.open : filter.status !== "all" && !(row.status === filter.status || row.records.some((record) => !record.closed && record.status === filter.status))) return false;
    if (filter.assigned === "me" && !row.records.some((record) => !record.closed && Number(record.assigned_to) === Number(me))) return false;
    if (filter.assigned === "none" && row.assigned_to) return false;
    if (filter.assigned && !["me", "none"].includes(String(filter.assigned)) && Number(row.assigned_to) !== Number(filter.assigned)) return false;
    if (filter.quiet && row.last_call && (now - toDate(row.last_call.created_at)) / DAY_MS < Number(filter.quiet)) return false;
    if (query && ![row.team_name, row.city, row.assigned_name, ...row.notes.map((note) => note.text)].some((text) => lower(text).includes(query))) return false;
    return true;
  });
  const name = (a, b) => a.team_name.localeCompare(b.team_name, "tr");
  const sorts = {
    urgent: (a, b) => (b.open - a.open) || (ms(a.due_at) || Infinity) - (ms(b.due_at) || Infinity) || statusRank(a.status) - statusRank(b.status) || b.touched - a.touched || name(a, b),
    recent: (a, b) => b.touched - a.touched || name(a, b),
    quiet: (a, b) => ms(a.last_call?.created_at) - ms(b.last_call?.created_at) || name(a, b),
    name,
  };
  // Infinity - Infinity = NaN: eşit say.
  const by = sorts[filter.sort] || sorts.urgent;
  return [...list].sort((a, b) => { const value = by(a, b); return Number.isNaN(value) ? statusRank(a.status) - statusRank(b.status) || b.touched - a.touched || name(a, b) : value; });
}
export const statusCounts = (rows = []) => {
  const open = rows.filter((row) => row.open);
  return Object.fromEntries([["", open.length], ["all", rows.length], ...STATUSES.map((status) => [status.key, rows.filter((row) => row.status === status.key || row.records.some((record) => !record.closed && record.status === status.key)).length])]);
};

const stamp = (value) => { const date = toDate(value || NaN); return date ? `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()} ${hhmm(date.getHours(), date.getMinutes())}` : ""; };
/** Dışa aktarma sütunları: [başlık, değer, genişlik]. contact(teamId) → { name, phone }. */
export const exportColumns = (contact = () => ({})) => [
  ["Takım", (row) => row.team_name, 190], ["İl", (row) => row.city, 90], ["Yetkili", (row) => contact(row.team_id).name || "", 150], ["Telefon", (row) => contact(row.team_id).phone || "", 120],
  ["Durum", (row) => statusOf(row.status).label, 120], ["Sorumlu", (row) => row.assigned_name, 120], ["Geri arama", (row) => stamp(row.due_at), 130],
  ["Son arama", (row) => stamp(row.last_call?.created_at), 130], ["Son sonuç", (row) => (row.last_call ? outcomeOf(row.last_call.outcome).label : ""), 120],
  ["Son not", (row) => row.last_note?.text || "", 280], ["İstediği saatler", (row) => row.slots.map((slot) => `${slotShort(slot)}${slot.venue_name ? ` ${slot.venue_name}` : ""}`).join(", "), 260],
];

/* ===================== arama listeleri ve performans ===================== */

/** Hazır kaynaklar: takım listelerinden arama listesi. */
export const LIST_SOURCES = [
  { key: "idle", label: "Uzun süredir oynamayanlar", name: "Geri kazanma" },
  { key: "declining", label: "Maçı azalanlar", name: "Maçı azalanlar" },
  { key: "new_teams", label: "Yeni kayıtlar", name: "Yeni takımlar" },
  { key: "flexible", label: "Saati esnek olanlar", name: "Boş saatler" },
  { key: "last_taken", label: "Son maç alanlar", name: "Devam eden takımlar" },
  { key: "all", label: "Bütün takımlar", name: "Sezon daveti" },
];
export const percent = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);

const iso = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
export const shiftPeriod = (range, day, direction) => { const date = isoDay(day); if (range === "month") { date.setDate(1); date.setMonth(date.getMonth() + direction); } else date.setDate(date.getDate() + direction * (range === "week" ? 7 : 1)); return iso(date); };
export function periodTitle(range, from, to) {
  if (!from) return "";
  const a = isoDay(from);
  const b = isoDay(to);
  if (range === "day") return dayTitle(from);
  if (range === "month") return `${MONTHS[a.getMonth()]} ${a.getFullYear()}`;
  return a.getMonth() === b.getMonth() ? `${a.getDate()} – ${b.getDate()} ${MONTHS[b.getMonth()]}` : `${a.getDate()} ${MONTHS[a.getMonth()]} – ${b.getDate()} ${MONTHS[b.getMonth()]}`;
}
export const seriesLabel = (range, key) => { if (range === "day") return `${pad(key)}`; const date = isoDay(key); return range === "week" ? DAYS_SHORT[date.getDay()] : String(date.getDate()); };
export const seriesTitle = (range, key) => (range === "day" ? `${hhmm(key)}–${hhmm((Number(key) + 1) % 24)}` : dayTitle(key));
/** Önceki döneme göre fark: { text, up } ya da null. */
export function change(now, before, unit = "") {
  if (before === null || before === undefined || now === null || now === undefined || (!before && !now)) return null;
  const diff = now - before;
  return { up: diff > 0, down: diff < 0, text: diff === 0 ? "önceki dönemle aynı" : `${diff > 0 ? "+" : "−"}${Math.abs(diff)}${unit}` };
}
/** En çok cevap alınan saatler: en az 3 arama yapılmış saatlerden. */
export const bestHours = (hours = [], count = 3) => [...hours].filter((row) => row.calls >= 3 && row.reached).sort((a, b) => b.rate - a.rate || b.calls - a.calls).slice(0, count);

/** "28 Ara – 3 Oca" ve gün kaydırma (haftalık doluluk). */
export const weekTitle = (from, to) => [from, to].map((iso) => { const date = isoDay(iso); return `${date.getDate()} ${MONTHS[date.getMonth()].slice(0, 3)}`; }).join(" – ");
export const shiftDay = (iso, days) => { const date = isoDay(iso); date.setDate(date.getDate() + days); return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`; };

/* ===================== düzenli takımlar ve takım karnesi ===================== */

// 1 = pazartesi … 7 = pazar (sunucudaki gün numaraları).
export const WEEKDAYS = ["", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
export const WEEKDAYS_SHORT = ["", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
export const dayShort = (iso) => { const date = isoDay(iso); return `${date.getDate()} ${MONTHS[date.getMonth()].slice(0, 3)}`; };
export const money = (value) => `${new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 }).format(Number(value) || 0)} TL`;
export const LEVEL_TONES = { good: "green", mixed: "amber", risky: "red", unknown: "gray" };
export const CHANCES = { high: { label: "Yüksek", tone: "green" }, medium: { label: "Orta", tone: "amber" }, low: { label: "Düşük", tone: "gray" } };
/** "Son 6 ayda 8 maç, 2 iptal (1 tanesi son gün)". */
export const reliabilityText = (item) => (!item.played && !item.cancelled ? "Son 6 ayda maçı yok" : `Son 6 ayda ${item.played} maç, ${item.cancelled ? `${item.cancelled} iptal${item.late ? ` (${item.late} tanesi son gün)` : ""}` : "iptal yok"}`);
/** "Per, Cum · 20:00–23:00 arası · 15 Oca tarihine kadar". */
export function standbyText(entry) {
  const { hour_from: from, hour_to: to } = entry;
  const hours = from != null && to != null ? `${hhmm(from)}–${hhmm(to)} arası` : from != null ? `en erken ${hhmm(from)}` : to != null ? `en geç ${hhmm(to)}` : "";
  return [entry.days?.length ? entry.days.map((day) => WEEKDAYS_SHORT[day]).join(", ") : "Her gün", hours, entry.until ? `${dayShort(entry.until)} tarihine kadar` : ""].filter(Boolean).join(" · ");
}
export const weekdayOf = (iso) => ((isoDay(iso).getDay() + 6) % 7) + 1;

/* ===================== gün sonu ===================== */

/** Gün özetinin düz metni (kopyala / WhatsApp). */
export function dayReport({ date, matches = [], fees, calls, tomorrow, left }) {
  const finished = matches.filter((match) => match.finished).length;
  const { totals, people = [], cancelled, recovered } = calls;
  const rows = [
    `ElitLig gün sonu: ${dayTitle(date)}`,
    `Maç: ${finished} oynandı${matches.length > finished ? `, ${matches.length - finished} maç daha var` : ""}${cancelled ? `, ${cancelled} iptal (${recovered} yeri doldu)` : ""}`,
    fees ? `Ücret: ${money(fees.paid)} alındı${fees.pending ? `, ${money(fees.pending)} borç` : ""}${fees.missing_count ? `, ${fees.missing_count} takım işlenmedi` : ""}` : "",
    `Arama: ${totals.calls} arama, ${totals.reached} ulaşıldı, ${totals.matches} maç ayarlandı`,
    ...people.filter((row) => row.calls || row.matches).map((row) => `- ${row.name}: ${row.calls} arama, ${row.matches} maç`),
    left && left.overdue + left.today + left.new ? `Kalan: ${left.overdue + left.today} geri arama, ${left.new} yeni talep` : "",
    `Ertesi gün: ${tomorrow.matches} maç${tomorrow.matches ? ` (${tomorrow.confirmed} teyitli)` : ""}${tomorrow.half ? `, ${tomorrow.half} saat rakip bekliyor` : ""}${tomorrow.open ? `, ${tomorrow.open} boş saat` : ""}${tomorrow.callbacks ? `, ${tomorrow.callbacks} geri arama` : ""}`,
  ];
  return rows.filter(Boolean).join("\n");
}
