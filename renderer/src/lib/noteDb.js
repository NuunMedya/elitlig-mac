// Not Defteri veri tabanı çekirdeği: özellik türleri, süzgeç, sıralama,
// gruplama, alt toplam, takvim ızgarası ve CSV içe / dışa aktarma.
//
// Saf JavaScript; React'a bağlı değildir. Aynı dosya masaüstünde de vardır
// (elitlig-mac renderer/src/lib/noteDb.js): birindeki değişiklik ötekine taşınır.
// Sunucu karşılığı: elitlig-server services/noteDatabase.js.

const LOCALE = "tr-TR";
const lower = (v) => String(v ?? "").toLocaleLowerCase(LOCALE);
const pad = (n) => String(n).padStart(2, "0");

export const PROPERTY_TYPES = [
  { key: "text", label: "Metin", icon: "text" },
  { key: "number", label: "Sayı / para", icon: "number" },
  { key: "select", label: "Seçim", icon: "select" },
  { key: "multi", label: "Çoklu seçim", icon: "multi" },
  { key: "status", label: "Durum", icon: "status" },
  { key: "date", label: "Tarih", icon: "calendar" },
  { key: "person", label: "Kişi (yönetim)", icon: "person" },
  { key: "team", label: "Takım", icon: "team" },
  { key: "checkbox", label: "Onay kutusu", icon: "checkbox" },
  { key: "url", label: "Bağlantı", icon: "link" },
  { key: "phone", label: "Telefon", icon: "phone" },
  { key: "email", label: "E-posta", icon: "email" },
  { key: "created", label: "Oluşturma tarihi", icon: "clock" },
  { key: "updated", label: "Son düzenleme", icon: "clock" },
];
export const typeOf = (key) => PROPERTY_TYPES.find((t) => t.key === key) || PROPERTY_TYPES[0];
export const OPTION_TYPES = ["select", "multi", "status"];
export const DATE_TYPES = ["date", "created", "updated"];
export const READ_ONLY_TYPES = ["created", "updated"];
export const NUMBER_FORMATS = [{ key: "plain", label: "Sayı" }, { key: "try", label: "Türk lirası (₺)" }, { key: "percent", label: "Yüzde (%)" }];
export const OPTION_COLORS = ["gray", "brown", "orange", "yellow", "green", "blue", "purple", "pink", "red"];
export const COLOR_LABELS = { gray: "Gri", brown: "Kahverengi", orange: "Turuncu", yellow: "Sarı", green: "Yeşil", blue: "Mavi", purple: "Mor", pink: "Pembe", red: "Kırmızı" };
export const VIEW_TYPES = [
  { key: "table", label: "Tablo", icon: "table" },
  { key: "board", label: "Pano", icon: "board" },
  { key: "calendar", label: "Takvim", icon: "calendar" },
  { key: "list", label: "Liste", icon: "list" },
  { key: "gallery", label: "Galeri", icon: "gallery" },
];
export const TITLE = { id: "title", name: "Ad", type: "title" };
export const DEFAULT_STATUS = [{ id: "yapilacak", name: "Yapılacak", color: "gray" }, { id: "suruyor", name: "Sürüyor", color: "blue" }, { id: "bitti", name: "Bitti", color: "green" }];

/** Kısa, çakışmayan kimlik (sütun, seçenek, görünüm). */
export const newId = (prefix = "p", taken = []) => {
  let id;
  do { id = `${prefix}${Math.random().toString(36).slice(2, 8)}`; } while (taken.includes(id));
  return id;
};
export const propertyById = (properties = [], id) => (id === "title" ? TITLE : properties.find((p) => p.id === id) || null);
export const nextColor = (options = []) => OPTION_COLORS[(options.length + 1) % OPTION_COLORS.length];

/* ------------------------------ sayı ve tarih ------------------------------ */

/** "1.250,50", "₺1250,5", "%12", "1250.5" → sayı; okunamazsa null. */
export function parseNumber(input) {
  if (typeof input === "number") return Number.isFinite(input) ? input : null;
  let s = String(input ?? "").replace(/[\s\u00a0₺%]|TL|TRY/gi, "");
  if (!s) return null;
  if (s.includes(",")) s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  // Nokta binlik ayracıysa: 1.250 / 12.500.000
  else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  return /^-?\d*\.?\d+$/.test(s) ? Number(s) : null;
}
export function formatNumber(value, format = "plain") {
  if (value == null || !Number.isFinite(Number(value))) return "";
  const n = Number(value);
  if (format === "try") return `${n.toLocaleString(LOCALE, { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })} ₺`;
  const text = n.toLocaleString(LOCALE, { maximumFractionDigits: 4 });
  return format === "percent" ? `%${text}` : text;
}
export const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const dayDate = (key) => { const m = String(key || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(+m[1], m[2] - 1, +m[3]) : null; };
/** "2027-01-05", "05.01.2027", "5/1/2027 14:30" → saklanan biçim; okunamazsa null. */
export function parseDate(input) {
  const s = String(input ?? "").trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2}))?/);
  let parts = m && [+m[1], +m[2], +m[3], m[4], m[5]];
  if (!m) { m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?:[ ,]+(\d{1,2}):(\d{2}))?$/); parts = m && [+m[3], +m[2], +m[1], m[4], m[5]]; }
  if (!parts) return null;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  if (d.getMonth() !== parts[1] - 1 || d.getDate() !== parts[2]) return null;
  return `${dayKey(d)}${parts[3] ? `T${pad(parts[3])}:${parts[4]}` : ""}`;
}
export function formatDay(value, now = new Date()) {
  const d = dayDate(value);
  if (!d) return "";
  const text = d.toLocaleDateString(LOCALE, { day: "numeric", month: "short", ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) });
  return String(value).length > 10 ? `${text} ${String(value).slice(11, 16)}` : text;
}

/* ---------------------------------- değer ---------------------------------- */

/** Satırdaki değer: başlık ve tarih damgaları dahil. Tarih damgası yerel güne çevrilir. */
export function valueOf(row, property) {
  if (!property) return null;
  if (property.type === "title") return row.title || null;
  if (property.type === "created" || property.type === "updated") { const at = property.type === "created" ? row.createdAt : row.updatedAt; return at ? `${dayKey(new Date(at))}T${pad(new Date(at).getHours())}:${pad(new Date(at).getMinutes())}` : null; }
  return row.props?.[property.id] ?? null;
}
export const isEmpty = (value) => value == null || value === "" || value === false || (Array.isArray(value) && !value.length);
export const optionOf = (property, id) => (property?.options || []).find((o) => o.id === id) || null;
export const refName = (property, id, refs = {}) => {
  const ref = (property.type === "team" ? refs.teams : refs.people)?.[id];
  if (ref?.name) return ref.name;
  if (ref?.hidden) return property.type === "team" ? "Başka ilin takımı" : "Başka ilden biri";
  return property.type === "team" ? "Silinmiş takım" : "Silinmiş hesap";
};
/** Düz metin karşılığı (arama, dışa aktarma, sıralama). */
export function textOf(row, property, refs = {}) {
  const value = valueOf(row, property);
  if (isEmpty(value)) return "";
  if (property.type === "number") return formatNumber(value, property.format);
  if (property.type === "checkbox") return "Evet";
  if (DATE_TYPES.includes(property.type)) return formatDay(value);
  if (OPTION_TYPES.includes(property.type)) return [].concat(value).map((id) => optionOf(property, id)?.name).filter(Boolean).join(", ");
  if (property.type === "team" || property.type === "person") return value.map((id) => refName(property, id, refs)).join(", ");
  return String(value);
}

/* --------------------------------- süzgeç --------------------------------- */

const OPS = {
  text: [["contains", "içerir"], ["not_contains", "içermez"], ["is", "eşittir"], ["empty", "boş"], ["not_empty", "dolu"]],
  number: [["is", "="], ["is_not", "≠"], ["gt", ">"], ["gte", "≥"], ["lt", "<"], ["lte", "≤"], ["empty", "boş"], ["not_empty", "dolu"]],
  choice: [["is", "şunlardan biri"], ["is_not", "şunlardan değil"], ["empty", "boş"], ["not_empty", "dolu"]],
  date: [["today", "bugün"], ["this_week", "bu hafta"], ["this_month", "bu ay"], ["overdue", "geçmişte"], ["is", "şu gün"], ["before", "önce"], ["after", "sonra"], ["empty", "boş"], ["not_empty", "dolu"]],
  checkbox: [["checked", "işaretli"], ["unchecked", "işaretsiz"]],
};
export const filterKind = (type) => (type === "number" || type === "checkbox" ? type : DATE_TYPES.includes(type) ? "date" : ["select", "multi", "status", "person", "team"].includes(type) ? "choice" : "text");
export const filterOps = (type) => OPS[filterKind(type)].map(([key, label]) => ({ key, label }));
export const needsValue = (op) => !["empty", "not_empty", "today", "this_week", "this_month", "overdue", "checked", "unchecked"].includes(op);
/** Değeri henüz yazılmamış süzgeç satırları gizlemez. */
export const filterReady = (f) => !needsValue(f.op) || !isEmpty(f.value);

const weekStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));

export function matchesFilter(row, filter, properties, refs = {}, now = new Date()) {
  const property = propertyById(properties, filter.prop);
  if (!property || !filterReady(filter)) return true;
  const value = valueOf(row, property);
  const { op } = filter;
  if (op === "empty") return isEmpty(value);
  if (op === "not_empty") return !isEmpty(value);
  if (op === "checked") return value === true;
  if (op === "unchecked") return value !== true;
  const kind = filterKind(property.type);
  if (kind === "text") {
    const a = lower(textOf(row, property, refs));
    const b = lower(filter.value).trim();
    return op === "is" ? a === b : op === "is_not" ? a !== b : op === "not_contains" ? !a.includes(b) : a.includes(b);
  }
  if (kind === "number") {
    const b = parseNumber(filter.value);
    if (b == null) return true;
    if (value == null) return op === "is_not";
    return { is: value === b, is_not: value !== b, gt: value > b, gte: value >= b, lt: value < b, lte: value <= b }[op] ?? true;
  }
  if (kind === "choice") {
    const wanted = [].concat(filter.value).map(String);
    const hit = [].concat(value ?? []).some((v) => wanted.includes(String(v)));
    return op === "is_not" ? !hit : hit;
  }
  if (isEmpty(value)) return false;
  const day = String(value).slice(0, 10);
  const today = dayKey(now);
  if (op === "today") return day === today;
  if (op === "overdue") return day < today;
  if (op === "this_month") return day.slice(0, 7) === today.slice(0, 7);
  if (op === "this_week") { const from = weekStart(now); return day >= dayKey(from) && day <= dayKey(new Date(from.getFullYear(), from.getMonth(), from.getDate() + 6)); }
  const target = String(filter.value).slice(0, 10);
  return op === "before" ? day < target : op === "after" ? day > target : day === target;
}

/* --------------------------------- sıralama --------------------------------- */

const sortKey = (row, property, refs) => {
  const value = valueOf(row, property);
  if (isEmpty(value)) return null;
  if (property.type === "number") return value;
  if (property.type === "checkbox") return 1;
  // Seçenekler adıyla değil, tanımlandıkları sırayla dizilir (Yapılacak → Sürüyor → Bitti).
  if (property.type === "select" || property.type === "status") { const i = property.options.findIndex((o) => o.id === value); return i < 0 ? null : i; }
  if (DATE_TYPES.includes(property.type)) return String(value);
  return lower(textOf(row, property, refs));
};
const compare = (a, b) => (typeof a === "string" ? a.localeCompare(b, "tr", { numeric: true }) : a - b);

export function sortRows(rows, sorts = [], properties = [], refs = {}) {
  const keys = sorts.map((s) => ({ property: propertyById(properties, s.prop), dir: s.dir === "desc" ? -1 : 1 })).filter((s) => s.property);
  const list = rows.map((row) => ({ row, keys: keys.map((k) => sortKey(row, k.property, refs)) }));
  return list.sort((a, b) => {
    for (let i = 0; i < keys.length; i += 1) {
      const [x, y] = [a.keys[i], b.keys[i]];
      if (x === null && y === null) continue;
      if (x === null) return 1; // boşlar her iki yönde de sonda
      if (y === null) return -1;
      const c = compare(x, y);
      if (c) return c * keys[i].dir;
    }
    return (a.row.sort_order || 0) - (b.row.sort_order || 0) || a.row.id - b.row.id;
  }).map((x) => x.row);
}

/** Görünümün satırları: süzgeç + arama + sıralama. */
export function applyView(rows = [], view = {}, properties = [], refs = {}, { query = "", now = new Date() } = {}) {
  const filters = (view.filters || []).filter(filterReady);
  const words = lower(query).split(/\s+/).filter(Boolean);
  const all = [TITLE, ...properties];
  const kept = rows.filter((row) => {
    if (filters.length) {
      const test = (f) => matchesFilter(row, f, properties, refs, now);
      if (!(view.match === "any" ? filters.some(test) : filters.every(test))) return false;
    }
    if (!words.length) return true;
    const text = lower(all.map((p) => textOf(row, p, refs)).join(" "));
    return words.every((w) => text.includes(w));
  });
  return sortRows(kept, view.sorts, properties, refs);
}

/* --------------------------------- gruplama --------------------------------- */

export const GROUPABLE = ["select", "status", "multi", "person", "team", "checkbox"];
/** Panonun sütunu: görünümde seçili, yoksa ilk durum / seçim özelliği. */
export const boardProperty = (view, properties = []) => {
  const chosen = properties.find((p) => p.id === view?.group && GROUPABLE.includes(p.type));
  return chosen || ["status", "select", "checkbox", "person", "team", "multi"].map((t) => properties.find((p) => p.type === t)).find(Boolean) || null;
};
export const dateProperty = (view, properties = []) => properties.find((p) => p.id === view?.date && DATE_TYPES.includes(p.type)) || properties.find((p) => p.type === "date") || null;

/** [{ key, label, color, value, rows }]; key "" boş değerlerdir. Çok değerli satır her grubunda görünür. */
export function groupRows(rows = [], property, refs = {}, { showEmpty = true } = {}) {
  if (!property) return [{ key: "", label: "", rows, value: null }];
  const groups = new Map();
  const add = (key, label, color, value) => { if (!groups.has(key)) groups.set(key, { key, label, color, value, rows: [] }); return groups.get(key); };
  if (OPTION_TYPES.includes(property.type)) property.options.forEach((o) => add(o.id, o.name, o.color, o.id));
  if (property.type === "checkbox") { add("0", "İşaretsiz", "gray", null); add("1", "İşaretli", "green", true); }
  const none = { key: "", label: `${property.name} yok`, color: "gray", value: null, rows: [] };
  for (const row of rows) {
    const value = valueOf(row, property);
    if (property.type === "checkbox") { groups.get(value ? "1" : "0").rows.push(row); continue; }
    const ids = isEmpty(value) ? [] : [].concat(value);
    if (!ids.length) { none.rows.push(row); continue; }
    ids.forEach((id) => add(String(id), OPTION_TYPES.includes(property.type) ? optionOf(property, id)?.name || "?" : refName(property, id, refs), "gray", id).rows.push(row));
  }
  const list = [...groups.values()];
  if (!OPTION_TYPES.includes(property.type) && property.type !== "checkbox") list.sort((a, b) => a.label.localeCompare(b.label, "tr"));
  const out = none.rows.length || (showEmpty && property.type !== "checkbox") ? [none, ...list] : list;
  return showEmpty ? out : out.filter((g) => g.rows.length);
}

/** Kart başka gruba bırakılınca yazılacak değer. Çoklu değerde yalnız eski grup yenisiyle değişir. */
export function moveValue(row, property, fromKey, group) {
  if (["multi", "person", "team"].includes(property.type)) {
    const rest = [].concat(row.props?.[property.id] || []).filter((v) => String(v) !== String(fromKey));
    const next = group.value == null ? rest : [...new Set([...rest, group.value])];
    return next.length ? next : null;
  }
  return group.value;
}

/** Süzgeçli / gruplu görünümde eklenen satır o görünümde kalsın diye baştan dolu değerler. */
export function presetFor(view = {}, properties = [], extra = {}) {
  const out = {};
  if (view.match !== "any") {
    for (const f of (view.filters || []).filter(filterReady)) {
      const p = properties.find((x) => x.id === f.prop);
      if (!p) continue;
      if (f.op === "checked") out[p.id] = true;
      else if (f.op === "is" && filterKind(p.type) === "choice") { const first = [].concat(f.value)[0]; out[p.id] = p.type === "select" || p.type === "status" ? first : [first]; }
      else if (f.op === "is" && p.type === "number") out[p.id] = parseNumber(f.value);
      else if (f.op === "is" && p.type === "date") out[p.id] = f.value;
      else if (f.op === "today" && p.type === "date") out[p.id] = dayKey(new Date());
    }
  }
  return { ...out, ...extra };
}

/* -------------------------------- alt toplam -------------------------------- */

export const calcsFor = (type) => [
  { key: "none", label: "Yok" }, { key: "count", label: "Satır sayısı" }, { key: "filled", label: "Dolu" }, { key: "empty", label: "Boş" }, { key: "unique", label: "Farklı değer" },
  ...(type === "number" ? [{ key: "sum", label: "Toplam" }, { key: "avg", label: "Ortalama" }, { key: "min", label: "En küçük" }, { key: "max", label: "En büyük" }] : []),
  ...(type === "checkbox" ? [{ key: "checked", label: "İşaretli" }, { key: "percent_checked", label: "İşaretli yüzdesi" }] : []),
];
/** Tam sayı üzerinden toplar (0,1 + 0,2 = 0,3). */
export const sumOf = (values) => values.reduce((n, v) => n + Math.round(v * 10000), 0) / 10000;
export function aggregate(rows = [], property, calc, refs = {}) {
  if (!property || !calc || calc === "none") return "";
  const label = calcsFor(property.type).find((c) => c.key === calc)?.label || "";
  const values = rows.map((r) => valueOf(r, property));
  const filled = values.filter((v) => !isEmpty(v));
  const say = (text) => `${label}: ${text}`;
  if (calc === "count") return say(rows.length.toLocaleString(LOCALE));
  if (calc === "filled" || calc === "checked") return say(filled.length.toLocaleString(LOCALE));
  if (calc === "empty") return say((values.length - filled.length).toLocaleString(LOCALE));
  if (calc === "unique") return say(new Set(rows.map((r) => textOf(r, property, refs)).filter(Boolean)).size.toLocaleString(LOCALE));
  if (calc === "percent_checked") return say(`%${rows.length ? Math.round((filled.length / rows.length) * 100) : 0}`);
  if (property.type !== "number") return "";
  if (!filled.length) return say("—");
  const n = calc === "sum" ? sumOf(filled) : calc === "avg" ? Math.round((sumOf(filled) / filled.length) * 100) / 100 : calc === "min" ? Math.min(...filled) : Math.max(...filled);
  return say(formatNumber(n, property.format));
}

/* --------------------------------- takvim --------------------------------- */

/** Pazartesiyle başlayan 6 haftalık ay ızgarası: [{ key, day, inMonth, today }] */
export function monthDays(year, month, now = new Date()) {
  const first = weekStart(new Date(year, month, 1));
  const weeks = Math.ceil(((new Date(year, month, 1).getDay() + 6) % 7 + new Date(year, month + 1, 0).getDate()) / 7);
  return Array.from({ length: weeks * 7 }, (_, i) => {
    const d = new Date(first.getFullYear(), first.getMonth(), first.getDate() + i);
    return { key: dayKey(d), day: d.getDate(), inMonth: d.getMonth() === ((month % 12) + 12) % 12, today: dayKey(d) === dayKey(now) };
  });
}
/** Gün taşınınca saat korunur. */
export const moveToDay = (value, day) => `${day}${String(value || "").length > 10 ? String(value).slice(10) : ""}`;

/* ---------------------------------- sütunlar ---------------------------------- */

/** Görünümün sütun sırası ve görünürlüğü; başlık her zaman ilk ve görünür. */
export function viewColumns(view = {}, properties = []) {
  const order = (view.order || []).filter((id) => id !== "title");
  const at = (id) => { const i = order.indexOf(id); return i < 0 ? order.length + properties.findIndex((p) => p.id === id) : i; };
  const hidden = new Set(view.hidden || []);
  return [...properties].sort((a, b) => at(a.id) - at(b.id)).map((p) => ({ ...p, hidden: hidden.has(p.id) }));
}

/** Tür değişince eldeki değerler yeni türe çevrilir: { property, values: Map(rowId → değer) }. */
export function convertProperty(property, type, rows = [], refs = {}) {
  const next = { id: property.id, name: property.name, type };
  if (type === "number") next.format = "plain";
  if (OPTION_TYPES.includes(type)) next.options = OPTION_TYPES.includes(property.type) ? property.options : [];
  const values = new Map();
  if (READ_ONLY_TYPES.includes(type)) return { property: next, values };
  for (const row of rows) {
    const value = valueOf(row, property);
    if (isEmpty(value) && property.type !== "checkbox") continue;
    if (OPTION_TYPES.includes(property.type) && OPTION_TYPES.includes(type)) { values.set(row.id, type === "multi" ? [].concat(value) : [].concat(value)[0]); continue; }
    const text = property.type === "number" && type !== "number" ? String(value).replace(".", ",") : DATE_TYPES.includes(property.type) ? String(value) : textOf(row, property, refs);
    values.set(row.id, readCell(next, text));
  }
  return { property: next, values };
}

/** Metinden hücre değeri; seçenek yoksa property.options'a eklenir (içe aktarma). Okunamazsa null. */
export function readCell(property, text) {
  const s = String(text ?? "").trim();
  if (!s) return null;
  const { type } = property;
  if (type === "number") return parseNumber(s);
  if (type === "date") return parseDate(s);
  if (type === "checkbox") return /^(evet|e|true|1|x|✓|☑|yes|doğru|var)$/i.test(s) ? true : null;
  if (type === "url") { const url = /^https?:\/\//i.test(s) ? s : /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(s) ? `https://${s}` : null; return url && !/[\s<>"']/.test(url) ? url : null; }
  if (type === "email") return /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(s) ? s : null;
  if (type === "phone") return /^[+\d][\d\s()./-]{2,}$/.test(s) ? s : null;
  if (OPTION_TYPES.includes(type)) {
    const names = type === "multi" ? s.split(/[,;]/).map((x) => x.trim()).filter(Boolean) : [s];
    const ids = names.map((name) => {
      const clean = name.slice(0, 80);
      let option = property.options.find((o) => lower(o.name) === lower(clean));
      if (!option) { option = { id: newId("o", property.options.map((o) => o.id)), name: clean, color: nextColor(property.options) }; property.options = [...property.options, option]; }
      return option.id;
    });
    return type === "multi" ? [...new Set(ids)] : ids[0];
  }
  if (type === "person" || type === "team" || READ_ONLY_TYPES.includes(type)) return null;
  return s.slice(0, 2000);
}

/* ----------------------------------- CSV ----------------------------------- */

/** Ayırıcıyı (; , sekme) ilk satırdan bulur; tırnaklı hücre ve satır içi yeni satır desteklenir. */
export function parseCsv(input = "") {
  const text = String(input).replace(/^\ufeff/, "").replace(/^sep=(.)\r?\n/i, "");
  let quoted = false;
  const seen = { ";": 0, ",": 0, "\t": 0 };
  for (const ch of text) {
    if (ch === "\"") quoted = !quoted;
    else if (!quoted && ch === "\n") break;
    else if (!quoted && ch in seen) seen[ch] += 1;
  }
  const sep = Object.keys(seen).sort((a, b) => seen[b] - seen[a])[0];
  const rows = [];
  let row = [];
  let cell = "";
  quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch !== "\"") cell += ch;
      else if (text[i + 1] === "\"") { cell += "\""; i += 1; }
      else quoted = false;
    } else if (ch === "\"" && !cell) quoted = true;
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean));
}

/** Tablolama programında formül gibi çalışacak metin zararsızlaştırılır; yalnız hücrenin tamamı sayı ya da telefonsa dokunulmaz. */
const PLAIN_NUMBER = /^[+-]?\d[\d.,]*$/;
const PLAIN_PHONE = /^\+[\d(][\d ()-]*$/;
const csvSafe = (s) => (/^\s*[=@+-]|^[\t\r]/.test(s) && !PLAIN_NUMBER.test(s) && !PLAIN_PHONE.test(s) ? `'${s}` : s);
const csvCell = (value) => { const s = csvSafe(String(value ?? "")); return /[;"\n\r]/.test(s) || s !== s.trim() ? `"${s.replace(/"/g, "\"\"")}"` : s; };
export function toCsv(rows = [], columns = [], refs = {}) {
  const plain = (row, p) => {
    const value = valueOf(row, p);
    if (isEmpty(value)) return "";
    if (p.type === "number") return String(value).replace(".", ",");
    if (DATE_TYPES.includes(p.type)) { const [d, t] = String(value).split("T"); return `${d.split("-").reverse().join(".")}${t ? ` ${t.slice(0, 5)}` : ""}`; }
    return textOf(row, p, refs);
  };
  const lines = [[TITLE, ...columns].map((p) => csvCell(p.name)).join(";")];
  rows.forEach((row) => lines.push([csvCell(row.title), ...columns.map((p) => csvCell(plain(row, p)))].join(";")));
  return `\ufeff${lines.join("\r\n")}\r\n`;
}

/** Sütunun içeriğinden tür tahmini. */
export function guessType(values = []) {
  const filled = values.map((v) => String(v ?? "").trim()).filter(Boolean);
  if (!filled.length) return "text";
  const all = (fn) => filled.every(fn);
  if (all((v) => parseDate(v))) return "date";
  if (all((v) => /^(evet|hayır|true|false|x|✓)$/i.test(v))) return "checkbox";
  if (all((v) => readCell({ type: "email" }, v))) return "email";
  if (all((v) => /^https?:\/\//i.test(v))) return "url";
  if (all((v) => /^(\+|0)[\d\s()-]{9,}$/.test(v))) return "phone";
  if (all((v) => parseNumber(v) != null)) return "number";
  const unique = new Set(filled.map(lower)).size;
  return filled.length >= 4 && unique <= Math.min(12, filled.length / 2) && all((v) => v.length <= 40) ? "select" : "text";
}

/**
 * CSV'den satırlar. Adı aynı olan sütun mevcut özelliğe yazılır, yenileri açılır.
 * Dönen: { properties, rows: [{ title, props }], added: [ad], skipped: okunamayan hücre sayısı }
 */
export function csvToRows(table = [], existing = [], { max = 5000 } = {}) {
  const [header = [], ...body] = table;
  const properties = existing.map((p) => ({ ...p }));
  const lines = body.slice(0, max);
  const added = [];
  const titleAt = Math.max(0, header.findIndex((h) => ["ad", "adı", "isim", "başlık", "name", "title"].includes(lower(h))));
  const columns = header.map((name, i) => {
    if (i === titleAt) return null;
    const clean = (name || `Sütun ${i + 1}`).slice(0, 60);
    const hit = properties.find((p) => lower(p.name) === lower(clean));
    if (hit) return hit;
    if (properties.length >= 50) return null;
    const cells = lines.map((r) => r[i]);
    const type = guessType(cells);
    const property = { id: newId("p", properties.map((p) => p.id)), name: clean, type };
    if (type === "number") property.format = cells.some((c) => /₺|TL/i.test(c || "")) ? "try" : cells.some((c) => /%/.test(c || "")) ? "percent" : "plain";
    if (OPTION_TYPES.includes(type)) property.options = [];
    properties.push(property);
    added.push(clean);
    return property;
  });
  let skipped = 0;
  const rows = lines.map((line) => {
    const props = {};
    columns.forEach((property, i) => {
      const raw = String(line[i] ?? "").trim().replace(/^'(?=\s*[=@+-])/, "");
      if (!property || !raw || READ_ONLY_TYPES.includes(property.type)) return;
      const value = readCell(property, raw);
      if (value != null) props[property.id] = value;
      else if (!(property.type === "checkbox")) skipped += 1;
    });
    return { title: String(line[titleAt] ?? "").replace(/^'(?=\s*[=@+-])/, "").slice(0, 200), props };
  });
  return { properties, used: columns.filter(Boolean).map((p) => p.id), rows, added, skipped, truncated: Math.max(0, body.length - lines.length) };
}
