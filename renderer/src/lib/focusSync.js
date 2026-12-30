// Odak Sayacı eşitlemesi: ana süreçteki geçmiş (en çok 200 tur) sunucuya
// aktarılır (/api/tools/focus). Tur anahtarı bitiş anından üretilir; bağlantı
// yoksa istek kuyruğa alınır, aynı tur iki kez gönderilse de bir kez yazılır.
import { post } from "../api";

const KEY = (user) => `focus:synced:${user || "me"}`;
const readMark = (user) => { try { return Number(localStorage.getItem(KEY(user))) || 0; } catch { return 0; } };
const writeMark = (user, at) => { try { localStorage.setItem(KEY(user), String(at)); } catch { /* yoksay */ } };

/**
 * Gönderilmemiş turlar: { items, last } (eskiden yeniye; en çok 100). Geçmiş
 * bilgisayarda ortaktır: yalnız bu hesapla yapılan turlar gönderilir; hangi
 * hesaba ait olduğu yazılmamış eski turlar gönderilmez.
 */
export function unsentSessions(history = [], mark = 0, user = null) {
  const rows = (Array.isArray(history) ? history : [])
    .map((h) => ({ h, at: Date.parse(h.at) }))
    .filter(({ h, at }) => at > mark && h.minutes >= 1 && user != null && h.userId != null && String(h.userId) === String(user))
    .sort((a, b) => a.at - b.at)
    .slice(0, 100);
  return {
    items: rows.map(({ h, at }) => ({ client_key: `mac-${at.toString(36)}`, minutes: Math.min(720, h.minutes), ended_at: new Date(at).toISOString(), label: h.label || null, todo_id: h.todoId || null })),
    last: rows.length ? rows[rows.length - 1].at : mark,
  };
}

/** Sayaç durumunu dinler; döndürülen işlev dinlemeyi bırakır. */
export function startFocusSync(user) {
  let busy = false;
  let retryAt = 0;
  const check = async (state) => {
    if (busy || Date.now() < retryAt || !state?.history?.length) return;
    const { items, last } = unsentSessions(state.history, readMark(user), user);
    if (!items.length) return;
    busy = true;
    const res = await post("/api/tools/focus", { items });
    if (res?.ok) { writeMark(user, last); window.dispatchEvent(new Event("elitlig:focus-saved")); } else retryAt = Date.now() + 60000;
    busy = false;
  };
  window.elitlig.focus.state().then(check);
  const off = window.elitlig.focus.onState(check);
  return () => off?.();
}
