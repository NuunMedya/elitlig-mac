// Yayın grafikleri · ALTYAZININ LİG İÇERİĞİ (saf): web sitesindeki lig verisinden şerit blokları.
//   leagueTickerBlocks(data, { sections, stats, homeId, awayId, matchId })
// Bölümler yayın masasının altyazı seçimlerine uyar; stats: takım / oyuncu / lig istatistikleri.
import { shortDay } from "../infoCards";

const same = (a, b) => Number(a) > 0 && Number(a) === Number(b);
const dec = (v) => Number(v).toLocaleString("tr-TR", { maximumFractionDigits: 1 });
const best = (rows, val) => rows.reduce((a, r) => (!a || val(r) > val(a) ? r : a), null);

export function leagueTickerBlocks(data, { sections = {}, stats = true, homeId = null, awayId = null, matchId = null } = {}) {
  if (!data) return [];
  const on = (k) => sections[k] !== false;
  const out = [];
  const add = (key, tone, label, items) => {
    const list = items.filter((i) => i && i.text);
    if (!list.length) return;
    out.push({ type: "cat", tone, label, key: `lg-${key}` });
    list.forEach((i, n) => out.push({ type: "headline", key: `lg-${key}-${n}`, tone: "manset", tag: i.tag || "", text: i.text }));
  };
  const rows = (data.standings?.rows || []).filter((r) => r.teamName);
  const played = rows.filter((r) => r.played > 0);
  if (on("headlines")) add("results", "skor", "SONUÇLAR", (data.results || []).filter((m) => m.homeScore != null && !same(m.id, matchId)).slice(0, 6).map((m) => ({ text: `${m.homeName} ${m.homeScore} – ${m.awayScore} ${m.awayName}` })));
  if (on("standings")) add("table", "puan", "PUAN DURUMU", rows.slice(0, 8).map((r) => ({ tag: `${r.rank}.`, text: `${r.teamName} ${r.points} puan` })));
  if (on("scorers")) add("scorers", "gol", "GOL KRALLIĞI", (data.scorers || []).filter((p) => p.goals > 0).slice(0, 5).map((p, i) => ({ tag: `${p.rank || i + 1}.`, text: `${p.name}${p.teamName ? ` (${p.teamName})` : ""} ${p.goals} gol` })));
  if (sections.assists === true) add("assists", "asist", "ASİST KRALLIĞI", (data.assists || []).filter((p) => p.assists > 0).slice(0, 5).map((p, i) => ({ tag: `${p.rank || i + 1}.`, text: `${p.name}${p.teamName ? ` (${p.teamName})` : ""} ${p.assists} asist` })));
  if (stats && played.length) {
    const teams = [];
    for (const id of [homeId, awayId]) {
      const r = played.find((x) => same(x.teamId, id));
      if (r) teams.push({ text: `${r.teamName} ligde ${r.rank}. sırada: ${r.wins} galibiyet, ${r.draws} beraberlik, ${r.losses} mağlubiyet` }, { text: `${r.teamName} ${r.played} maçta ${r.goalsFor} gol attı, ${r.goalsAgainst} gol yedi` });
    }
    const att = best(played, (r) => r.goalsFor);
    const def = best(played, (r) => -r.goalsAgainst / r.played);
    const hot = played.filter((r) => /^W{4,5}$/.test(r.last5 || "")).slice(0, 2);
    if (att) teams.push({ text: `Ligin en golcü takımı ${att.teamName}: ${att.goalsFor} gol` });
    if (def) teams.push({ text: `Maç başına en az gol yiyen takım ${def.teamName}: ${dec(def.goalsAgainst / def.played)}` });
    hot.forEach((r) => teams.push({ text: `${r.teamName} son ${r.last5.length} maçının hepsini kazandı` }));
    add("teams", "puan", "TAKIMLAR", teams);
    const pl = [];
    for (const id of [homeId, awayId]) {
      const p = (data.scorers || []).find((x) => same(x.teamId, id) && x.goals > 0);
      if (p) pl.push({ text: `${p.teamName} takımının en golcüsü ${p.name}: ${p.matches ? `${p.matches} maçta ` : ""}${p.goals} gol` });
    }
    const avg = best((data.scorers || []).filter((p) => p.matches >= 3 && p.goals > 0), (p) => p.goals / p.matches);
    if (avg) pl.push({ text: `Maç başına en çok gol atan oyuncu ${avg.name}: ${dec(avg.goals / avg.matches)}` });
    add("players", "gol", "OYUNCULAR", pl);
    const games = Math.round(played.reduce((a, r) => a + r.played, 0) / 2);
    const goals = played.reduce((a, r) => a + r.goalsFor, 0);
    if (games && goals) add("league", "gundem", "LİGDE BU SEZON", [{ text: `${games} maç oynandı, ${goals} gol atıldı` }, { text: `Maç başına ortalama ${dec(goals / games)} gol` }]);
  }
  if (on("fixtures")) add("fixtures", "program", "MAÇ PROGRAMI", (data.fixtures || []).filter((m) => !same(m.id, matchId)).slice(0, 6).map((m) => ({ tag: [shortDay(m.date), m.time].filter(Boolean).join(" "), text: `${m.homeName} – ${m.awayName}` })));
  if (on("news")) add("news", "haber", "HABERLER", (data.news || []).slice(0, 5).map((n) => ({ text: n.title })));
  return out;
}
