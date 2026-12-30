// Yayın Stüdyosu · İNTERAKTİF İÇERİK kartları (saf): lig verisi → köşede gösterilen küçük kart.
//
//   INFO_TYPES        kart türleri; need: "player" | "team" | null (seçim gerekir mi)
//   buildInfoCard(type, { data, scene, live, team, player }) → kart | null (veri yoksa)
// data: fetchPanoramaData çıktısı; scene: web Panorama sahnesi yükü (oyuncu / takım / h2h).
export const INFO_TYPES = Object.freeze([
  { key: "player", label: "Oyuncu kartı", icon: "user", need: "player", scene: "oyuncu_profili" },
  { key: "playerForm", label: "Oyuncunun son maçları", icon: "activity", need: "player", scene: "oyuncu_form" },
  { key: "team", label: "Takım kartı", icon: "shield", need: "team", scene: "takim_profili" },
  { key: "last5", label: "Takımın son 5 maçı", icon: "list", need: "team", scene: "takim_profili" },
  { key: "h2h", label: "Aralarındaki maçlar", icon: "swap", need: null, scene: "h2h" },
  { key: "compare", label: "Takım karşılaştırma", icon: "columns", need: null },
  { key: "table", label: "Puan durumu", icon: "list", need: null },
  { key: "scorers", label: "Gol krallığı", icon: "ball", need: null },
  { key: "fixtures", label: "Sıradaki maçlar", icon: "calendar", need: null },
  { key: "results", label: "Son sonuçlar", icon: "board", need: null },
]);
export const infoType = (k) => INFO_TYPES.find((t) => t.key === k) || null;

const num = (v) => (v == null || v === "" || !Number.isFinite(Number(v)) ? 0 : Number(v));
const same = (a, b) => Boolean(num(a)) && num(a) === num(b);
const dec = (v) => num(v).toLocaleString("tr-TR", { maximumFractionDigits: 2 });
/** "2027-01-03" → "3 Oca". */
export function shortDay(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? `${Number(m[3])} ${["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"][Number(m[2]) - 1] || ""}`.trim() : "";
}

/** Puan durumunda gösterilecek satırlar: ilk n; maçın takımı dışarıda kalırsa sona eklenir. */
export function tableWindow(rows, homeId, awayId, n = 7) {
  const list = rows || [];
  const isMine = (r) => same(r.teamId, homeId) || same(r.teamId, awayId);
  const top = list.slice(0, n);
  const missing = list.slice(n).filter(isMine);
  const keep = top.filter(isMine);
  const rest = top.filter((r) => !isMine(r)).slice(0, Math.max(0, n - missing.length - keep.length));
  return [...keep, ...rest, ...missing].sort((a, b) => a.rank - b.rank);
}
const matchRow = (m, teamId = null) => {
  const played = m.homeScore != null && m.awayScore != null;
  let result = null;
  if (teamId && played) { const mine = same(m.homeId, teamId) ? m.homeScore - m.awayScore : m.awayScore - m.homeScore; result = mine > 0 ? "W" : mine < 0 ? "L" : "D"; }
  return { home: m.homeName, away: m.awayName, homeLogo: m.homeLogo || null, awayLogo: m.awayLogo || null, hs: played ? m.homeScore : null, as: played ? m.awayScore : null, when: [shortDay(m.date), m.time].filter(Boolean).join(" "), result };
};

export function buildInfoCard(type, { data = null, scene = null, live = null, team = null, player = null } = {}) {
  const league = data?.scope?.league?.label || "";
  const homeId = live?.homeTeamId;
  const awayId = live?.awayTeamId;
  const rows = data?.standings?.rows || [];
  const mark = (id) => (same(id, homeId) ? "home" : same(id, awayId) ? "away" : null);
  switch (type) {
    case "player": {
      const p = scene?.player;
      const t = scene?.totals;
      if (!p || !t) return null;
      return {
        kind: "player", title: "Oyuncu kartı", sub: scene.scopeLabel || league, name: p.name, image: p.image || player?.image || null, team: p.teamName || player?.teamName || "", teamLogo: p.teamLogo || null, position: p.position || "",
        stats: [{ label: "Maç", value: num(t.matches) }, { label: "Gol", value: num(t.goals) }, { label: "Gol ortalaması", value: dec(t.goalsPerMatch ?? (num(t.matches) ? num(t.goals) / num(t.matches) : 0)) }, { label: "Sarı kart", value: num(t.yellow) }],
      };
    }
    case "playerForm": {
      const p = scene?.player;
      const list = (scene?.rows || []).slice(0, 5);
      if (!p || !list.length) return null;
      return {
        kind: "leaders", title: p.name, sub: "Son maçlarındaki goller",
        rows: list.map((r, i) => ({ rank: i + 1, name: r.opponent || "Rakip", team: [shortDay(r.date), r.score].filter(Boolean).join(", "), image: r.opponentLogo || null, value: num(r.goals) })),
      };
    }
    case "team": {
      const st = rows.find((r) => same(r.teamId, team?.id));
      const t = scene?.totals || (st ? { ...st } : null);
      const name = scene?.team?.name || st?.teamName || team?.name;
      if (!t || !name) return null;
      return {
        kind: "team", title: "Takım kartı", sub: league, name, logo: scene?.team?.logo || st?.teamLogo || team?.logo || null,
        headline: num(t.rank) ? `Ligde ${num(t.rank)}. sırada, ${num(t.points)} puan` : `${num(t.points)} puan`,
        stats: [{ label: "Galibiyet", value: num(t.wins) }, { label: "Beraberlik", value: num(t.draws) }, { label: "Mağlubiyet", value: num(t.losses) }, { label: "Attığı gol", value: num(t.goalsFor) }],
        last5: String(t.last5 || st?.last5 || "").replace(/[^WDL]/g, "").slice(-5),
      };
    }
    case "last5": {
      const list = (scene?.lastMatches || []).filter((m) => m.homeScore != null).slice(0, 5);
      if (!list.length) return null;
      return { kind: "matches", title: scene?.team?.name || team?.name || "Takım", sub: "Son 5 maçı", rows: list.map((m) => matchRow(m, scene?.team?.id || team?.id)) };
    }
    case "h2h": {
      const s = scene?.summary;
      const list = (scene?.matches || []).filter((m) => m.homeScore != null).slice(0, 4);
      if (!s || !list.length) return null;
      return {
        kind: "matches", title: "Aralarındaki maçlar", sub: `${num(s.aWins) + num(s.draws) + num(s.bWins)} maç`,
        summary: { leftName: scene.teamA?.name || live?.homeName, rightName: scene.teamB?.name || live?.awayName, leftWins: num(s.aWins), draws: num(s.draws), rightWins: num(s.bWins) },
        rows: list.map((m) => matchRow(m)),
      };
    }
    case "compare": {
      const a = rows.find((r) => same(r.teamId, homeId));
      const b = rows.find((r) => same(r.teamId, awayId));
      if (!a || !b) return null;
      return {
        kind: "compare", title: "Takım karşılaştırma", sub: league, left: { name: a.teamName, logo: a.teamLogo }, right: { name: b.teamName, logo: b.teamLogo },
        rows: [["Puan", "points"], ["Galibiyet", "wins"], ["Attığı gol", "goalsFor"], ["Yediği gol", "goalsAgainst"]].map(([label, k]) => ({ label, left: num(a[k]), right: num(b[k]) })),
      };
    }
    case "table":
      return rows.length ? { kind: "table", title: "Puan durumu", sub: league, rows: tableWindow(rows, homeId, awayId).map((r) => ({ rank: r.rank, name: r.teamName, logo: r.teamLogo, played: r.played, diff: r.goalDiff, points: r.points, mark: mark(r.teamId) })) } : null;
    case "scorers": {
      const list = (data?.scorers || []).filter((p) => p.goals > 0).slice(0, 5);
      return list.length ? { kind: "leaders", title: "Gol krallığı", sub: league, rows: list.map((p, i) => ({ rank: p.rank || i + 1, name: p.name, image: p.image, team: p.teamName, value: p.goals })) } : null;
    }
    case "fixtures":
    case "results": {
      const list = (type === "fixtures" ? data?.fixtures : (data?.results || []).filter((m) => m.homeScore != null)) || [];
      const pick = list.filter((m) => !same(m.id, live?.match?.id)).slice(0, 5);
      return pick.length ? { kind: "matches", title: type === "fixtures" ? "Sıradaki maçlar" : "Son sonuçlar", sub: league, rows: pick.map((m) => matchRow(m)) } : null;
    }
    default: return null;
  }
}

/** Kart türünün web sahnesi sorgusu: { type, opts } | null. */
export function infoSceneQuery(type, { live, team, player } = {}) {
  const t = infoType(type);
  if (!t?.scene) return null;
  if (t.need === "player") return player?.id ? { type: t.scene, opts: { playerId: player.id } } : null;
  if (t.need === "team") return team?.id ? { type: t.scene, opts: { teamId: team.id } } : null;
  return live?.homeTeamId && live?.awayTeamId ? { type: t.scene, opts: { teamId: live.homeTeamId, teamId2: live.awayTeamId } } : null;
}
