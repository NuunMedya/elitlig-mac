// Rehber → Bağlı kayıtlar ve ortak görüşme geçmişi: saf yardımcılar.
// Bu dosya sitede (tools/contacts/contactLinkCore.js) ve masaüstünde
// (renderer/src/lib/contactLinkCore.js) aynıdır; birini değiştirirken diğerini de güncelleyin.

const phoneKey = (value) => String(value || "").replace(/\D/g, "").slice(-10);

export const TALK_SOURCES = [
  { key: "contact", label: "Rehber" },
  { key: "call", label: "Çağrı merkezi" },
  { key: "project", label: "Projeler" },
];
export const talkSourceLabel = (key) => TALK_SOURCES.find((s) => s.key === key)?.label || "Görüşme";

/** Birden çok yerde görüşme varsa süzgeç çipleri; tek kaynakta çip gösterilmez. */
export function talkFilters(items) {
  const counts = {};
  (items || []).forEach((i) => { counts[i.source] = (counts[i.source] || 0) + 1; });
  const used = TALK_SOURCES.filter((s) => counts[s.key]);
  return used.length < 2 ? [] : [{ key: "", label: "Tümü", count: items.length }, ...used.map((s) => ({ ...s, count: counts[s.key] }))];
}

const REHBER_LABELS = { call: "Telefon", meeting: "Yüz yüze", message: "Mesaj", email: "E-posta", note: "Not" };
/** Rehber görüşme kaydını çizginin satırına çevirir (yeni eklenen / düzenlenen kayıt hemen görünsün). */
export const talkOfLog = (log) => ({
  key: `contact:${log.id}`, source: "contact", kind: log.kind, label: REHBER_LABELS[log.kind] || "Görüşme", body: log.body || "", at: log.happened_at, by: "",
  reached: log.kind !== "note", log_id: log.id, contact_id: log.contact_id,
});
export const sortTalks = (items) => [...items].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
/** Son gerçek görüşme: notlar ve ulaşılamayan aramalar sayılmaz. */
export const lastTalk = (items) => sortTalks(items || []).find((i) => i.reached) || null;

/** Bağlı kayıtlardaki farklar tek listede: { key, …kayıt, field, label, from, to, state }. */
export const differenceRows = (linked) => (linked || []).flatMap((record) => (record.differences || []).map((d) => ({
  ...d, key: `${record.source}:${record.source_id}:${d.field}`, source: record.source, source_id: record.source_id, name: record.name, source_label: record.source_label, can_edit: record.can_edit,
})));
/** Yalnız kartta hiç olmayan farklı bilgi uyarı verir; boş alan ve ikinci numara vermez. */
export const conflicts = (linked) => differenceRows(linked).filter((d) => d.state === "different");
/** Eşitleme penceresinde baştan işaretli gelenler: farklı ve değiştirilebilir olanlar. */
export const defaultPicks = (rows) => rows.filter((d) => d.state === "different" && d.can_edit).map((d) => d.key);
export const syncItems = (rows, picks) => rows.filter((d) => picks.includes(d.key)).map(({ source, source_id, field, from }) => ({ source, source_id, field, from }));

export function conflictText(linked) {
  const list = conflicts(linked);
  if (!list.length) return "";
  const what = (d) => (d.field === "phone" ? "telefon" : "e-posta");
  if (list.length === 1) return `${list[0].name} kaydında farklı ${what(list[0])} var: ${list[0].from}`;
  const records = new Set(list.map((d) => `${d.source}:${d.source_id}`)).size;
  const kinds = [...new Set(list.map(what))].join(" ve ");
  return records === 1 ? `${list[0].name} kaydında farklı ${kinds} var.` : `${records} kayıtta farklı ${kinds} var.`;
}

/** Kayıttaki numarayı / e-postayı kartın birincisi yapar; eskisi kartta kalmaz (yerine geçer). */
export function replacePrimary(card, field, value) {
  const listKey = field === "phone" ? "phones" : "emails";
  const same = (a) => (field === "phone" ? phoneKey(a) === phoneKey(value) : String(a || "").toLowerCase() === String(value || "").toLowerCase());
  const list = card?.[listKey]?.length ? card[listKey] : [];
  const label = list[0]?.label || (field === "phone" ? "cep" : "kişisel");
  return { [listKey]: [{ label, value }, ...list.slice(1).filter((e) => !same(e.value))] };
}

/** Önerinin nedeni. */
export const matchText = (match) => (match === "phone" ? "Aynı telefon" : match === "email" ? "Aynı e-posta" : "");
export const syncSummary = ({ updated = [], failed = [] }) => [updated.length ? `${updated.length} bilgi güncellendi.` : "", failed.length ? `${failed.length} bilgi güncellenemedi: ${[...new Set(failed.map((f) => f.message))].join(" ")}` : ""].filter(Boolean).join(" ");
