// Muhasebe defterlerinin saf yardımcıları (site ve masaüstünde aynı dosya):
// hızlı giriş, banka ekstresi okuma, kategori kuralları, süzgeç, hatırlatma metni.
import { kurus } from "./invoiceMath";

export const lower = (s) => String(s ?? "").toLocaleLowerCase("tr-TR");
export const partyKey = (s) => lower(String(s ?? "").trim().replace(/\s+/g, " "));
const pad = (n) => String(n).padStart(2, "0");
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => iso(new Date());
export const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
export const addMonths = (day, n) => {
  const [y, m, d] = day.split("-").map(Number);
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
};
export const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
export const newKey = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
export const sum = (list, key) => list.reduce((s, x) => s + kurus(key ? x[key] : x), 0) / 100;

export const METHODS = [["bank", "Banka / EFT"], ["cash", "Nakit"], ["card", "Kredi kartı"], ["other", "Diğer"]];
export const methodLabel = (key) => METHODS.find(([k]) => k === key)?.[1] || "";
export const dueLabel = (due, now = today()) => {
  if (!due) return "Vadesiz";
  const n = daysBetween(now, due);
  return n < 0 ? `${-n} gün gecikti` : n === 0 ? "Bugün" : n === 1 ? "Yarın" : `${n} gün kaldı`;
};

/* ------------------------------------ tutar ------------------------------------ */

/** Formdaki tutar: "1.250,50" · "1250,5" · "1.250" · "1250.5". Okunamayan ya da belirsiz ("1,250") → NaN; boş → null. */
export function readAmount(value) {
  if (typeof value === "number") return Number.isFinite(value) ? Math.round(value * 100) / 100 : NaN;
  const s = String(value ?? "").replace(/[₺\s]|tl/gi, "");
  if (!s) return null;
  let n = NaN;
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s) || /^-?\d+(,\d{1,2}|,\d{4,})?$/.test(s)) n = Number(s.replace(/\./g, "").replace(",", "."));
  else if (/^-?\d{1,3}(,\d{3})+\.\d+$/.test(s)) n = Number(s.replace(/,/g, ""));
  else if (/^-?\d+\.\d+$/.test(s)) n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}
export const amountText = (v) => (v == null || v === "" ? "" : String(v).replace(".", ","));

/** Sütundaki sayıların yazımı: "tr" (1.250,50) ya da "en" (1,250.50). */
export function numberStyle(values) {
  let tr = 0;
  let en = 0;
  for (const v of values) {
    const s = String(v ?? "").trim();
    if (/,\d{1,2}\D*$/.test(s)) tr += 1;
    else if (/\.\d{1,2}\D*$/.test(s)) en += 1;
  }
  return en > tr ? "en" : "tr";
}
/** Ekstre hücresi → sayı. "1.250,00-", "(45,00)", "−12,5 TL" ve "+100" okunur; boş → null. */
export function statementAmount(value, style = "tr") {
  if (typeof value === "number") return value;
  let s = String(value ?? "").replace(/[₺\s\u00a0]|TRY|TL/gi, "").replace(/[−–]/g, "-");
  if (!s || s === "-") return null;
  const negative = /^\(.*\)$/.test(s) || s.startsWith("-") || s.endsWith("-");
  s = s.replace(/[()+-]/g, "");
  if (!/^[\d.,]+$/.test(s)) return NaN;
  s = style === "en" ? s.replace(/,/g, "") : /,/.test(s) || /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, "").replace(",", ".") : s;
  const n = Number(s);
  return Number.isFinite(n) ? Math.round((negative ? -n : n) * 100) / 100 : NaN;
}

/* ------------------------------------ tarih ------------------------------------ */

const MONTHS = ["ocak", "şubat", "mart", "nisan", "mayıs", "haziran", "temmuz", "ağustos", "eylül", "ekim", "kasım", "aralık"];
const monthOf = (word) => { const w = lower(word); return w.length < 3 ? -1 : MONTHS.findIndex((m) => m === w || m.slice(0, 3) === w); };
const makeDate = (y, m, d) => {
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCMonth() === m - 1 && date.getUTCDate() === d && y > 1990 && y < 2100 ? date.toISOString().slice(0, 10) : null;
};
/** Ekstre tarihi: 05.10.2026 · 5/10/26 · 2026-10-05 · 5 Eki 2026 · Excel gün sayısı. */
export function statementDate(value) {
  const s = String(value ?? "").trim();
  let m = s.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
  if (m) return makeDate(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-./](\d{1,2})[-./](\d{4}|\d{2})(?!\d)/);
  if (m) {
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    return makeDate(y, +m[2], +m[1]) || makeDate(y, +m[1], +m[2]);
  }
  m = s.match(/^(\d{1,2})[\s-]+(\p{L}+)[\s-]+(\d{4}|\d{2})/u);
  if (m && monthOf(m[2]) >= 0) return makeDate(m[3].length === 2 ? 2000 + +m[3] : +m[3], monthOf(m[2]) + 1, +m[1]);
  if (/^\d{5}(\.\d+)?$/.test(s) && +s > 30000 && +s < 70000) return new Date(Date.UTC(1899, 11, 30) + Math.floor(+s) * 86400000).toISOString().slice(0, 10);
  return null;
}

/* --------------------------------- hızlı giriş --------------------------------- */

const WEEKDAYS = ["pazar", "pazartesi", "salı", "çarşamba", "perşembe", "cuma", "cumartesi"];
const INCOME_WORDS = /(^|\s)(gelir|tahsilat|tahsil|aldım|geldi|yattı)(?=\s|$)/;
const EXPENSE_WORDS = /(^|\s)(gider|ödedim|ödeme yaptım|harcadım|çıktı)(?=\s|$)/;
const METHOD_WORDS = [["cash", /(^|\s)nakit(?=\s|$)/], ["card", /(^|\s)(kredi kartı|kartla|kart)(?=\s|$)/], ["bank", /(^|\s)(eft|havale|fast|bankadan)(?=\s|$)/]];
const cut = (s, re) => s.replace(re, " ");

/**
 * "2500 saha kirası dün" → { amount, type, description, entry_date, … }.
 * Tanınanlar: + ya da "tahsilat" (gelir), dün / 15 ekim / 15.10 / cuma, nakit / kart / eft,
 * @cari, #etiket, %20 (KDV), "vade 15.11" (bekleyen). Tutar yoksa null.
 */
export function parseQuick(input, { categories = { income: [], expense: [] }, parties = [], now = today() } = {}) {
  let s = ` ${String(input || "").trim()} `;
  const out = { type: "expense", entry_date: now, due_date: null, status: "paid", method: "cash", vat_rate: 0, category: "", party: "", tags: [] };
  s = s.replace(/\s#([\p{L}\d_-]+)/gu, (_, tag) => { out.tags.push(tag); return " "; });
  // Kayıtlı cari: @Yıldız Halı Saha (en uzun eşleşme) · yeni cari: @"Yeni Firma" ya da @Firma
  const at = s.search(/\s@[^"]/);
  if (at >= 0) {
    const tail = lower(s.slice(at + 2));
    const known = parties.filter((p) => p && tail.startsWith(`${lower(p)} `)).sort((a, b) => b.length - a.length)[0];
    if (known) { out.party = known; s = `${s.slice(0, at)} ${s.slice(at + 2 + known.length)}`; }
  }
  s = s.replace(/\s@(?:"([^"]+)"|([^\s,]+))/u, (_, a, b) => { const name = (a || b).trim(); const near = a ? [] : parties.filter((p) => lower(p).startsWith(`${lower(name)} `)); out.party = near.length === 1 ? near[0] : name; return " "; });
  s = s.replace(/\s(?:kdv\s*%?|%)\s*(\d{1,2})(?=\s)/i, (all, r) => { if (![0, 1, 10, 20].includes(+r)) return all; out.vat_rate = +r; return " "; });

  const year = +now.slice(0, 4);
  const readDay = (text) => {
    let m = text.match(/^(\d{1,2})[./](\d{1,2})(?:[./](\d{4}|\d{2}))?$/);
    if (m) return makeDate(m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : year, +m[2], +m[1]);
    m = text.match(/^(\d{1,2})\s+(\p{L}+)$/u);
    return m && monthOf(m[2]) >= 0 ? makeDate(year, monthOf(m[2]) + 1, +m[1]) : null;
  };
  const DAY = "(\\d{1,2}[./]\\d{1,2}(?:[./]\\d{2,4})?|\\d{1,2}\\s+(?:oca|şub|mar|nis|may|haz|tem|ağu|eyl|eki|kas|ara)\\p{L}*)";
  let due = null;
  s = s.replace(new RegExp(`\\svade(?:si|li)?\\s+${DAY}(?=\\s)`, "iu"), (all, d) => { due = readDay(lower(d)); return due ? " " : all; });
  if (due && due < now) due = addMonths(due, 12);
  let date = null;
  const words = lower(s);
  const relative = [[/(^|\s)(evvelsi gün|önceki gün)(?=\s|$)/, -2], [/(^|\s)dün(?=\s|$)/, -1], [/(^|\s)bugün(?=\s|$)/, 0], [/(^|\s)yarın(?=\s|$)/, 1]].find(([re]) => re.test(words));
  if (relative) { date = addDays(now, relative[1]); s = cut(lower(s) === s ? s : s, new RegExp(relative[0].source, "iu")); } else {
    s = s.replace(new RegExp(`\\s${DAY}(?=\\s)`, "iu"), (all, d) => { date = readDay(lower(d)); return date ? " " : all; });
    if (!date) {
      const wd = WEEKDAYS.findIndex((w) => new RegExp(`(^|\\s)${w}(?=\\s|$)`).test(words));
      if (wd >= 0) { const back = (new Date(`${now}T00:00:00Z`).getUTCDay() - wd + 7) % 7; date = addDays(now, -back); s = cut(s, new RegExp(`(^|\\s)${WEEKDAYS[wd]}(?=\\s|$)`, "iu")); }
    }
  }

  let amount = null;
  s = s.replace(/\s([+-]?)(\d[\d.,]*)\s?(bin|k|₺|tl|lira)?(?=\s)/iu, (all, sign, num, unit) => {
    const n = readAmount(num.replace(/[.,]$/, ""));
    if (!(n > 0)) return all;
    amount = /^(bin|k)$/i.test(unit || "") ? Math.round(n * 100000) / 100 : n;
    if (sign === "+") out.type = "income";
    return " ";
  });
  if (amount == null) return null;
  const rest = lower(s);
  if (INCOME_WORDS.test(rest)) out.type = "income";
  else if (EXPENSE_WORDS.test(rest)) out.type = "expense";
  for (const [method, re] of METHOD_WORDS) if (re.test(rest)) { out.method = method; s = cut(s, new RegExp(re.source, "iu")); break; }
  const description = s.replace(/(^|\s)(gelir|gider)(?=\s|$)/iu, " ").replace(/\s+/g, " ").trim();
  out.amount = amount;
  out.description = description ? description[0].toLocaleUpperCase("tr-TR") + description.slice(1) : "";
  if (due) Object.assign(out, { status: "pending", due_date: due });
  if (date) {
    if (date > now && !due) Object.assign(out, { status: "pending", due_date: date }); else out.entry_date = date;
  }
  const hay = lower(description);
  const list = [...new Set(categories[out.type] || [])].filter(Boolean).sort((a, b) => b.length - a.length);
  out.category = list.find((c) => hay.includes(lower(c))) || list.find((c) => lower(c).split(/[\s/]+/).some((w) => w.length > 3 && !["diğer", "gelir", "gider", "ücreti"].includes(w) && hay.includes(w))) || "";
  return out;
}

/* ----------------------------- banka ekstresi okuma ----------------------------- */

export const IMPORT_FIELDS = [
  ["date", "Tarih"], ["description", "Açıklama"], ["amount", "Tutar (+ giriş, − çıkış)"], ["debit", "Çıkan (borç)"], ["credit", "Giren (alacak)"], ["document_no", "Belge / dekont no"], ["party", "Karşı taraf"],
];
const HEADER_WORDS = {
  date: ["işlem tarihi", "tarih", "date", "valör"], description: ["açıklama", "aciklama", "işlem açıklaması", "description", "işlem", "detay"], amount: ["işlem tutarı", "tutar", "amount", "miktar"],
  debit: ["borç", "borc", "çıkan", "çekilen", "gider", "debit"], credit: ["alacak", "giren", "yatan", "gelir", "credit"], document_no: ["dekont", "referans", "fiş no", "belge", "işlem no"], party: ["karşı", "gönderen", "alıcı", "unvan"],
};
/** Başlık satırını ve sütunları bulur: { header: satır | -1, columns: { date: 0, … } }. */
export function suggestMapping(rows) {
  let best = { header: -1, columns: {}, score: 0 };
  rows.slice(0, 40).forEach((row, r) => {
    const columns = {};
    const cells = row.map((c) => lower(c).trim());
    for (const [field, words] of Object.entries(HEADER_WORDS)) {
      for (const w of words) {
        const at = cells.findIndex((c, i) => c && c.length < 40 && (c === w || c.startsWith(`${w} `) || c.startsWith(`${w}(`) || (w.length > 5 && c.includes(w))) && !Object.values(columns).includes(i));
        if (at >= 0) { columns[field] = at; break; }
      }
    }
    const score = Object.keys(columns).length + (columns.date != null ? 2 : 0);
    if (columns.date != null && (columns.amount != null || columns.debit != null || columns.credit != null) && score > best.score) best = { header: r, columns, score };
  });
  if (best.header >= 0) {
    const { columns } = best;
    if (columns.amount != null) { delete columns.debit; delete columns.credit; }
    return { header: best.header, columns };
  }
  // Başlıksız dosya: içeriğe bak (ilk tarihli sütun, son sayısal sütunlardan ilki, en uzun metin).
  const sample = rows.slice(0, 30);
  const width = Math.max(0, ...sample.map((r) => r.length));
  const share = (c, test) => sample.filter((r) => test(r[c])).length / Math.max(1, sample.length);
  const columns = {};
  for (let c = 0; c < width; c += 1) {
    if (columns.date == null && share(c, (v) => statementDate(v)) > 0.5) columns.date = c;
    else if (columns.amount == null && share(c, (v) => v !== "" && v != null && !statementDate(v) && Number.isFinite(statementAmount(v))) > 0.5) columns.amount = c;
  }
  const texts = Array.from({ length: width }, (_, c) => [c, sample.reduce((n, r) => n + String(r[c] ?? "").length, 0)]).filter(([c]) => c !== columns.date && c !== columns.amount).sort((a, b) => b[1] - a[1]);
  if (texts[0]?.[1]) columns.description = texts[0][0];
  return { header: -1, columns };
}

/** Eşlenen satırlar: { line, date, amount, description, …, error }. invert: kart ekstresinde harcama artı yazılır. */
export function statementRows(rows, { header = -1, columns = {}, invert = false }) {
  const body = rows.map((row, i) => ({ row, line: i + 1 })).slice(header + 1);
  const at = (row, field) => (columns[field] == null || columns[field] === "" ? "" : row[columns[field]] ?? "");
  const style = numberStyle(body.flatMap(({ row }) => [at(row, "amount"), at(row, "debit"), at(row, "credit")]));
  const out = [];
  for (const { row, line } of body) {
    const date = statementDate(at(row, "date"));
    let amount = statementAmount(at(row, "amount"), style);
    if (columns.amount == null || columns.amount === "") {
      const debit = statementAmount(at(row, "debit"), style);
      const credit = statementAmount(at(row, "credit"), style);
      amount = credit || debit ? (Math.abs(credit || 0) - Math.abs(debit || 0)) : credit ?? debit;
      if (Number.isNaN(credit) || Number.isNaN(debit)) amount = NaN;
    }
    // Boş satır, dip toplam ve "devreden bakiye" gibi tarihsiz satırlar sessizce geçilir.
    if (!date && (amount == null || Number.isNaN(amount) || !String(at(row, "date")).trim())) continue;
    const description = String(at(row, "description")).replace(/\s+/g, " ").trim().slice(0, 255);
    const error = !date ? "Tarih okunamadı" : amount == null || Number.isNaN(amount) ? "Tutar okunamadı" : amount === 0 ? "Tutar sıfır" : "";
    out.push({ line, date, amount: error ? null : Math.round((invert ? -amount : amount) * 100) / 100, description, document_no: String(at(row, "document_no")).trim().slice(0, 60), party: String(at(row, "party")).trim().slice(0, 120), category: "", error });
  }
  return out;
}

/** Kayıtlı kurallar: açıklamada geçen metne göre kategori ve cari. İlk uyan kural geçerli. */
export function applyRules(row, rules = []) {
  const hay = lower(row.description);
  const type = row.amount > 0 ? "income" : "expense";
  const rule = rules.find((r) => (!r.type || r.type === type) && hay.includes(lower(r.contains)));
  return rule ? { ...row, category: row.category || rule.category || "", party: row.party || rule.party || "", rule: rule.contains } : row;
}

/* ------------------------------------ süzgeç ------------------------------------ */

export const EMPTY_FILTER = { min: "", max: "", party: "", method: "", tag: "", project: "", source: "" };
export const activeFilterCount = (f = {}) => Object.keys(EMPTY_FILTER).filter((k) => f[k]).length;
export function advancedFilter(entries, f = {}) {
  if (!activeFilterCount(f)) return entries;
  const min = readAmount(f.min);
  const max = readAmount(f.max);
  const party = partyKey(f.party);
  return entries.filter((e) => (!(min > 0) || e.amount >= min) && (!(max > 0) || e.amount <= max)
    && (!party || partyKey(e.party).includes(party)) && (!f.method || e.method === f.method) && (!f.tag || (e.tags || []).includes(f.tag))
    && (!f.project || (f.project === "none" ? !e.project_id : String(e.project_id) === String(f.project)))
    && (!f.source || (f.source === "invoice" ? e.invoice_id : f.source === "recurring" ? e.recurring_id : f.source === "installment" ? e.installment_group : e.file_count > 0)));
}

/* --------------------------------- ödeme hatırlatma --------------------------------- */

const moneyText = (v) => `${(Number(v) || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL`;
const dayText = (d) => { const [y, m, g] = d.split("-"); return `${g}.${m}.${y}`; };

export function reminderText({ party, contact = "", open = [], company = {} }) {
  const list = open.filter((o) => o.type === "income");
  const late = list.filter((o) => o.overdue);
  const lines = (late.length ? late : list).slice(0, 8);
  const total = sum(late.length ? late : list, "amount");
  return [
    `Merhaba${contact ? ` ${contact}` : ""},`, "",
    late.length ? `${party} için vadesi geçen ${moneyText(total)} tutarında ödeme görünüyor:` : `${party} için ${moneyText(total)} tutarında açık bakiye bulunuyor:`,
    ...lines.map((o) => `• ${o.title} — ${moneyText(o.amount)} (vade ${dayText(o.due_date)})`), "",
    ...(company.iban ? [`IBAN: ${formatIban(company.iban)}`, ...(company.name ? [`Alıcı: ${company.name}`] : []), ""] : []),
    "Ödemeyi yaptıysanız bu mesajı dikkate almayın. Teşekkürler.",
  ].join("\n");
}
export const formatIban = (v) => String(v || "").replace(/\s+/g, "").replace(/(.{4})(?=.)/g, "$1 ");
/** Telefon → WhatsApp bağlantısı; numara yoksa kişi seçtiren bağlantı. */
export function whatsappLink(phone, text) {
  let d = String(phone || "").replace(/\D/g, "").replace(/^00/, "");
  if (d.length === 11 && d.startsWith("0")) d = `90${d.slice(1)}`; else if (d.length === 10) d = `90${d}`;
  return `https://wa.me/${d.length >= 11 ? d : ""}?text=${encodeURIComponent(text)}`;
}

/** Ekstre CSV'si → satırlar. Ayraç ilk satırdan değil çoğunluktan bulunur (üstte hesap bilgisi satırları olabilir). */
export function readCsv(source) {
  const src = String(source || "").replace(/^\ufeff/, "");
  const lines = src.split(/\r?\n/).slice(0, 60).filter((l) => l.trim());
  const share = (ch) => lines.filter((l) => l.split(ch).length > 2).length / Math.max(1, lines.length);
  const delimiter = share("\t") > 0.3 ? "\t" : share(";") > 0.3 ? ";" : ",";
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (src[i + 1] === '"') { cell += '"'; i += 1; } else quoted = false;
    } else if (ch === '"' && !cell) quoted = true;
    else if (ch === delimiter) { row.push(cell); cell = ""; } else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; } else if (ch !== "\r") cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/** Tablo modeli (Excel) → satırlar; ilk dolu sayfa okunur. */
export function bookRows(book) {
  const sheet = book.sheets.find((s) => Object.keys(s.cells || {}).length) || book.sheets[0];
  const rows = [];
  for (const [key, cell] of Object.entries(sheet.cells || {})) {
    const m = key.match(/^([A-Z]+)(\d+)$/);
    if (!m) continue;
    const c = [...m[1]].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
    const v = String(cell?.v ?? "");
    (rows[+m[2] - 1] = rows[+m[2] - 1] || [])[c] = v.startsWith("'") ? v.slice(1) : v;
  }
  return Array.from({ length: rows.length }, (_, i) => Array.from(rows[i] || [], (v) => v ?? ""));
}
