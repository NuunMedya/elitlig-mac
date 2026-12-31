// Not Defteri sayfa ağacı: defterler ("alan") altında iç içe sayfalar, kenar
// ağacının satırları, sürükle-bırak hedefi ve son açılanlar.
//
// Saf JavaScript; aynı dosya masaüstünde de vardır (elitlig-mac
// renderer/src/lib/pageTree.js): birindeki değişiklik ötekine taşınır.
import { notebookTree } from "./noteCore";

const num = (v) => (v == null ? null : Number(v));
const own = (n) => (n.access || "owner") === "owner" || (n.page_type === "database" && n.owner == null);
export const bySort = (a, b) => (a.sort_order || 0) - (b.sort_order || 0) || Number(a.id) - Number(b.id);
export const PAGE_DEPTH = 8;

const indexByParent = (notes) => {
  const map = new Map();
  for (const n of notes) { const key = num(n.parent_id); if (key != null) map.set(key, [...(map.get(key) || []), n]); }
  map.forEach((list) => list.sort(bySort));
  return map;
};

/**
 * Kenar ağacı: { areas: [{ notebook, depth, pages }], loose: [...], shared: [...] }; sayfa = { note, children }.
 * Üst sayfası listede olmayan kendi sayfası (ör. veri tabanı satırının alt sayfası)
 * ağaçta görünmez; ona üst sayfasından ve aramadan ulaşılır.
 */
export function pageTree(notes = [], notebooks = []) {
  const live = notes.filter((n) => !n.deleted_at && !n.archived);
  const ids = new Set(live.map((n) => Number(n.id)));
  const kids = indexByParent(live);
  const node = (note, seen) => ({ note, children: seen.has(Number(note.id)) ? [] : (kids.get(Number(note.id)) || []).map((k) => node(k, new Set([...seen, Number(note.id)]))) });
  const roots = live.filter((n) => own(n) && num(n.parent_id) == null).sort(bySort).map((n) => node(n, new Set()));
  const known = new Set(notebooks.map((nb) => Number(nb.id)));
  const areas = notebookTree(notebooks).map((nb) => ({ notebook: nb, depth: nb.depth, pages: roots.filter((r) => num(r.note.notebook_id) === Number(nb.id)) }));
  const loose = roots.filter((r) => !known.has(num(r.note.notebook_id)));
  const shared = live.filter((n) => !own(n) && !ids.has(num(n.parent_id))).sort((a, b) => String(a.title || "").localeCompare(String(b.title || ""), "tr")).map((n) => node(n, new Set()));
  return { areas, loose, shared };
}

/** Üst sayfaların kimlikleri (yakından uzağa); açılan sayfanın dalı kendiliğinden açılır. */
export function ancestorIds(notes = [], id) {
  const byId = new Map(notes.map((n) => [Number(n.id), n]));
  const out = [];
  let cur = num(byId.get(Number(id))?.parent_id);
  while (cur != null && !out.includes(cur)) { out.push(cur); cur = num(byId.get(cur)?.parent_id); }
  return out;
}
export function descendantIdsOf(notes = [], id) {
  const kids = indexByParent(notes);
  const out = [];
  const walk = (pid) => (kids.get(pid) || []).forEach((n) => { const nid = Number(n.id); if (!out.includes(nid)) { out.push(nid); walk(nid); } });
  walk(Number(id));
  return out;
}

/**
 * Sürüklenen sayfa bırakılınca sunucuya gidecek yer; geçersizse null.
 * target: { note } | { notebook } (null: deftersiz) · zone: before | inside | after
 */
export function dropPlan(notes = [], dragId, target, zone = "inside") {
  const id = Number(dragId);
  const note = notes.find((n) => Number(n.id) === id);
  if (!note || !own(note)) return null;
  if (!("note" in target)) return { parent_id: null, notebook_id: target.notebook == null ? null : Number(target.notebook) };
  const over = target.note;
  const overId = Number(over.id);
  if (overId === id || !own(over) || descendantIdsOf(notes, id).includes(overId)) return null;
  const parentId = zone === "inside" ? overId : num(over.parent_id);
  const depth = parentId == null ? 0 : ancestorIds(notes, parentId).length + 1;
  const height = (nid) => 1 + Math.max(0, ...notes.filter((n) => num(n.parent_id) === nid).map((n) => height(Number(n.id))));
  if (depth + height(id) > PAGE_DEPTH) return null;
  if (zone === "inside") return over.page_type === "database" && note.page_type === "database" ? null : { parent_id: overId };
  return { parent_id: parentId, ...(parentId == null ? { notebook_id: num(over.notebook_id) } : {}), [zone === "before" ? "before_id" : "after_id"]: overId };
}

/** Sayfa bu üst sayfanın altına girince paylaşılacaksa o üst sayfa (uyarı için), yoksa null. */
export function sharedAncestor(notes = [], parentId) {
  if (parentId == null) return null;
  const byId = new Map(notes.map((n) => [Number(n.id), n]));
  return [Number(parentId), ...ancestorIds(notes, parentId)].map((id) => byId.get(id)).find((n) => n?.shares_children) || null;
}

/** Son açılanlar: [{ id, title, emoji, page_type, at }] en yenisi başta. */
export const pushRecent = (list = [], note, at = Date.now(), max = 12) => [{ id: Number(note.id), title: note.title || "", emoji: note.emoji || null, page_type: note.page_type || null, at }, ...list.filter((r) => Number(r.id) !== Number(note.id))].slice(0, max);
/** Listedeki güncel adla birleşir; çöpe giden ya da paylaşımı kalkan düşer (satırlar listede olmadığı için row işaretlidir). */
export const readRecent = (list = [], notes = []) => {
  const byId = new Map(notes.map((n) => [Number(n.id), n]));
  return list.map((r) => (byId.has(Number(r.id)) ? { ...r, ...byId.get(Number(r.id)), row: r.row } : r.row ? r : null)).filter((r) => r && !r.deleted_at);
};

/* Geç gelen yanıt: elde daha yüksek sürüm varken düşük sürümlü kayıt yazılmaz (kapak yanıtı, arka plan yenilemesi). */
export const isStale = (have, item) => Number(item?.version) > 0 && Number(have?.version) > Number(item.version);
export const mergeNote = (have, item) => (isStale(have, item) ? have : { ...have, ...item });
/** Yeni gelen liste; elde daha yeni sürümü olan kayıt korunur. */
export function keepNewer(list = [], loaded = []) {
  if (!list.length) return loaded;
  const byId = new Map(list.map((n) => [String(n.id), n]));
  return loaded.map((n) => (isStale(byId.get(String(n.id)), n) ? byId.get(String(n.id)) : n));
}
