// Örnek panorama verisi (kurgu takım ve oyuncular): testler ve ekran görüntüleri.
module.exports = function panoData(today = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10)) {
  const crest = (c, t) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='100' height='100'><path d='M50 4 90 18v34c0 24-18 37-40 45C28 89 10 76 10 52V18z' fill='${c}' stroke='#fff' stroke-width='5'/><text x='50' y='62' font-size='34' font-weight='800' font-family='sans-serif' text-anchor='middle' fill='#fff'>${t}</text></svg>`)}`;
  const man = (c) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='300' height='340'><rect width='300' height='340' fill='#c9ced8'/><circle cx='150' cy='125' r='62' fill='#8d6b52'/><path d='M40 340c0-80 50-120 110-120s110 40 110 120z' fill='${c}'/></svg>`)}`;
  const T = [["Yıldırımspor", "#b3261e", "YS", 31, 44, 14, "WWWWW"], ["Ankara Gençlikspor", "#7a1fd1", "AG", 28, 40, 17, "WWDWW"], ["Doğu Kartalları", "#14663b", "DK", 27, 36, 20, "LWWWD"], ["Karadeniz FK", "#0f5c8c", "KF", 22, 32, 23, "DDWLW"], ["Mamak Gücü", "#c2570c", "MG", 19, 28, 26, "LLWDL"], ["Etlik United", "#0e7490", "EU", 16, 24, 29, "WLLLD"], ["Batıkent SK", "#475569", "BS", 12, 20, 33, "LLLLL"]];
  const rows = T.map(([teamName, c, t, points, goalsFor, goalsAgainst, last5], i) => ({ rank: i + 1, teamId: i + 1, teamName, teamLogo: crest(c, t), played: 12, wins: Math.floor(points / 3), draws: points % 3, losses: 12 - Math.floor(points / 3) - (points % 3), goalsFor, goalsAgainst, goalDiff: goalsFor - goalsAgainst, points, last5 }));
  const m = (id, a, b, hs, as, time, date = today) => ({ id, homeName: T[a][0], awayName: T[b][0], homeId: a + 1, awayId: b + 1, homeLogo: rows[a].teamLogo, awayLogo: rows[b].teamLogo, homeScore: hs, awayScore: as, date, time, field: "Merkez Saha" });
  const people = (k, vals) => [["Can Aydın", 1], ["Selim Kara", 3], ["Mert Kılıç", 0], ["Emre Taş", 2], ["Okan Yel", 4]].map(([name, t], i) => ({ rank: i + 1, playerId: 100 + i, name, image: man(T[t][1]), teamId: t + 1, teamName: T[t][0], teamLogo: rows[t].teamLogo, matches: 12, [k]: vals[i] }));
  return {
    source: "server", today, scope: { city: { id: 1, label: "Ankara" }, league: { id: 1, label: "Süper Lig" }, season: { id: 1, label: "2026" } },
    options: { cities: [{ id: 1, label: "Ankara" }, { id: 2, label: "İzmir" }], leagues: [{ id: 1, label: "Süper Lig" }], seasons: [{ id: 1, label: "2026" }], groups: [] },
    standings: { rows }, results: [m(1, 0, 5, 3, 1, "19:00"), m(2, 4, 6, 3, 2, "20:00"), m(3, 2, 3, 0, 0, "21:00"), m(4, 1, 0, 2, 4, "22:00")], fixtures: [m(5, 0, 2, null, null, "20:00", "2030-01-04"), m(6, 1, 3, null, null, "21:00", "2030-01-04"), m(7, 5, 6, null, null, "22:00", "2030-01-05")], live: [m(8, 6, 1, 1, 2, "20:30")],
    scorers: people("goals", [17, 15, 13, 11, 9]), assists: people("assists", [12, 9, 8, 7, 5]), mvp: people("points", [41, 38, 33, 29, 27]), weekly: null,
    news: [{ id: 1, title: "Kış kupası fikstürü açıklandı", summary: "Kura çekimi tamamlandı, ilk maçlar cumartesi oynanacak.", category: "Kupa" }], sponsors: [], errors: [],
  };
};
