// Yayın Stüdyosu · İNTERAKTİF İÇERİK kartları (saf): lig verisi → köşede gösterilen küçük kart.
//
//   INFO_TYPES        kart türleri; need: "player" | "team" | null (seçim gerekir mi)
//   buildInfoCard(type, { data, scene, live, team, player }) → kart | null (veri yoksa)
// data: fetchPanoramaData çıktısı; scene: web Panorama sahnesi yükü (oyuncu / takım / h2h).
export const INFO_GROUPS = Object.freeze([["mac", "Bu maç"], ["oyuncu", "Oyuncu"], ["takim", "Takım"], ["lig", "Lig"], ["siralama", "Sıralama"]]);
const T = (group, key, label, icon, more = {}) => ({ key, label, icon, group, need: null, ...more });
export const INFO_TYPES = Object.freeze([
  T("mac", "matchGoals", "Maçın golleri", "ball"),
  T("mac", "matchCards", "Maçın kartları", "flag"),
  T("mac", "h2h", "Aralarındaki maçlar", "swap", { scene: "h2h" }),
  T("mac", "compare", "Takım karşılaştırma", "columns"),
  T("mac", "matchStats", "Maçın istatistikleri", "overview"),
  T("mac", "duel", "İki takımın golcüleri", "users"),
  T("mac", "rivals", "İki takımın sıralaması", "list"),
  T("oyuncu", "player", "Oyuncu kartı", "user", { need: "player", scene: "oyuncu_profili" }),
  T("oyuncu", "playerForm", "Son maçları", "activity", { need: "player", scene: "oyuncu_form" }),
  T("oyuncu", "playerGoals", "Gollerini nasıl attı", "target", { need: "player", scene: "oyuncu_gol_turleri" }),
  T("oyuncu", "playerVs", "İki oyuncu karşılaştırma", "users", { need: "player", second: true, scene: "oyuncu_karsilastirma" }),
  T("takim", "team", "Takım kartı", "shield", { need: "team", scene: "takim_profili" }),
  T("takim", "last5", "Son 5 maçı", "list", { need: "team", scene: "takim_profili" }),
  T("takim", "teamNext", "Fikstürü", "calendar", { need: "team", scene: "takim_fikstur" }),
  T("takim", "teamScorers", "Golcüleri", "ball", { need: "team" }),
  T("takim", "teamAssists", "Asist yapanları", "users", { need: "team" }),
  T("lig", "table", "Puan durumu", "list"),
  T("lig", "form", "Form tablosu", "activity"),
  T("lig", "fixtures", "Sıradaki maçlar", "calendar"),
  T("lig", "results", "Son sonuçlar", "board"),
  T("lig", "attack", "En golcü takımlar", "ball"),
  T("lig", "defence", "En iyi savunmalar", "shield"),
  T("lig", "streaks", "Yenilmezlik serileri", "zap", { scene: "seriler" }),
  T("lig", "topMatches", "En gollü maçlar", "star", { scene: "en_gollu_maclar" }),
  T("lig", "today", "Bugünün maçları", "calendar"),
  T("lig", "race", "Zirve yarışı", "trophy"),
  T("lig", "bigWins", "En farklı galibiyetler", "zap"),
  T("lig", "numbers", "Rakamlarla lig", "overview"),
  T("lig", "cleanSheets", "Gol yemeden bitirenler", "shield", { scene: "gol_yemeyenler" }),
  T("lig", "fairPlay", "Fair play tablosu", "check", { scene: "fair_play" }),
  T("siralama", "scorers", "Gol krallığı", "ball"),
  T("siralama", "assists", "Asist krallığı", "users"),
  T("siralama", "contributions", "Gol ve asist toplamı", "star", { scene: "gol_katkisi" }),
  T("siralama", "saves", "Kurtarış krallığı", "shield", { scene: "kurtaris_kralligi" }),
  T("siralama", "ratings", "Maç puanı ortalaması", "activity", { scene: "puan_ortalamasi" }),
  T("siralama", "cards", "En çok kart görenler", "flag", { scene: "kart_kralligi" }),
  T("siralama", "mvp", "En değerliler", "star"),
  T("siralama", "goalRate", "Maç başına gol", "target"),
  T("siralama", "weekly", "Haftanın enleri", "sparkles"),
  T("siralama", "chances", "En çok pozisyon yaratanlar", "zap", { scene: "pozisyon_kralligi" }),
  T("siralama", "duels", "İkili mücadele liderleri", "users", { scene: "ikili_mucadele_kralligi" }),
  T("siralama", "aerials", "Hava topu liderleri", "activity", { scene: "hava_topu_kralligi" }),
  T("siralama", "blocks", "Kritik müdahaleler", "shield", { scene: "blok_kralligi" }),
  T("siralama", "caps", "En çok maça çıkanlar", "user", { scene: "en_cok_mac" }),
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

/** Son beş maçın puanı (form tablosu). */
const formPoints = (l) => [...String(l || "")].reduce((a, c) => a + (c === "W" ? 3 : c === "D" ? 1 : 0), 0);
const leaders = (title, sub, unit, rows) => (rows.length ? { kind: "leaders", title, sub, unit, rows: rows.slice(0, 5).map((r, i) => ({ rank: i + 1, ...r })) } : null);
/** Maçtaki olaylar (gol ya da kart) → satırlar; fotoğraf kadrodan. */
function eventRows(live, kinds) {
  if (!live?.events) return [];
  const photo = (id) => [...(live.squads?.home || []), ...(live.squads?.away || [])].find((p) => same(p.id, id))?.image || null;
  const out = [];
  for (const ev of live.events) {
    const code = String(ev.olay_kodu || "").toUpperCase();
    const own = code.includes("OWN_GOAL");
    const kind = code.includes("GOAL") && !/SAVE|MISS|DISALLOW/.test(code) ? "goal" : code.includes("RED") ? "red" : code.includes("YELLOW") ? "yellow" : null;
    if (!kinds.includes(kind)) continue;
    const home = same(ev.takim_id, live.homeTeamId);
    out.push({ rank: null, name: live.nameOf?.(ev.oyuncu_id) || (home ? live.homeName : live.awayName), image: photo(ev.oyuncu_id), team: [home ? live.homeName : live.awayName, own ? "kendi kalesine" : code.includes("PENALTY") ? "penaltı" : ""].filter(Boolean).join(", "), value: ev.dakika != null ? `${ev.dakika}'` : "", side: home ? "home" : "away", card: kind === "goal" ? null : kind, at: (Number(ev.devre) || 1) * 1000 + (Number(ev.dakika) || 0) });
  }
  return out.sort((a, b) => a.at - b.at).map(({ at, ...r }) => r).slice(-6); // eslint-disable-line no-unused-vars
}

export function buildInfoCard(type, { data = null, scene = null, live = null, team = null, player = null } = {}) {
  const league = data?.scope?.league?.label || "";
  const homeId = live?.homeTeamId;
  const awayId = live?.awayTeamId;
  const rows = data?.standings?.rows || [];
  const mark = (id) => (same(id, homeId) ? "home" : same(id, awayId) ? "away" : null);
  const ranked = (unit) => leaders(infoType(type).label, league, scene?.metricLabel || scene?.valueLabel || unit, (scene?.rows || []).map((x) => (x.playerName !== undefined
    ? { name: x.playerName, image: x.playerImage || null, team: x.teamName || "", value: dec(x.value) }
    : { name: x.teamName, logo: x.teamLogo || null, team: String(x.sub || "").replace(/ · /g, ", "), value: dec(x.value) })));
  const teamRows = (list, value, sub) => list.slice(0, 5).map((x) => ({ name: x.teamName, logo: x.teamLogo, team: sub(x), value: value(x), mark: mark(x.teamId) }));
  const played = rows.filter((x) => x.played > 0);
  switch (type) {
    case "matchGoals":
    case "matchCards": {
      const list = eventRows(live, type === "matchGoals" ? ["goal"] : ["yellow", "red"]);
      return list.length ? { kind: "leaders", title: infoType(type).label, sub: type === "matchGoals" ? `${live.score?.home ?? 0} – ${live.score?.away ?? 0}` : "", even: true, rows: list } : null;
    }
    case "matchStats": {
      const count = (home, re, no = null) => (live?.events || []).filter((ev) => { const c = String(ev.olay_kodu || "").toUpperCase(); return re.test(c) && !(no && no.test(c)) && same(ev.takim_id, home ? homeId : awayId); }).length;
      const list = [["Kurtarış", /SAVE/], ["Pozisyon", /CHANCE/], ["Kritik müdahale", /BLOCK/], ["Hava topu", /AERIAL/], ["Faul", /FOUL/], ["Sarı kart", /YELLOW/], ["Kırmızı kart", /RED_CARD/]]
        .map(([label, re]) => ({ label, left: count(true, re), right: count(false, re) })).filter((r) => r.left + r.right > 0).slice(0, 4);
      return list.length ? { kind: "compare", title: "Maçın istatistikleri", sub: `${live.score?.home ?? 0} – ${live.score?.away ?? 0}`, left: { name: live.homeName, logo: live.homeLogo || rows.find((r) => same(r.teamId, homeId))?.teamLogo || null }, right: { name: live.awayName, logo: live.awayLogo || rows.find((r) => same(r.teamId, awayId))?.teamLogo || null }, rows: list } : null;
    }
    case "duel": {
      const best = (id) => (data?.scorers || []).filter((p) => p.goals > 0 && same(p.teamId, id))[0];
      const a = best(homeId), b = best(awayId);
      if (!a || !b) return null;
      return { kind: "compare", title: "İki takımın golcüleri", sub: league, people: true, left: { name: a.name, image: a.image }, right: { name: b.name, image: b.image }, rows: [["Maç", a.matches, b.matches], ["Gol", a.goals, b.goals], ["Asist", a.assists, b.assists], ["Maç başına gol", a.matches ? a.goals / a.matches : 0, b.matches ? b.goals / b.matches : 0]].map(([label, left, right]) => ({ label, left: Math.round(num(left) * 100) / 100, right: Math.round(num(right) * 100) / 100 })) };
    }
    case "rivals": {
      // İki takımın çevresi: her birinin bir üstü ve bir altı.
      const at = [homeId, awayId].map((id) => rows.findIndex((r) => same(r.teamId, id)));
      if (at.some((i) => i < 0)) return null;
      const list = rows.filter((_, i) => at.some((k) => Math.abs(i - k) <= 1));
      return { kind: "table", title: "İki takımın sıralaması", sub: league, rows: list.map((r) => ({ rank: r.rank, name: r.teamName, logo: r.teamLogo, played: r.played, diff: r.goalDiff, points: r.points, mark: mark(r.teamId) })) };
    }
    case "race": {
      const top = played.slice(0, 5);
      return top.length > 1 ? leaders("Zirve yarışı", league, "Puan", top.map((x, i) => ({ name: x.teamName, logo: x.teamLogo, team: i ? (top[0].points - x.points ? `Liderin ${top[0].points - x.points} puan gerisinde` : "Liderle aynı puanda") : `${x.played} maçta ${x.wins} galibiyet`, value: x.points, mark: mark(x.teamId) }))) : null;
    }
    case "bigWins": {
      const diff = (m) => Math.abs(m.homeScore - m.awayScore);
      const list = (data?.results || []).filter((m) => m.homeScore != null && m.awayScore != null && diff(m) > 1).sort((a, b) => diff(b) - diff(a) || b.homeScore + b.awayScore - a.homeScore - a.awayScore).slice(0, 5);
      return list.length ? { kind: "matches", title: "En farklı galibiyetler", sub: "Son maçlar", rows: list.map((m) => matchRow(m)) } : null;
    }
    case "today": {
      const list = [...(data?.live || []), ...(data?.fixtures || []), ...(data?.results || [])].filter((m, i, l) => data.today && m.date === data.today && !same(m.id, live?.match?.id) && l.findIndex((x) => same(x.id, m.id)) === i).slice(0, 5);
      return list.length ? { kind: "matches", title: "Bugünün maçları", sub: league, rows: list.map((m) => matchRow(m)) } : null;
    }
    case "numbers": {
      const goals = rows.reduce((a, r) => a + num(r.goalsFor), 0), games = Math.round(rows.reduce((a, r) => a + num(r.played), 0) / 2);
      if (!games) return null;
      const lead = rows[0], atk = [...played].sort((a, b) => b.goalsFor - a.goalsFor)[0], def = [...played].sort((a, b) => a.goalsAgainst / a.played - b.goalsAgainst / b.played)[0], king = (data?.scorers || [])[0];
      return { kind: "leaders", title: "Rakamlarla lig", sub: league, even: true, rows: [
        { rank: null, name: "Atılan gol", team: `${games} maçta, maç başına ${dec(goals / games)}`, value: goals },
        { rank: null, name: "Lider", team: lead.teamName, logo: lead.teamLogo, value: `${lead.points} p` },
        { rank: null, name: "En golcü takım", team: atk.teamName, logo: atk.teamLogo, value: atk.goalsFor },
        { rank: null, name: "En az gol yiyen", team: def.teamName, logo: def.teamLogo, value: def.goalsAgainst },
        ...(king?.goals ? [{ rank: null, name: "Gol kralı", team: king.name, image: king.image, value: king.goals }] : []),
      ] };
    }
    case "cleanSheets": return ranked("Maç");
    case "fairPlay": return ranked("Ceza puanı");
    case "chances": return ranked("Pozisyon");
    case "duels": return ranked("Mücadele");
    case "aerials": return ranked("Hava topu");
    case "blocks": return ranked("Müdahale");
    case "caps": return ranked("Maç");
    case "mvp": return leaders("En değerliler", league, "Puan", (data?.mvp || []).filter((p) => p.points > 0).map((p) => ({ name: p.name, image: p.image, team: p.teamName, value: dec(p.points) })));
    case "goalRate": return leaders("Maç başına gol", league, "Ortalama", (data?.scorers || []).filter((p) => p.matches >= 3 && p.goals > 0).sort((a, b) => b.goals / b.matches - a.goals / a.matches).map((p) => ({ name: p.name, image: p.image, team: `${p.matches} maçta ${p.goals} gol`, value: dec(p.goals / p.matches) })));
    case "weekly": {
      const list = (data?.weekly?.items || []).slice(0, 5);
      return list.length ? { kind: "leaders", title: data.weekly.title || "Haftanın enleri", sub: data.weekly.subtitle || league, even: true, rows: list.map((x) => ({ rank: null, name: x.name, image: x.isTeam ? null : x.image, logo: x.isTeam ? x.teamLogo || x.image : null, team: x.awardLabel || x.teamName || "", value: x.stats?.goals ? `${x.stats.goals} gol` : "" })) } : null;
    }
    case "teamAssists": {
      const list = (data?.assists || []).filter((p) => p.assists > 0 && same(p.teamId, team?.id));
      return leaders(team?.name || "Takım", "Asist yapanları", "Asist", list.map((p) => ({ name: p.name, image: p.image, team: `${p.matches} maç`, value: p.assists })));
    }
    case "contributions": return ranked("Gol + asist");
    case "saves": return ranked("Kurtarış");
    case "ratings": return ranked("Puan");
    case "cards": return ranked("Kart");
    case "streaks": return ranked("Maç");
    case "assists": return leaders("Asist krallığı", league, "Asist", (data?.assists || []).filter((p) => p.assists > 0).map((p) => ({ name: p.name, image: p.image, team: p.teamName, value: p.assists })));
    case "attack": return leaders("En golcü takımlar", league, "Gol", teamRows([...played].sort((a, b) => b.goalsFor - a.goalsFor || a.played - b.played), (x) => x.goalsFor, (x) => `Maç başına ${dec(x.goalsFor / x.played)} gol`));
    case "defence": return leaders("En iyi savunmalar", league, "Yediği gol", teamRows([...played].sort((a, b) => a.goalsAgainst / a.played - b.goalsAgainst / b.played), (x) => x.goalsAgainst, (x) => `Maç başına ${dec(x.goalsAgainst / x.played)} gol yedi`));
    case "form": {
      const list = played.filter((x) => x.last5).map((x) => ({ ...x, fp: formPoints(x.last5) })).sort((a, b) => b.fp - a.fp || b.goalDiff - a.goalDiff).slice(0, 7);
      return list.length ? { kind: "form", title: "Form tablosu", sub: "Son 5 maç", rows: list.map((x, i) => ({ rank: i + 1, name: x.teamName, logo: x.teamLogo, last5: x.last5, points: x.fp, mark: mark(x.teamId) })) } : null;
    }
    case "teamScorers": {
      const list = (data?.scorers || []).filter((p) => p.goals > 0 && same(p.teamId, team?.id));
      return leaders(team?.name || "Takım", "Golcüleri", "Gol", list.map((p) => ({ name: p.name, image: p.image, team: `${p.matches} maç`, value: p.goals })));
    }
    case "teamNext":
    case "topMatches": {
      const list = (scene?.matches || []).filter((m) => (type === "teamNext" ? m.homeScore == null || m.status === "zamanlanmis" : m.homeScore != null) && !same(m.id, live?.match?.id)).slice(0, 5);
      return list.length ? { kind: "matches", title: type === "teamNext" ? team?.name || "Takım" : "En gollü maçlar", sub: type === "teamNext" ? "Sıradaki maçları" : league, rows: list.map((m) => matchRow(type === "teamNext" ? { ...m, homeScore: null } : m)) } : null;
    }
    case "playerGoals": {
      const p = scene?.player;
      const list = (scene?.items || []).filter((x) => num(x.value) > 0).slice(0, 5);
      if (!p || !list.length) return null;
      return { kind: "bars", title: "Gollerini nasıl attı", sub: league, name: p.name, image: p.image || player?.image || null, team: p.teamName || "", teamLogo: p.teamLogo || null, total: num(scene.total), rows: list.map((x) => ({ label: x.label, value: num(x.value) })) };
    }
    case "playerVs": {
      const a = scene?.left, b = scene?.right;
      if (!a?.name || !b?.name) return null;
      const want = ["Maç", "Gol", "Asist", "Gol / Maç"];
      return { kind: "compare", title: "Oyuncu karşılaştırma", sub: league, left: { name: a.name, image: a.image || null }, right: { name: b.name, image: b.image || null }, people: true, rows: (scene.rows || []).filter((x) => want.includes(x.label)).map((x) => ({ label: x.label === "Gol / Maç" ? "Maç başına gol" : x.label, left: num(x.left), right: num(x.right) })) };
    }
    case "player": {
      const p = scene?.player;
      const t = scene?.totals;
      if (!p || !t) return null;
      return {
        kind: "player", title: "Oyuncu kartı", sub: scene.scopeLabel || league, name: p.name, image: p.image || player?.image || null, team: p.teamName || player?.teamName || "", teamLogo: p.teamLogo || null, position: p.position || "",
        stats: [{ label: "Maç", value: num(t.matches) }, { label: "Gol", value: num(t.goals) }, { label: "Maç başı gol", value: dec(t.goalsPerMatch ?? (num(t.matches) ? num(t.goals) / num(t.matches) : 0)) }, { label: "Sarı kart", value: num(t.yellow) }],
      };
    }
    case "playerForm": {
      const p = scene?.player;
      const list = (scene?.rows || []).slice(0, 5);
      if (!p || !list.length) return null;
      return {
        kind: "leaders", title: p.name, sub: "Son maçlarındaki goller", even: true,
        rows: list.map((r, i) => ({ rank: i + 1, name: r.opponent || "Rakip", team: [shortDay(r.date), r.score].filter(Boolean).join(", "), logo: r.opponentLogo || null, value: num(r.goals) })),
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
      return list.length ? { kind: "leaders", title: "Gol krallığı", sub: league, unit: "Gol", rows: list.map((p, i) => ({ rank: p.rank || i + 1, name: p.name, image: p.image, team: p.teamName, value: p.goals })) } : null;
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
export function infoSceneQuery(type, { live, team, player, player2 } = {}) {
  const t = infoType(type);
  if (!t?.scene) return null;
  if (t.second) return player?.id && player2?.id && !same(player.id, player2.id) ? { type: t.scene, opts: { playerId: player.id, playerId2: player2.id } } : null;
  if (t.need === "player") return player?.id ? { type: t.scene, opts: { playerId: player.id } } : null;
  if (t.need === "team") return team?.id ? { type: t.scene, opts: { teamId: team.id } } : null;
  if (t.key !== "h2h") return { type: t.scene, opts: {} };
  return live?.homeTeamId && live?.awayTeamId ? { type: t.scene, opts: { teamId: live.homeTeamId, teamId2: live.awayTeamId } } : null;
}
