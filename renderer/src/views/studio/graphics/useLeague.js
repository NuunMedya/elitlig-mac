// Yayın grafikleri · maçın LİG VERİSİ (web sitesiyle aynı kaynak): altyazı ve interaktif içerik.
//   const league = useLeague(match) → { data, scope, loading, error, refresh }
import { useCallback, useEffect, useRef, useState } from "react";
import { request } from "../../../api";
import { fetchPanoramaData } from "../../../lib/studio/panorama/data";
import { keepIfSame } from "../../../lib/perf/same";

const EVERY = 2 * 60_000;
const id = (...v) => { for (const x of v) if (Number(x) > 0) return Number(x); return null; };
export const matchScope = (m) => {
  const cityId = id(m?.city_id, m?.cityId, m?.sehir_id, m?.city?.id);
  return cityId ? { cityId, leagueId: id(m.league_id, m.leagueId, m.lig_id, m.league?.id), seasonId: id(m.season_id, m.seasonId, m.sezon_id, m.season?.id), groupId: id(m.group_id, m.groupId, m.grup_id) } : null;
};

export function useLeague(match) {
  const scope = matchScope(match);
  const key = scope ? JSON.stringify(scope) : "";
  const [st, setSt] = useState({ key: "", data: null, error: "" });
  const legacy = useRef({});
  const refresh = useCallback(async () => {
    if (!key) return;
    try {
      const data = await fetchPanoramaData(request, JSON.parse(key), legacy.current);
      setSt((s) => ({ key, data: s.key === key ? keepIfSame(data)(s.data) : data, error: "" }));
    } catch (e) { setSt((s) => ({ key, data: s.key === key ? s.data : null, error: e?.message || "Lig bilgisi alınamadı." })); }
  }, [key]);
  useEffect(() => {
    if (!key) return undefined;
    refresh();
    const t = setInterval(refresh, EVERY);
    return () => clearInterval(t);
  }, [key, refresh]);
  const mine = st.key === key;
  return { scope, data: mine ? st.data : null, error: mine ? st.error : "", loading: Boolean(key) && !mine, refresh };
}
