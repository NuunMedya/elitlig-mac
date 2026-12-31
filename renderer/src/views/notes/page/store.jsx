// Not Defteri sayfa bağlamı: kabuk (NotebookPage / NotesView) sağlar; sayfa başı,
// altı, veri tabanı ve kenar çubuğu buradan okur. İki istemcide aynıdır.
import { createContext, useContext, useEffect, useState } from "react";
import { api } from "./kit";

/** { notes, notebooks, noteOf(id), open(id, { peek }), save(note, values), create(values), tick, reload(), notify(text, undo), fail(err), act(kind, note) } */
export const PagesContext = createContext(null);
export const usePages = () => useContext(PagesContext);

// Açık sayfanın bağlamı (yol, alt sayfalar, geri bağlantılar, satır özellikleri):
// sayfa başı ve altı aynı yanıtı paylaşır, iki kez istenmez.
const infos = new Map(); // id -> { key, data, error, listeners:Set }
const slot = (id) => { if (!infos.has(id)) infos.set(id, { key: null, data: null, error: null, listeners: new Set() }); return infos.get(id); };
const tell = (s) => s.listeners.forEach((fn) => fn());
export function setPageInfo(id, fn) { const s = slot(Number(id)); if (s.data) { s.data = fn(s.data); tell(s); } }
export function usePageInfo(id, tick = 0) {
  const [, redraw] = useState(0);
  const key = Number(id);
  const valid = Number.isInteger(key) && key > 0; // çevrimdışı açılan not (tmp_…) henüz sunucuda yok
  useEffect(() => {
    if (!valid) return undefined;
    const s = slot(key);
    const fn = () => redraw((n) => n + 1);
    s.listeners.add(fn);
    if (s.key !== tick || !s.data) {
      s.key = tick;
      api.page(key).then((data) => { if (s.key === tick) { s.data = data; s.error = null; tell(s); } }).catch((error) => { if (s.key === tick) { s.key = null; s.error = error; tell(s); } });
    }
    return () => { s.listeners.delete(fn); if (!s.listeners.size) infos.delete(key); };
  }, [key, valid, tick]);
  return valid ? infos.get(key)?.data || null : null;
}

// Yan panelde değişen satır tabloya, tabloda değişen satır panele yansır.
const rowListeners = new Set();
// `patch`: yalnız değişen sütunlar ({ sütun: değer | null }). Açık iki görünüm birbirinin öteki sütunlarını ezmez.
export const patchProps = (props, patch) => Object.fromEntries(Object.entries({ ...(props || {}), ...patch }).filter(([, v]) => v != null));
export const emitRow = (item, refs) => rowListeners.forEach((fn) => fn(item, refs));
/** Satır sayfasından veri tabanının yapısı değişti (yeni seçenek): açık tablo yapısını tazeler. */
const schemaListeners = new Set();
export const emitSchema = (id) => schemaListeners.forEach((fn) => fn(Number(id)));
export function onSchema(fn) { schemaListeners.add(fn); return () => schemaListeners.delete(fn); }
export function onRow(fn) { rowListeners.add(fn); return () => rowListeners.delete(fn); }
export const mergeRefs = (a = {}, b = {}) => ({ teams: { ...(a.teams || {}), ...(b.teams || {}) }, people: { ...(a.people || {}), ...(b.people || {}) } });
