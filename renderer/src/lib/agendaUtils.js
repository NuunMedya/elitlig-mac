// Ajanda hesapları: takvim ızgarası, görünüm aralığı, güne düşen etkinlikler, üst üste
// binen etkinliklerin yan yana dizilişi, sürükleme, çakışma, tekrar düzenleme, tek satır
// doğal dil ("yarın 14:00 saha toplantısı") ve takvim dosyası (.ics) okuma / yazma.
// Hafta pazartesi başlar.
//
// Saf JavaScript; web (elitlig-client src/pages/management/tools/agendaUtils.js) ile masaüstü
// (elitlig-mac renderer/src/lib/agendaUtils.js) aynı dosyayı kullanır, birlikte güncellenir.

export const CATEGORIES = [
  { key: "general", label: "Genel", color: "#6366f1", icon: "fa-regular fa-calendar" },
  { key: "match", label: "Maç", color: "#7c3aed", icon: "fa-regular fa-futbol" },
  { key: "meeting", label: "Toplantı", color: "#0284c7", icon: "fa-solid fa-people-group" },
  { key: "training", label: "Antrenman", color: "#059669", icon: "fa-solid fa-person-running" },
  { key: "deadline", label: "Son tarih", color: "#dc2626", icon: "fa-regular fa-flag" },
  { key: "payment", label: "Ödeme", color: "#d97706", icon: "fa-solid fa-turkish-lira-sign" },
  { key: "personal", label: "Kişisel", color: "#db2777", icon: "fa-regular fa-heart" },
];

export const RECURRENCES = [
  { key: "none", label: "Tekrarlanmaz" },
  { key: "daily", label: "Her gün" },
  { key: "weekly", label: "Her hafta" },
  { key: "monthly", label: "Her ay" },
  { key: "yearly", label: "Her yıl" },
];

export const REMINDERS = [
  { key: "", label: "Hatırlatma yok" },
  { key: "0", label: "Başladığında" },
  { key: "10", label: "10 dk önce" },
  { key: "30", label: "30 dk önce" },
  { key: "60", label: "1 saat önce" },
  { key: "1440", label: "1 gün önce" },
];

export const WEEKDAYS = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];

export const categoryOf = (key) => CATEGORIES.find((item) => item.key === key) || CATEGORIES[0];
export const colorOf = (item) => item.color || categoryOf(item.category).color;

export const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
export const addDays = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, date.getHours(), date.getMinutes());
export const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
/** Pazartesi = 0 … Pazar = 6 */
export const weekdayIndex = (date) => (date.getDay() + 6) % 7;
export const startOfWeek = (date) => addDays(startOfDay(date), -weekdayIndex(date));

/** Ay görünümü: ayın ilk haftasının pazartesisinden başlayan 6×7 gün. */
export function monthGrid(year, month) {
  const first = startOfWeek(new Date(year, month, 1));
  return Array.from({ length: 42 }, (_, index) => addDays(first, index));
}

export const weekDays = (date) => {
  const first = startOfWeek(date);
  return Array.from({ length: 7 }, (_, index) => addDays(first, index));
};

/** API'den istenecek aralık (görünümün ilk gününden son gününün sonuna). */
export function rangeFor(view, cursor) {
  let from;
  let days;
  if (view === "month") {
    from = monthGrid(cursor.getFullYear(), cursor.getMonth())[0];
    days = 42;
  } else if (view === "year") {
    from = new Date(cursor.getFullYear(), 0, 1);
    days = Math.round((new Date(cursor.getFullYear() + 1, 0, 1) - from) / 86400000);
  } else if (view === "week") {
    from = startOfWeek(cursor);
    days = 7;
  } else if (view === "day") {
    from = startOfDay(cursor);
    days = 1;
  } else {
    // Liste: imleçten (açılışta bugün) itibaren 60 gün; oklar 30'ar gün kaydırır.
    from = startOfDay(cursor);
    days = 60;
  }
  const to = new Date(addDays(from, days).getTime() - 1);
  return { from, to };
}

export function shiftCursor(view, cursor, step) {
  if (view === "month") return new Date(cursor.getFullYear(), cursor.getMonth() + step, 1);
  if (view === "year") return new Date(cursor.getFullYear() + step, cursor.getMonth(), 1);
  if (view === "week") return addDays(cursor, 7 * step);
  if (view === "day") return addDays(cursor, step);
  return addDays(cursor, 30 * step);
}

export function titleFor(view, cursor) {
  if (view === "month") return cursor.toLocaleDateString("tr-TR", { month: "long", year: "numeric" });
  if (view === "year") return String(cursor.getFullYear());
  if (view === "day") return cursor.toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  if (view === "week") {
    const days = weekDays(cursor);
    const first = days[0];
    const last = days[6];
    const sameMonth = first.getMonth() === last.getMonth();
    return `${first.toLocaleDateString("tr-TR", sameMonth ? { day: "numeric" } : { day: "numeric", month: "short" })} – ${last.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" })}`;
  }
  // Liste: bugünden başlıyorsa "Yaklaşan 60 gün", değilse tarih aralığı.
  const from = startOfDay(cursor);
  if (sameDay(from, new Date())) return "Yaklaşan 60 gün";
  const to = addDays(from, 59);
  return `${from.toLocaleDateString("tr-TR", { day: "numeric", month: "short", year: from.getFullYear() === to.getFullYear() ? undefined : "numeric" })} – ${to.toLocaleDateString("tr-TR", { day: "numeric", month: "short", year: "numeric" })}`;
}

const startOf = (item) => new Date(item.occurrence_start);
const endOf = (item) => (item.occurrence_end ? new Date(item.occurrence_end) : startOf(item));

/**
 * Güne düşen etkinlikler: tüm gün olanlar önce, sonra başlama saatine göre.
 * Tam gece yarısında biten etkinlik (22:00–00:00) ertesi güne sayılmaz.
 */
export function itemsOnDay(items, day) {
  const dayStart = startOfDay(day);
  const dayEnd = new Date(addDays(dayStart, 1).getTime() - 1);
  return items
    .filter((item) => startOf(item) <= dayEnd && (endOf(item) > dayStart || startOf(item) >= dayStart))
    .sort((a, b) => Number(Boolean(b.all_day)) - Number(Boolean(a.all_day)) || startOf(a) - startOf(b));
}

/** Gün/hafta görünümünde saatli etkinliğin dikey konumu (dakika cinsinden). */
export function timeBox(item, day) {
  const dayStart = startOfDay(day);
  const start = Math.max(0, (startOf(item) - dayStart) / 60000);
  const rawEnd = item.occurrence_end ? (endOf(item) - dayStart) / 60000 : start + 45;
  const end = Math.min(24 * 60, Math.max(start + 30, rawEnd));
  return { top: start, height: end - start };
}

/** Form → API gövdesi. Tüm gün etkinliğinde saatler gün başı/sonuna çekilir. */
export function eventPayload(form) {
  const allDay = Boolean(form.all_day);
  const start = allDay ? new Date(`${form.start_date}T00:00:00`) : new Date(form.start_at);
  let end = null;
  if (allDay) {
    const lastDay = form.end_date || form.start_date;
    end = new Date(`${lastDay}T23:59:00`);
  } else if (form.end_at) {
    end = new Date(form.end_at);
  }
  return {
    title: form.title,
    description: form.description || null,
    location: form.location || null,
    category: form.category || "general",
    color: form.color || null,
    all_day: allDay,
    start_at: start.toISOString(),
    end_at: end ? end.toISOString() : null,
    recurrence: form.recurrence || "none",
    repeat_until: form.recurrence && form.recurrence !== "none" && form.repeat_until ? form.repeat_until : null,
    remind_minutes: form.remind_minutes === "" || form.remind_minutes == null ? null : Number(form.remind_minutes),
    ...("project_id" in form ? { project_id: form.project_id ? Number(form.project_id) : null } : {}),
    ...("contact_ids" in form ? { contact_ids: (form.contact_ids || []).map(Number) } : {}),
  };
}

/** Hatırlatma zamanı gelmiş (son `windowMs` içinde) etkinlikler. */
export function dueReminders(items, now = new Date(), windowMs = 60000) {
  return items.filter((item) => {
    if (item.source !== "event" || item.remind_minutes == null) return false;
    const at = startOf(item).getTime() - item.remind_minutes * 60000;
    return at <= now.getTime() && at > now.getTime() - windowMs;
  });
}

/**
 * Sunucudan gelen etkinlik / yapılacak listesini güvenli hale getirir: dizi
 * olmayan ya da başlangıç zamanı olmayan kayıtlar atılır, eksik occurrence_*
 * alanları start_at / id'den türetilir (takvim görünümleri çökmesin).
 */
export const normalizeAgendaItems = (list) => (Array.isArray(list) ? list : [])
  .filter((item) => item && typeof item === "object" && (item.occurrence_start || item.start_at))
  .map((item) => {
    const start = item.occurrence_start || item.start_at;
    return {
      ...item,
      occurrence_start: start,
      occurrence_end: item.occurrence_end || item.end_at || undefined,
      occurrence_key: item.occurrence_key || `${item.id ?? item.title ?? "e"}:${start}`,
    };
  });

/* ------------------------- yan yana diziliş ve sürükleme ------------------------- */

/** Aynı saate denk gelen etkinlikler: Map(occurrence_key → { col, cols }). */
export function layoutDay(items, day) {
  const boxes = items.map((item) => ({ key: item.occurrence_key, ...timeBox(item, day) })).sort((a, b) => a.top - b.top || b.height - a.height);
  const out = new Map();
  let group = [];
  let groupEnd = -1;
  const close = () => {
    const cols = Math.max(0, ...group.map((b) => b.col)) + 1;
    group.forEach((b) => out.set(b.key, { col: b.col, cols }));
    group = [];
  };
  for (const box of boxes) {
    if (box.top >= groupEnd) { close(); groupEnd = -1; }
    const used = new Set(group.filter((b) => b.top + b.height > box.top).map((b) => b.col));
    let col = 0;
    while (used.has(col)) col += 1;
    group.push({ ...box, col });
    groupEnd = Math.max(groupEnd, box.top + box.height);
  }
  close();
  return out;
}

/** Dakikayı adıma yuvarlar (15 dk). */
export const snap = (minutes, step = 15) => Math.round(minutes / step) * step;
/** Günün dakikasından tarih. */
export const atMinute = (day, minutes) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes);

/** Etkinliği başka güne taşır; saat ve süre korunur (yaz saati geçişinde duvar saati değişmez). */
export function movedToDay(item, day) {
  const start = startOf(item);
  const next = new Date(day.getFullYear(), day.getMonth(), day.getDate(), start.getHours(), start.getMinutes());
  return { start_at: next.toISOString(), end_at: item.occurrence_end ? new Date(next.getTime() + (endOf(item) - start)).toISOString() : null };
}

/** Yeni aralıkla çakışan saatli etkinlikler (kendisi ve tüm gün olanlar hariç). */
export function findConflicts(items, { start, end, id = null }) {
  const from = new Date(start);
  const to = end ? new Date(end) : new Date(from.getTime() + 30 * 60000);
  if (Number.isNaN(from.getTime()) || !(to > from)) return [];
  return items.filter((item) => item.source === "event" && !item.all_day && item.id !== id
    && startOf(item) < to && (item.occurrence_end ? endOf(item) : new Date(startOf(item).getTime() + 30 * 60000)) > from);
}

/** Tekrarın bir gününde yapılan zaman değişikliğini bütün diziye uygular (dizinin başlangıcı aynı kadar kayar). */
export function seriesTimes(event, payload) {
  const delta = new Date(payload.start_at) - new Date(event.occurrence_start || event.start_at);
  const start = new Date(new Date(event.start_at).getTime() + delta);
  return {
    start_at: start.toISOString(),
    end_at: payload.end_at ? new Date(start.getTime() + (new Date(payload.end_at) - new Date(payload.start_at))).toISOString() : null,
  };
}

export const isRecurring = (item) => Boolean(item?.recurrence && item.recurrence !== "none");

/* ------------------------------ tek satır doğal dil ------------------------------ */

const DAY_NAMES = ["pazartesi", "salı", "çarşamba", "perşembe", "cumartesi", "cuma", "pazar"];
const DAY_INDEX = { pazartesi: 0, salı: 1, çarşamba: 2, perşembe: 3, cuma: 4, cumartesi: 5, pazar: 6 };
const MONTHS = ["ocak", "şubat", "mart", "nisan", "mayıs", "haziran", "temmuz", "ağustos", "eylül", "ekim", "kasım", "aralık"];
const SUFFIX = "(?:['’]?[a-zçğıöşü]{1,3})?";
const END = "(?=[\\s,;.!?]|$)";
const CATEGORY_WORDS = [
  ["training", /antrenman|idman/], ["match", /(^|\s)maç|(^|\s)derbi|(^|\s)final/], ["payment", /ödeme|fatura|kira|taksit|tahsilat/],
  ["deadline", /son gün|son tarih|teslim/], ["personal", /doğum günü|doktor|izin|tatil/], ["meeting", /toplantı|görüşme|buluşma|randevu|sunum/],
];

/** Metinden tür tahmini. */
export const guessCategory = (text) => CATEGORY_WORDS.find(([, re]) => re.test(String(text || "").toLocaleLowerCase("tr-TR")))?.[0] || "general";

/**
 * "yarın 14:00-15:30 saha toplantısı @Eryaman" → { title, start, end, all_day, location,
 * category, recurrence, found }. Gün / saat yazılmamışsa `base` (tıklanan yer) kullanılır.
 */
export function parseQuick(text, { now = new Date(), base = null } = {}) {
  let rest = ` ${String(text || "").replace(/\s+/g, " ").trim()} `;
  const take = (source, fn) => {
    const m = rest.toLocaleLowerCase("tr-TR").match(new RegExp(`(\\s)${source}`));
    if (!m) return null;
    const value = fn(m.slice(2));
    if (value == null) return null;
    rest = `${rest.slice(0, m.index)} ${rest.slice(m.index + m[0].length)}`;
    return value;
  };
  const today = startOfDay(now);
  let day = null;
  let recurrence = "none";
  let start = null; // dakika
  let end = null;
  let length = null;
  let exact = null;
  const upcoming = (index, skipToday = false) => addDays(today, ((index - weekdayIndex(today) + 7) % 7) || (skipToday ? 7 : 0));

  let reminder = null;
  take(`(\\d{1,3}) ?(dk|dakika|saat|gün) önce hatırlat${END}`, ([n, u]) => { reminder = Number(n) * (u === "gün" ? 1440 : u === "saat" ? 60 : 1); return true; });

  let location = null;
  const place = rest.match(/\s@(?:"([^"]+)"|([^\s@][^@]*?))\s*$/) || rest.match(/\s@(?:"([^"]+)"|(\S+))/);
  if (place) { location = (place[1] || place[2]).trim(); rest = `${rest.slice(0, place.index)} ${rest.slice(place.index + place[0].length)}`; }

  take(`her (${DAY_NAMES.join("|")})${END}`, ([d]) => { recurrence = "weekly"; day = upcoming(DAY_INDEX[d]); return true; });
  if (recurrence === "none") take(`her (gün|hafta|ay|yıl)${END}`, ([u]) => { recurrence = { gün: "daily", hafta: "weekly", ay: "monthly", yıl: "yearly" }[u]; return true; });

  take(`(\\d{1,3}) (dakika|dk|saat|gün|hafta) sonra${SUFFIX}${END}`, ([n, u]) => {
    const count = Number(n);
    if (u === "gün") day = addDays(today, count);
    else if (u === "hafta") day = addDays(today, count * 7);
    else exact = new Date(Math.ceil((now.getTime() + count * (u === "saat" ? 3600000 : 60000)) / 300000) * 300000);
    return true;
  });
  if (!day && !exact) take(`(\\d{4})-(\\d{2})-(\\d{2})${END}`, ([y, m, d]) => { day = new Date(Number(y), Number(m) - 1, Number(d)); return true; });
  if (!day && !exact) {
    take(`(\\d{1,2})[./](\\d{1,2})[./](\\d{4}|\\d{2})${SUFFIX}${END}`, ([d, m, y]) => {
      if (Number(m) < 1 || Number(m) > 12 || Number(d) < 1 || Number(d) > 31) return null;
      day = new Date(Number(y) < 100 ? 2000 + Number(y) : Number(y), Number(m) - 1, Number(d));
      return true;
    });
  }
  if (!day && !exact) {
    take(`(\\d{1,2}) (${MONTHS.join("|")})(?:['’]?[a-zçğıöşü]{1,3})?(?: (\\d{4}))?${END}`, ([d, m, y]) => {
      if (Number(d) < 1 || Number(d) > 31) return null;
      day = new Date(y ? Number(y) : today.getFullYear(), MONTHS.indexOf(m), Number(d));
      if (!y && day < today) day = new Date(day.getFullYear() + 1, day.getMonth(), day.getDate());
      return true;
    });
  }
  if (!day && !exact) take(`(\\d{1,2})/(\\d{1,2})${END}`, ([d, m]) => { if (Number(m) < 1 || Number(m) > 12) return null; day = new Date(today.getFullYear(), Number(m) - 1, Number(d)); if (day < today) day = new Date(day.getFullYear() + 1, day.getMonth(), day.getDate()); return true; });
  if (!day && !exact) take(`öbür gün${END}`, () => { day = addDays(today, 2); return true; });
  if (!day && !exact) take(`(bugün|yarın)${SUFFIX}${END}`, ([w]) => { day = addDays(today, w === "yarın" ? 1 : 0); return true; });
  if (!day && !exact) take(`(?:haftaya|gelecek hafta|önümüzdeki hafta) (${DAY_NAMES.join("|")})${SUFFIX}${END}`, ([d]) => { day = addDays(startOfWeek(today), 7 + DAY_INDEX[d]); return true; });
  if (!day && !exact) take(`(?:haftaya|gelecek hafta|önümüzdeki hafta)${END}`, () => { day = addDays(today, 7); return true; });
  if (!day && !exact) take(`(bu |gelecek |önümüzdeki )?(${DAY_NAMES.join("|")})${SUFFIX}(?: günü)?${END}`, ([w, d]) => { day = upcoming(DAY_INDEX[d], Boolean(w) && w !== "bu "); return true; });

  take(`(\\d{1,2}(?:[.,]\\d)?) ?(saatlik|saat|dakika|dakikalık|dk|sa)(?: süreyle| boyunca| sürecek)?${END}(?! ?\\d)`, ([n, u]) => { length = Math.round(Number(n.replace(",", ".")) * (u.startsWith("sa") ? 60 : 1)); return length > 0 ? true : null; });

  const PART = "(sabah|öğlen|öğle|öğleden sonra|akşam|akşamı|gece)";
  const hourOf = (h, part) => { const n = Number(h); return part && /akşam|gece|öğleden sonra/.test(part) && n >= 1 && n < 12 ? n + 12 : /^öğle/.test(part || "") && n >= 1 && n < 6 ? n + 12 : n; };
  const setTime = (h, m, part) => { const hour = hourOf(h, part); if (hour > 23 || Number(m || 0) > 59) return null; return hour * 60 + Number(m || 0); };
  let part = null;
  if (!exact) {
    take(`(?:${PART} )?(?:saat )?(\\d{1,2})[:.](\\d{2})(?: ?[-–] ?(\\d{1,2})[:.](\\d{2}))?${SUFFIX}${END}`, ([p, h, m, h2, m2]) => {
      start = setTime(h, m, p);
      if (start == null) return null;
      if (h2) { end = setTime(h2, m2, p); if (end != null && end <= start) end += 1440; }
      return true;
    });
    if (start == null) take(`(?:${PART} saat |${PART} |saat )(\\d{1,2})(?: ?[-–] ?(\\d{1,2}))?${SUFFIX}${END}`, ([p1, p2, h, h2]) => {
      const p = p1 || p2;
      start = setTime(h, 0, p);
      if (start == null) return null;
      if (h2) { end = setTime(h2, 0, p); if (end != null && end <= start) end += 1440; }
      return true;
    });
    if (start == null) take(`(\\d{1,2})['’](?:da|de|ta|te)${END}`, ([h]) => { start = setTime(h, 0); return start; });
    if (start == null) take(`${PART}${END}`, ([p]) => { part = p; start = /^sabah/.test(p) ? 540 : /^öğle(n)?$/.test(p) ? 720 : p === "öğleden sonra" ? 900 : p === "gece" ? 1320 : 1140; return true; });
  }

  const title = rest.replace(/\s+/g, " ").replace(/^[\s,;:–-]+|[\s,;:–-]+$/g, "").trim();
  const found = Boolean(day || exact || start != null || recurrence !== "none");
  let from;
  let allDay = false;
  if (exact) from = exact;
  else if (start != null) {
    from = atMinute(day || (base ? startOfDay(base) : today), start);
    if (!day && !base && from <= now) from = addDays(from, 1);
    if (recurrence === "weekly" && from <= now) from = addDays(from, 7);
  } else if (day) {
    if (base && base.getHours()) from = atMinute(day, base.getHours() * 60 + base.getMinutes());
    else { from = day; allDay = true; }
  } else if (base) from = new Date(base);
  else if (recurrence !== "none") { from = today; allDay = true; } else from = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() + 1);
  const to = allDay ? null : end != null && start != null ? atMinute(startOfDay(from), end) : new Date(from.getTime() + (length || 60) * 60000);
  return {
    title: title ? title.charAt(0).toLocaleUpperCase("tr-TR") + title.slice(1) : "",
    start: from, end: to, all_day: allDay, location, recurrence, remind_minutes: reminder,
    category: guessCategory(title), found, part,
  };
}

/* ------------------------------ takvim dosyası (.ics) ------------------------------ */

const p2 = (n) => String(n).padStart(2, "0");
const icsStamp = (value) => new Date(value).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const icsDay = (value) => { const d = new Date(value); return `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}`; };
const icsText = (value = "") => String(value).replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/[,;]/g, (m) => `\\${m}`);
const ICS_RULE = { daily: "DAILY", weekly: "WEEKLY", monthly: "MONTHLY", yearly: "YEARLY" };
/** Uzun satırlar 74 karakterde katlanır (RFC 5545). */
const foldLine = (line) => { const out = []; let rest = line; while (rest.length > 74) { out.push(rest.slice(0, 74)); rest = ` ${rest.slice(74)}`; } out.push(rest); return out.join("\r\n"); };

export function buildIcs(events, { now = new Date() } = {}) {
  const seen = new Set();
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Elitlig//Ajanda//TR", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Elitlig Ajanda"];
  for (const event of events) {
    if (event.source !== "event" || seen.has(event.id)) continue;
    seen.add(event.id);
    lines.push("BEGIN:VEVENT", `UID:elitlig-ajanda-${event.id}@elitlig.com`, `DTSTAMP:${icsStamp(now)}`);
    if (event.all_day) lines.push(`DTSTART;VALUE=DATE:${icsDay(event.start_at)}`, `DTEND;VALUE=DATE:${icsDay(addDays(new Date(event.end_at || event.start_at), 1))}`);
    else {
      lines.push(`DTSTART:${icsStamp(event.start_at)}`);
      if (event.end_at) lines.push(`DTEND:${icsStamp(event.end_at)}`);
    }
    lines.push(`SUMMARY:${icsText(event.title)}`);
    if (event.location) lines.push(`LOCATION:${icsText(event.location)}`);
    if (event.description) lines.push(`DESCRIPTION:${icsText(event.description)}`);
    if (ICS_RULE[event.recurrence]) {
      lines.push(`RRULE:FREQ=${ICS_RULE[event.recurrence]}${event.repeat_until ? `;UNTIL=${event.repeat_until.replace(/-/g, "")}T235959Z` : ""}`);
      (event.exdates || []).forEach((d) => lines.push(event.all_day ? `EXDATE;VALUE=DATE:${icsDay(d)}` : `EXDATE:${icsStamp(d)}`));
    }
    if (event.remind_minutes != null) lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsText(event.title)}`, `TRIGGER:-PT${event.remind_minutes}M`, "END:VALARM");
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n");
}

/** Saat dilimli duvar saatini gerçek zamana çevirir; dilim tanınmazsa yerel sayılır. */
function zoned(y, mo, d, h, mi, s, zone) {
  if (!zone) return new Date(y, mo, d, h, mi, s);
  try {
    const guess = Date.UTC(y, mo, d, h, mi, s);
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" }).formatToParts(new Date(guess)).map((x) => [x.type, x.value]));
    const shown = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
    return new Date(guess - (shown - guess));
  } catch { return new Date(y, mo, d, h, mi, s); }
}
function icsDate(value, params = {}) {
  const m = String(value || "").match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
  if (!m[4]) return { date: new Date(y, mo, d), all_day: true };
  const t = [Number(m[4]), Number(m[5]), Number(m[6] || 0)];
  return { date: m[7] ? new Date(Date.UTC(y, mo, d, ...t)) : zoned(y, mo, d, ...t, params.TZID), all_day: false };
}
const unText = (v) => String(v || "").replace(/\\n/gi, "\n").replace(/\\([,;\\])/g, "$1").trim();
const BYDAY = { MO: 0, TU: 1, WE: 2, TH: 3, FR: 4, SA: 5, SU: 6 };
const STEP = { daily: (d, n) => addDays(d, n), weekly: (d, n) => addDays(d, n * 7), monthly: (d, n) => new Date(d.getFullYear(), d.getMonth() + n, d.getDate(), d.getHours(), d.getMinutes()), yearly: (d, n) => new Date(d.getFullYear() + n, d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()) };

/**
 * .ics metnini etkinlik gövdelerine çevirir. Ajandanın karşılayamadığı kurallar (iki haftada bir
 * gibi) tek tek etkinliklere açılır (en çok 60); haftanın birkaç günü ayrı dizilere bölünür.
 */
export function parseIcs(text) {
  const lines = String(text || "").replace(/\r\n?/g, "\n").replace(/\n[ \t]/g, "").split("\n");
  const raw = [];
  let cur = null;
  let alarm = false;
  for (const line of lines) {
    const at = line.search(/:(?=(?:[^"]*"[^"]*")*[^"]*$)/);
    if (at < 1) continue;
    const [name, ...rest] = line.slice(0, at).split(";");
    const key = name.toUpperCase();
    const value = line.slice(at + 1);
    const params = Object.fromEntries(rest.map((x) => { const i = x.indexOf("="); return [x.slice(0, i).toUpperCase(), x.slice(i + 1).replace(/^"|"$/g, "")]; }));
    if (key === "BEGIN" && value === "VEVENT") cur = { exdates: [] };
    else if (key === "END" && value === "VEVENT") { if (cur) raw.push(cur); cur = null; } else if (key === "BEGIN" && value === "VALARM") alarm = true;
    else if (key === "END" && value === "VALARM") alarm = false;
    else if (cur && alarm) {
      const m = key === "TRIGGER" && cur.remind == null && value.match(/^(-)?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/);
      if (m) { const total = Number(m[2] || 0) * 10080 + Number(m[3] || 0) * 1440 + Number(m[4] || 0) * 60 + Number(m[5] || 0); if ((m[1] || total === 0) && total <= 20160) cur.remind = total; }
    } else if (cur) {
      if (key === "DTSTART") cur.start = icsDate(value, params);
      else if (key === "DTEND") cur.end = icsDate(value, params);
      else if (key === "DURATION") { const m = value.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/); if (m) cur.duration = Number(m[1] || 0) * 1440 + Number(m[2] || 0) * 60 + Number(m[3] || 0); } else if (key === "EXDATE") value.split(",").forEach((v) => { const d = icsDate(v, params); if (d) cur.exdates.push(d.date); });
      else if (key === "RECURRENCE-ID") cur.override = icsDate(value, params)?.date;
      else if (["SUMMARY", "LOCATION", "DESCRIPTION", "RRULE", "STATUS", "UID"].includes(key)) cur[key.toLowerCase()] = value;
    }
  }
  const out = [];
  const moved = new Map();
  raw.forEach((e) => { if (e.override && e.uid) moved.set(e.uid, [...(moved.get(e.uid) || []), e.override]); });
  for (const e of raw) {
    if (!e.start || e.status === "CANCELLED") continue;
    const allDay = e.start.all_day;
    let end = e.end?.date || (e.duration ? new Date(e.start.date.getTime() + e.duration * 60000) : null);
    if (allDay) { const last = end && end > e.start.date ? addDays(end, -1) : e.start.date; end = new Date(last.getFullYear(), last.getMonth(), last.getDate(), 23, 59); }
    const length = end ? end - e.start.date : null;
    const title = unText(e.summary).slice(0, 200) || "Adsız etkinlik";
    const make = (start, extra = {}) => ({
      title, description: unText(e.description).slice(0, 10000) || null, location: unText(e.location).slice(0, 200) || null, category: guessCategory(title),
      all_day: allDay, start_at: start.toISOString(), end_at: length == null ? null : new Date(start.getTime() + length).toISOString(),
      recurrence: "none", repeat_until: null, remind_minutes: e.remind ?? null, exdates: [], ...extra,
    });
    const rule = e.rrule && !e.override ? Object.fromEntries(e.rrule.split(";").map((x) => x.split("="))) : null;
    const recurrence = rule && Object.keys(ICS_RULE).find((k) => ICS_RULE[k] === rule.FREQ);
    if (!recurrence) { out.push(make(e.start.date)); continue; }
    const skipped = [...e.exdates, ...(moved.get(e.uid) || [])];
    const until = rule.UNTIL ? icsDate(rule.UNTIL)?.date : null;
    const interval = Number(rule.INTERVAL) || 1;
    const count = Number(rule.COUNT) || 0;
    const days = recurrence === "weekly" && rule.BYDAY ? [...new Set(rule.BYDAY.split(",").map((d) => BYDAY[d]).filter((d) => d != null))] : [];
    const starts = days.length ? days.map((d) => addDays(e.start.date, (d - weekdayIndex(e.start.date) + 7) % 7)).sort((a, b) => a - b) : [e.start.date];
    const odd = interval > 1 || (recurrence === "monthly" && rule.BYDAY) || (count && starts.length > 1);
    if (!odd) {
      for (const s of starts) {
        const last = count ? STEP[recurrence](s, count - 1) : until;
        out.push(make(s, { recurrence, repeat_until: !count && rule.UNTIL ? `${rule.UNTIL.slice(0, 4)}-${rule.UNTIL.slice(4, 6)}-${rule.UNTIL.slice(6, 8)}` : last ? `${last.getFullYear()}-${p2(last.getMonth() + 1)}-${p2(last.getDate())}` : null, exdates: skipped.map((d) => d.toISOString()) }));
      }
      continue;
    }
    if (recurrence === "monthly" && rule.BYDAY) { // "ayın ikinci salısı"
      const m = rule.BYDAY.match(/^(-?\d)?([A-Z]{2})$/);
      for (let i = 0, made = 0; m && i < 24 && made < (count || 24); i += interval) {
        const first = new Date(e.start.date.getFullYear(), e.start.date.getMonth() + i, 1, e.start.date.getHours(), e.start.date.getMinutes());
        const nth = Number(m[1] || 1);
        const base = nth > 0 ? addDays(first, ((BYDAY[m[2]] - weekdayIndex(first) + 7) % 7) + (nth - 1) * 7) : (() => { const l = new Date(first.getFullYear(), first.getMonth() + 1, 0, first.getHours(), first.getMinutes()); return addDays(l, -((weekdayIndex(l) - BYDAY[m[2]] + 7) % 7)); })();
        if (until && base > until) break;
        if (base >= e.start.date && !skipped.some((d) => sameDay(d, base))) { out.push(make(base)); }
        made += 1;
      }
      continue;
    }
    let made = 0;
    for (let n = 0; n < 60 && made < (count || 60); n += 1) {
      const step = STEP[recurrence];
      const batch = starts.map((s) => step(s, n * interval));
      if (until && batch[0] > until) break;
      for (const s of batch) { if ((!until || s <= until) && made < (count || 60)) { made += 1; if (!skipped.some((d) => sameDay(d, s))) out.push(make(s)); } }
    }
  }
  return out;
}
