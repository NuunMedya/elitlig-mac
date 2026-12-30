// Projeler: ekrandan bağımsız hesaplar (son görüşme, arama, yinelenen kişi,
// arama sırası, proje sağlığı, haftalık plan, durum raporu, süre). Yan etkisi ve
// içe aktarması yoktur; site ve Mac uygulaması birebir aynı dosyayı kullanır.

const DAY = 86400000;
const pad = (n) => String(n).padStart(2, "0");
export const dayOf = (value) => {
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? "" : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
export const addDays = (day, n) => { const d = new Date(`${day}T12:00:00`); d.setDate(d.getDate() + n); return dayOf(d); };
export const daysBetween = (a, b) => Math.round((new Date(`${b}T12:00:00`) - new Date(`${a}T12:00:00`)) / DAY);
/** Karşılaştırma için sadeleştirir: Türkçe küçük harf, ı → i. */
export const fold = (v) => String(v ?? "").toLocaleLowerCase("tr-TR").replace(/ı/g, "i").replace(/\u0307/g, "").trim();
export const sumMoney = (values) => Math.round(values.reduce((n, v) => n + Math.round((Number(v) || 0) * 100), 0)) / 100;
const CLOSED = new Set(["done", "skipped"]);
const isOpen = (s) => !CLOSED.has(s.status);
const isSystem = (a) => a.type === "status" || a.type === "system";
const byTimeDesc = (a, b) => String(b.occurred_at || "").localeCompare(String(a.occurred_at || "")) || b.id - a.id;

/* ------------------------------- görüşme notları ------------------------------- */

/** Kişi başına görüşmeler (yeni → eski, sistem kayıtları hariç): Map(lead_id → kayıtlar). */
export function conversationsByLead(activities = []) {
  const map = new Map();
  [...activities].filter((a) => a.lead_id != null && !isSystem(a)).sort(byTimeDesc).forEach((a) => {
    const id = Number(a.lead_id);
    if (!map.has(id)) map.set(id, []);
    map.get(id).push(a);
  });
  return map;
}

/** Listede gösterilecek not: aramayla eşleşen ilk görüşme; yoksa son görüşme. */
export function rowNote(lead, conversations = [], q = "") {
  const n = fold(q);
  const last = conversations[0] || lead.last_note || null;
  if (!n) return { note: last, matched: false };
  const hit = conversations.find((a) => fold(a.note).includes(n)) || (fold(lead.last_note?.note).includes(n) ? lead.last_note : null);
  return hit ? { note: hit, matched: true } : { note: last, matched: false };
}

/** Metni aranan sözcüğe göre böler: [{ text, hit }] (Türkçe büyük/küçük harf duyarsız). */
export function highlight(value, q) {
  const text = String(value || "");
  const n = fold(q);
  if (!n) return [{ text, hit: false }];
  // Harf sayısı korunarak sadeleştirilir ki konumlar kaymasın.
  const flat = [...text].map((ch) => { const f = ch.toLocaleLowerCase("tr-TR").replace(/ı/g, "i"); return f.length === ch.length ? f : ch; }).join("");
  const out = [];
  let from = 0;
  for (let at = flat.indexOf(n); at >= 0; at = flat.indexOf(n, from)) {
    if (at > from) out.push({ text: text.slice(from, at), hit: false });
    out.push({ text: text.slice(at, at + n.length), hit: true });
    from = at + n.length;
  }
  if (from < text.length) out.push({ text: text.slice(from), hit: false });
  return out.length ? out : [{ text, hit: false }];
}

/** Görüşmeler görünümü grupları: güne (yeni → eski) ya da kişiye göre. */
export function groupConversations(items = [], by = "day") {
  const groups = new Map();
  items.forEach((a) => {
    const key = by === "lead" ? `l${a.lead?.id ?? a.lead_id}` : dayOf(a.occurred_at);
    if (!groups.has(key)) groups.set(key, { key, day: by === "lead" ? null : key, lead: by === "lead" ? a.lead || null : null, items: [] });
    groups.get(key).items.push(a);
  });
  return [...groups.values()];
}

/* --------------------------------- kişiler --------------------------------- */

const phoneKey = (v) => { const d = String(v || "").replace(/\D/g, ""); return d.length >= 7 ? d.slice(-10) : ""; };

/** Yinelenen kişiler: aynı telefon, e-posta ya da aynı ad + kurum. [{ ids, reasons }] */
export function findDuplicates(leads = []) {
  const parent = new Map(leads.map((l) => [l.id, l.id]));
  const root = (id) => { let x = id; while (parent.get(x) !== x) x = parent.get(x); return x; };
  const reasons = new Map();
  const seen = new Map();
  leads.forEach((l) => {
    const kind = l.kind === "supplier" ? "s" : "c";
    // Tedarikçi farklı konularda ayrı teklif verebilir: konu da aynı olmalı.
    const scope = `${kind}:${kind === "s" ? fold(l.item) : ""}`;
    const name = fold(l.name);
    [["Aynı telefon", phoneKey(l.phone)], ["Aynı e-posta", fold(l.email)], ["Aynı ad", name ? `${name}|${fold(l.company)}` : ""]].forEach(([reason, value]) => {
      if (!value) return;
      const key = `${scope}:${reason}:${value}`;
      const first = seen.get(key);
      if (first == null) { seen.set(key, l.id); return; }
      const a = root(first);
      const b = root(l.id);
      if (a !== b) parent.set(b, a);
      reasons.set(l.id, [...(reasons.get(l.id) || []), reason]);
    });
  });
  const groups = new Map();
  leads.forEach((l) => { const r = root(l.id); groups.set(r, [...(groups.get(r) || []), l.id]); });
  return [...groups.values()].filter((ids) => ids.length > 1).map((ids) => ({ ids, reasons: [...new Set(ids.flatMap((id) => reasons.get(id) || []))] }));
}

/** Birleştirmede hangi kayıt kalsın: en çok görüşülen, sonra en dolu, sonra en eski. */
export const bestToKeep = (leads = []) => [...leads].sort((a, b) => {
  const filled = (l) => ["company", "phone", "email", "city", "note", "value"].filter((k) => l[k] != null && l[k] !== "").length;
  return (b.contact_count || 0) - (a.contact_count || 0) || filled(b) - filled(a) || a.id - b.id;
})[0] || null;

/** Arka arkaya arama sırası. mode: due (bugün ve öncesi) | new (hiç görüşülmemiş) | all */
export function callQueue(leads = [], closed = new Set(), mode = "due", now = new Date()) {
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);
  const open = leads.filter((l) => !closed.has(l.stage) && l.phone);
  const list = mode === "due" ? open.filter((l) => l.next_action_at && new Date(l.next_action_at) <= end)
    : mode === "new" ? open.filter((l) => !l.contact_count && !l.last_contact_at) : open;
  if (mode !== "due") return list;
  return [...list].sort((a, b) => new Date(a.next_action_at) - new Date(b.next_action_at) || a.id - b.id);
}

/** Tablo sıralaması: boşlar her iki yönde de sonda kalır. */
export function sortRows(rows, get, dir = "asc") {
  const empty = (v) => v == null || v === "";
  const sign = dir === "desc" ? -1 : 1;
  return rows.map((row, i) => ({ row, i, v: get(row) })).sort((a, b) => {
    if (empty(a.v) || empty(b.v)) return empty(a.v) && empty(b.v) ? a.i - b.i : empty(a.v) ? 1 : -1;
    const c = typeof a.v === "number" && typeof b.v === "number" ? a.v - b.v : String(a.v).localeCompare(String(b.v), "tr", { numeric: true });
    return c * sign || a.i - b.i;
  }).map((x) => x.row);
}

/* ----------------------------------- adımlar ----------------------------------- */

/** Bitmeden bu adıma başlanmaması gereken açık adımlar. */
export const openBlockers = (step, steps = []) => (step?.depends_on?.length ? steps.filter((s) => step.depends_on.includes(s.id) && isOpen(s)) : []);
/** Bu adımı bekleyen açık adımlar. */
export const waitingOn = (step, steps = []) => steps.filter((s) => isOpen(s) && s.depends_on?.includes(step.id));

const DUE_GROUPS = [["overdue", "Gecikmiş"], ["today", "Bugün"], ["tomorrow", "Yarın"], ["week", "Bu hafta"], ["later", "Daha sonra"], ["none", "Tarihsiz"]];
/** Vade grupları (boş olanlar atlanır). Bu hafta: pazar gününe kadar. */
export function groupByDue(items = [], today = dayOf(new Date())) {
  const weekday = (new Date(`${today}T12:00:00`).getDay() + 6) % 7;
  const sunday = addDays(today, 6 - weekday);
  const keyOf = (d) => (!d ? "none" : d < today ? "overdue" : d === today ? "today" : d === addDays(today, 1) ? "tomorrow" : d <= sunday ? "week" : "later");
  return DUE_GROUPS.map(([key, label]) => ({ key, label, items: items.filter((x) => keyOf(x.due_date) === key) })).filter((g) => g.items.length);
}

export const REPEAT_LABELS = { daily: "Her gün", weekly: "Her hafta", biweekly: "İki haftada bir", monthly: "Her ay" };

/** 90 → "1 sa 30 dk" */
export const minutesLabel = (minutes) => {
  const m = Math.max(0, Math.round(Number(minutes) || 0));
  if (m < 60) return `${m} dk`;
  return `${Math.floor(m / 60)} sa${m % 60 ? ` ${m % 60} dk` : ""}`;
};
/** "1,5 sa", "1:30", "90", "2 saat 15 dk" → dakika (anlaşılmazsa null). Birimsiz sayı dakikadır. */
export const parseMinutes = (value) => {
  const v = fold(value).replace(/,/g, ".");
  if (!v) return null;
  let m = v.match(/^(\d{1,3}):([0-5]\d)$/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = v.match(/^(?:(\d+(?:\.\d+)?)\s*(?:saat|sa|s|h))?\s*(?:(\d+)\s*(?:dakika|dk|d|m))?$/);
  if (m && (m[1] || m[2])) return Math.round(Number(m[1] || 0) * 60) + Number(m[2] || 0);
  return /^\d+$/.test(v) ? Number(v) : null;
};

/* -------------------------------- proje özeti -------------------------------- */

const LEVELS = { good: 0, watch: 1, risk: 2 };

/**
 * Proje sağlığı. finance: { estimate_income, estimate_expense, paid_expense, open_expense } (varsa).
 * Döner: { level: good | watch | risk, label, items: [{ key, level, label, detail, tab }] }
 */
export function projectHealth({ steps = [], questions = [], leads = [], closed = new Set(), finance = null, project = {}, today = dayOf(new Date()) }) {
  const open = steps.filter(isOpen);
  const late = open.filter((s) => s.due_date && s.due_date < today);
  const blocked = open.filter((s) => s.status === "blocked");
  const items = [];
  const share = open.length ? late.length / open.length : 0;
  items.push({
    key: "steps", tab: "surec", label: "Takvim", level: !late.length ? (blocked.length ? "watch" : "good") : share > 0.15 || late.some((s) => daysBetween(s.due_date, today) > 14) ? "risk" : "watch",
    detail: late.length ? `${late.length} adım gecikti${blocked.length ? `, ${blocked.length} adım takıldı` : ""}` : blocked.length ? `${blocked.length} adım takıldı` : steps.length ? "Geciken adım yok" : "Henüz adım yok",
  });
  if (project.end_date && open.length && !["done", "cancelled"].includes(project.status)) {
    const left = daysBetween(today, project.end_date);
    if (left < 0) items[0] = { ...items[0], level: "risk", detail: `Bitiş tarihi ${-left} gün geçti, ${open.length} adım açık` };
  }
  if (finance && (finance.estimate_expense || finance.paid_expense || finance.estimate_income)) {
    const committed = sumMoney([finance.paid_expense, finance.pending_expense]);
    const plan = Number(finance.estimate_expense) || 0;
    const ratio = plan ? committed / plan : 0;
    const net = Number(finance.estimate_income || 0) - plan;
    items.push({
      key: "budget", tab: "butce", label: "Bütçe", level: ratio > 1.0001 ? "risk" : ratio > 0.9 || net < 0 ? "watch" : "good",
      detail: ratio > 1.0001 ? `Planlanan gider %${Math.round((ratio - 1) * 100)} aşıldı` : net < 0 ? "Planlanan gider, geliri aşıyor" : plan ? `Planlanan giderin %${Math.round(ratio * 100)}'i kullanıldı` : "Gider planı girilmemiş",
    });
  }
  const asks = questions.filter((q) => q.status === "open");
  const lateAsks = asks.filter((q) => q.due_date && q.due_date < today);
  items.push({ key: "questions", tab: "sorular", label: "Sorular", level: lateAsks.length ? "risk" : asks.length > 5 ? "watch" : "good", detail: lateAsks.length ? `${lateAsks.length} sorunun tarihi geçti` : asks.length ? `${asks.length} açık soru` : "Açık soru yok" });
  const calls = leads.filter((l) => l.next_action_at && !closed.has(l.stage) && dayOf(l.next_action_at) < today);
  if (leads.length) items.push({ key: "leads", tab: "kisiler", label: "Görüşmeler", level: calls.length > 5 ? "risk" : calls.length ? "watch" : "good", detail: calls.length ? `${calls.length} arama gecikti` : "Geciken arama yok" });
  const level = items.reduce((worst, x) => (LEVELS[x.level] > LEVELS[worst] ? x.level : worst), "good");
  return { level, label: { good: "Yolunda", watch: "Dikkat", risk: "Riskli" }[level], items };
}

/** Bugünden başlayarak `days` günün işleri (gecikenler ayrı): { overdue, days: [{ day, items }] } */
export function weekPlan({ steps = [], leads = [], questions = [], closed = new Set(), today = dayOf(new Date()), days = 7 }) {
  const end = addDays(today, days - 1);
  const all = [
    ...steps.filter((s) => isOpen(s) && s.due_date).map((s) => ({ type: "step", id: s.id, day: s.due_date, title: s.title, item: s })),
    ...leads.filter((l) => l.next_action_at && !closed.has(l.stage)).map((l) => ({ type: "lead", id: l.id, day: dayOf(l.next_action_at), at: l.next_action_at, title: l.kind === "supplier" ? l.company || l.name : l.name, detail: l.next_action || "", item: l })),
    ...questions.filter((q) => q.status === "open" && q.due_date).map((q) => ({ type: "question", id: q.id, day: q.due_date, title: q.question, item: q })),
  ].sort((a, b) => a.day.localeCompare(b.day) || String(a.at || "").localeCompare(String(b.at || "")) || a.id - b.id);
  const inRange = all.filter((x) => x.day >= today && x.day <= end);
  return { overdue: all.filter((x) => x.day < today), days: [...new Set(inRange.map((x) => x.day))].map((day) => ({ day, items: inRange.filter((x) => x.day === day) })), count: inRange.length };
}

const longDay = (d) => new Date(`${d}T12:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
const shortDay = (d) => new Date(`${d}T12:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
const money = (v) => `${new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 }).format(Number(v) || 0)} ₺`;

/**
 * Durum raporu: başlıklı bölümler. days: raporun geriye baktığı gün sayısı.
 * Döner: { title, date, summary: [[etiket, değer]], sections: [{ title, rows: [metin] }] }
 */
export function statusReport({ project, steps = [], leads = [], questions = [], activities = [], phases = [], finance = null, closed = new Set(), wonKeys = new Set(), personName = () => "", days = 7, today = dayOf(new Date()) }) {
  const since = addDays(today, -(days - 1));
  const skipped = steps.filter((s) => s.status === "skipped").length;
  const done = steps.filter((s) => s.status === "done");
  const progress = steps.length - skipped ? Math.round((done.length / (steps.length - skipped)) * 100) : 0;
  const late = steps.filter((s) => isOpen(s) && s.due_date && s.due_date < today).sort((a, b) => a.due_date.localeCompare(b.due_date));
  const recent = done.filter((s) => s.done_at && dayOf(s.done_at) >= since);
  const health = projectHealth({ steps, questions, leads, closed, finance, project, today });
  const plan = weekPlan({ steps, leads: [], questions: [], closed, today });
  const who = (s) => { const n = s.assignee_id ? personName(s.assignee_id) : (s.responsible || []).join(", "); return n ? ` (${n})` : ""; };
  const contacts = activities.filter((a) => a.lead_id != null && !isSystem(a) && a.type !== "note" && dayOf(a.occurred_at) >= since);
  const asks = questions.filter((q) => q.status === "open");
  const cap = (rows, n = 10) => (rows.length > n ? [...rows.slice(0, n), `… ve ${rows.length - n} tane daha`] : rows);
  const current = phases.filter((p) => steps.some((s) => s.phase_id === p.id && ["doing", "waiting", "blocked"].includes(s.status))).map((p) => p.name);
  const summary = [["Durum", health.label], ["İlerleme", `%${progress} (${done.length}/${steps.length} adım)`]];
  if (project.end_date) { const left = daysBetween(today, project.end_date); summary.push(["Bitiş", `${longDay(project.end_date)}${left > 0 ? ` · ${left} gün kaldı` : left === 0 ? " · bugün" : ` · ${-left} gün geçti`}`]); }
  if (current.length) summary.push(["Süren aşama", current.slice(0, 3).join(", ")]);
  if (leads.length) summary.push(["Görüşme", `Son ${days} günde ${contacts.length} temas · ${leads.filter((l) => wonKeys.has(l.stage)).length} olumlu sonuç`]);
  if (finance && (finance.estimate_income || finance.estimate_expense || finance.paid_income || finance.paid_expense)) {
    summary.push(["Gelir", `${money(finance.paid_income)} tahsil edildi / ${money(finance.estimate_income)} plan`], ["Gider", `${money(finance.paid_expense)} ödendi / ${money(finance.estimate_expense)} plan`]);
  }
  const sections = [
    { title: `Son ${days} günde tamamlananlar`, rows: cap(recent.map((s) => `${s.title}${who(s)}`)), empty: "Tamamlanan adım yok." },
    { title: "Gecikenler", rows: cap(late.map((s) => `${s.title} · ${shortDay(s.due_date)}${who(s)}`)), empty: "Geciken adım yok." },
    { title: "Önümüzdeki 7 gün", rows: cap(plan.days.flatMap((d) => d.items.map((x) => `${shortDay(d.day)}: ${x.title}${who(x.item)}`))), empty: "Tarihli iş yok." },
    { title: "Cevap bekleyen sorular", rows: cap(asks.map((q) => q.question), 6), empty: "Açık soru yok." },
  ];
  return { title: `${project.name} durum raporu`, name: project.name, date: longDay(today), level: health.level, summary, sections };
}

/** WhatsApp / e-posta için düz metin (*kalın* işaretli). */
export function reportText(report) {
  return [
    `*${report.name}*`, `Durum raporu · ${report.date}`, "",
    ...report.summary.map(([k, v]) => `*${k}:* ${v}`),
    ...report.sections.filter((s) => s.rows.length).flatMap((s) => ["", `*${s.title}*`, ...s.rows.map((r) => `• ${r}`)]),
  ].join("\n");
}

const esc = (v) => String(v ?? "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
/** Yazdırma / PDF sayfası (A4). */
export function reportHtml(report, color = "#7c3aed") {
  const tone = { good: "#15803d", watch: "#b45309", risk: "#b91c1c" }[report.level];
  const accent = /^#[0-9a-f]{3,8}$/i.test(color || "") ? color : "#7c3aed";
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${esc(report.title)}</title><style>
@page{size:A4;margin:16mm}*{box-sizing:border-box}body{margin:0;font:13px/1.5 Inter,"Segoe UI",Arial,sans-serif;color:#1f1b2e}
header{border-bottom:3px solid ${accent};padding-bottom:10px;margin-bottom:16px}h1{margin:0;font-size:22px}header p{margin:2px 0 0;color:#6b6480}
table{width:100%;border-collapse:collapse;margin-bottom:14px}td{padding:6px 8px;border-bottom:1px solid #e8e4f1;vertical-align:top}td:first-child{width:130px;color:#6b6480}tr:first-child td:last-child{font-weight:700;color:${tone}}
section{break-inside:avoid;margin:0 0 14px}h2{font-size:14px;margin:0 0 4px;color:${accent}}ul{margin:0;padding-left:18px}li{margin:2px 0}.empty{margin:0;color:#8a839c}
</style></head><body><header><h1>${esc(report.name)}</h1><p>Durum raporu · ${esc(report.date)}</p></header>
<table>${report.summary.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join("")}</table>
${report.sections.map((s) => `<section><h2>${esc(s.title)}</h2>${s.rows.length ? `<ul>${s.rows.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>` : `<p class="empty">${esc(s.empty)}</p>`}</section>`).join("")}
</body></html>`;
}

/* ------------------------------- proje içinde arama ------------------------------- */

/** Kişi, adım, soru ve görüşme notlarında arar; türe göre gruplanmış sonuç. */
export function searchProject(data, q, limit = 8) {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length || fold(q).length < 2) return [];
  const hit = (...values) => { const hay = fold(values.filter(Boolean).join(" ")); return words.every((w) => hay.includes(w)); };
  const digitsQ = String(q).replace(/\D/g, "");
  const names = new Map((data.leads || []).map((l) => [l.id, l.kind === "supplier" ? l.company || l.name : l.name]));
  const phases = new Map((data.phases || []).map((p) => [p.id, p.name]));
  const group = (key, label, rows) => ({ key, label, total: rows.length, items: rows.slice(0, limit) });
  return [
    group("leads", "Kişiler", (data.leads || []).filter((l) => hit(l.name, l.company, l.item, l.email, l.city, l.tags, l.note) || (digitsQ.length >= 4 && String(l.phone || "").replace(/\D/g, "").includes(digitsQ)))
      .map((l) => ({ id: l.id, title: names.get(l.id), detail: [l.kind === "supplier" ? l.item : l.company, l.phone].filter(Boolean).join(" · ") }))),
    group("steps", "Adımlar", (data.steps || []).filter((s) => hit(s.title, s.description, s.result, ...(s.checklist || []).map((c) => c.text))).map((s) => ({ id: s.id, title: s.title, detail: phases.get(s.phase_id) || "" }))),
    group("questions", "Sorular", (data.questions || []).filter((x) => hit(x.question, x.answer)).map((x) => ({ id: x.id, title: x.question, detail: x.answer || x.category || "" }))),
    group("notes", "Görüşme ve notlar", (data.activities || []).filter((a) => !isSystem(a) && hit(a.note)).map((a) => ({ id: a.id, lead_id: a.lead_id, step_id: a.step_id, title: a.note, detail: [names.get(a.lead_id), a.occurred_at ? shortDay(dayOf(a.occurred_at)) : ""].filter(Boolean).join(" · ") }))),
  ].filter((g) => g.total);
}

/** Adımın tarihi: biten adım "gecikti" demez, yalnız tarihini gösterir. */
export const stepDueText = (step, dueLabel) => {
  if (!step?.due_date) return "";
  if (!["done", "skipped"].includes(step.status)) return dueLabel(step.due_date);
  return new Date(`${step.due_date}T12:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
};
