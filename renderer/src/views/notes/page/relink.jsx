// Sayfa adı değişince eski adla verilmiş [[bağlantılar]] sunucuda yeni ada çevrilir.
// Otomatik kayıt yazarken ara adları da kaydeder ("Sah", "Saha"…): başlık alanından
// çıkılana kadar beklenir, ilk ad ile son ad kullanılır; ara ad başka bir notun adıysa
// onun bağlantıları karışmaz.
import { useCallback, useEffect, useRef } from "react";

const WAIT = 1200;
const TITLE_FIELDS = ".nt-editor__title, .np-title";
const typing = () => Boolean(document.activeElement?.matches?.(TITLE_FIELDS));

/** relink(id, eskiAd) → { items }. Dönen: (id, eskiAd, yeniAd) her başlık kaydında çağrılır. */
export function useRelink(relink, onItems) {
  const waiting = useRef(new Map()); // id -> { from, to }
  const timer = useRef(null);
  const calls = useRef({});
  calls.current = { relink, onItems };
  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    for (const [id, { from, to }] of [...waiting.current]) {
      if (!to) continue; // başlık boşaltıldı: yeni ad yazılınca eski adla eşlenir
      waiting.current.delete(id);
      Promise.resolve(calls.current.relink(id, from)).then((r) => { if (r?.items?.length) calls.current.onItems(r.items); }).catch(() => {});
    }
  }, []);
  const arm = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => (typing() ? arm() : flush()), WAIT);
  }, [flush]);
  useEffect(() => { window.addEventListener("pagehide", flush); return () => window.removeEventListener("pagehide", flush); }, [flush]);
  return useCallback((id, before, after) => {
    const key = String(id);
    const from = waiting.current.get(key)?.from || String(before || "").trim();
    const to = String(after || "").trim();
    if (!from) return;
    if (from === to) { waiting.current.delete(key); return; }
    waiting.current.set(key, { from, to });
    arm();
  }, [arm]);
}
