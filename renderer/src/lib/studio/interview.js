// Yayın Stüdyosu · RÖPORTAJ akışı: kiminle konuşulur, reji ona ne sorar (saf; React yok).
const same = (a, b) => a != null && b != null && String(a) === String(b);

/** Olay kodu → "goal" | "own" | "assist" | "yellow" | "red" | null */
export function eventKind(ev) {
  const c = String(ev?.olay_kodu || "").toUpperCase();
  if (/SAVE|MISS|DISALLOW/.test(c)) return null;
  if (c.includes("OWN_GOAL")) return "own";
  if (c.includes("GOAL")) return "goal";
  if (c.includes("ASSIST")) return "assist";
  if (c.includes("RED")) return "red";
  if (c.includes("YELLOW")) return "yellow";
  return null;
}

/** Oyuncunun bu maçtaki işleri: { goal, own, assist, yellow, red, minutes: [gol dk] } */
export function playerInMatch(live, playerId) {
  const out = { goal: 0, own: 0, assist: 0, yellow: 0, red: 0, minutes: [] };
  if (playerId == null) return out;
  for (const ev of live?.events || []) {
    const k = eventKind(ev);
    if (!k || !same(ev.oyuncu_id, playerId)) continue;
    out[k] += 1;
    if (k === "goal" && Number(ev.dakika) > 0) out.minutes.push(Number(ev.dakika));
  }
  return out;
}
const did = (s) => [s.goal && `${s.goal} gol`, s.assist && `${s.assist} asist`].filter(Boolean).join(", ");

/** Kadrolar tek listede; bu maçta gol / asist yapanlar "one" sekmesinde, en etkili önce. */
export function guestLists(live) {
  const all = ["home", "away"].flatMap((side) => (live?.squads?.[side] || []).map((p) => {
    const s = playerInMatch(live, p.id);
    return { playerId: p.id, name: p.name, number: p.number ?? "", image: p.image || "", side, teamName: side === "home" ? live.homeName : live.awayName, note: did(s), score: s.goal * 3 + s.assist * 2 };
  }));
  return { star: all.filter((p) => p.score).sort((a, b) => b.score - a.score), home: all.filter((p) => p.side === "home"), away: all.filter((p) => p.side === "away"), all };
}

/** Reji / sunucu notları: soruya çevrilecek kısa bilgiler. totals: oyuncunun lig toplamı (isteğe bağlı). */
export function guestNotes(live, guest, totals = null) {
  if (!guest) return [];
  const notes = [];
  const m = playerInMatch(live, guest.playerId);
  const mins = m.minutes.length ? ` (${m.minutes.map((x) => `${x}'`).join(", ")})` : "";
  if (m.goal) notes.push(`Bu maçta ${m.goal} gol attı${mins}`);
  if (m.assist) notes.push(`Bu maçta ${m.assist} asist yaptı`);
  if (m.red) notes.push("Bu maçta kırmızı kart gördü");
  else if (m.yellow) notes.push("Bu maçta sarı kart gördü");
  if (["home", "away"].includes(guest.side) && live?.score) {
    const us = Number(live.score[guest.side]) || 0;
    const them = Number(live.score[guest.side === "home" ? "away" : "home"]) || 0;
    notes.push(us === them ? `Skor ${us}-${them}, maç berabere` : us > them ? `Takımı ${us}-${them} önde` : `Takımı ${us}-${them} geride`);
    if (live.status === "yayinlanmis") notes[notes.length - 1] = us === them ? `Maç ${us}-${them} berabere bitti` : us > them ? `Takımı ${us}-${them} kazandı` : `Takımı ${us}-${them} kaybetti`;
  }
  const n = (v) => Number(v) || 0;
  if (totals && n(totals.matches)) notes.push(`Ligde ${n(totals.matches)} maçta ${n(totals.goals)} gol attı`);
  return notes;
}

/** Maçın anına göre bant başlığı. */
export function titleForMoment(live) {
  if (live?.status === "yayinlanmis") return "MAÇ SONU RÖPORTAJI";
  if (live?.status !== "canli") return "MAÇ ÖNCESİ RÖPORTAJ";
  return live.phase === "halftime" ? "DEVRE ARASI RÖPORTAJ" : "RÖPORTAJ";
}
