// Yayın grafikleri · ÖRNEKLER: bir paketin her ekranda nasıl durduğu (gerçek çizim, seçili maç ya da örnek maç).
//   previewOf(base, pkg, kind, { teams, notices }) → { snapshot, area, led }   (AirThumb'a verilir)
import logoInline from "../../../assets/elitlig-beyaz.png?inline";
import { DEFAULT_BRANDING, buildGraphicsSnapshot } from "../../../lib/studio/graphics";
import { applyPackageToSnapshot, materializePackage } from "../../../lib/studio/graphics/packages";

const SAMPLE_LIVE = {
  match: { id: 0, first_team_name: "Ankara Gençlikspor", second_team_name: "Karadeniz FK", league_name: "Elit Lig", season_name: "2026 Güz", match_field: "Yenimahalle Sahası", date: "2026-11-09", time: "21:00" },
  homeName: "Ankara Gençlikspor", awayName: "Karadeniz FK", score: { home: 2, away: 1 }, period: 2, running: true, status: "canli",
  timer: { base_ms: 63 * 60000 + 12000, base_at: null, running: false },
  events: [
    { id: 1, takim_id: 3, olay_kodu: "GOAL_RIGHT_FOOT", dakika: 6, oyuncu_id: 101 },
    { id: 2, takim_id: 8, olay_kodu: "GOAL_HEADER", dakika: 14, oyuncu_id: 201 },
    { id: 3, takim_id: 8, olay_kodu: "YELLOW_CARD", dakika: 19, oyuncu_id: 202 },
    { id: 4, takim_id: 3, olay_kodu: "GOAL_PENALTY", dakika: 38, oyuncu_id: 102 },
  ],
  homeTeamId: 3, awayTeamId: 8, logos: { home: null, away: null },
  nameOf: (id) => ({ 101: "Can Aydın", 102: "Mert Kılıç", 201: "Selim Kara", 202: "Hakan Öz" }[id] || null),
  squads: { home: [], away: [] },
};
const SUBTITLE = { customHeadlines: [{ tag: "MANŞET", text: "Elit Lig'de haftanın maçı canlı yayında" }, { tag: "DUYURU", text: "Maç sonu röportajları birazdan" }], sections: { custom: true, headlines: true, scorers: false, ai: false } };
let sample = null;
const sampleSnapshot = () => (sample ||= buildGraphicsSnapshot(SAMPLE_LIVE, { branding: DEFAULT_BRANDING, defaultLogo: logoInline, variant: "scoreboard", variantSince: 1, subtitle: { onAir: true, settings: SUBTITLE, epoch: 1 } }));

const FULL = [0, 0, 1920, 1080];
export const PREVIEW_KINDS = Object.freeze([
  { key: "scoreboard", label: "Üst çubuk", area: [20, 14, 700, 262] },
  { key: "scoreboardv2", label: "Üst liste", area: [30, 20, 540, 202] },
  { key: "bottomboard", label: "Alt orta", area: [400, 758, 1120, 322] },
  { key: "goal", label: "Gol bildirimi", area: [520, 790, 880, 290] },
  { key: "subtitle", label: "Altyazı", area: [20, 830, 700, 262] },
  { key: "interview", label: "Röportaj", area: [40, 700, 700, 262] },
  { key: "halftime", label: "Devre arası", area: FULL },
  { key: "pre_match", label: "Maç öncesi", area: FULL },
  { key: "post_match", label: "Maç sonu", area: FULL },
  { key: "led", label: "LED ekran", area: FULL, led: true },
]);
const KLASIK_INTERVIEW = [400, 780, 1120, 280];

export function previewOf(base, pkg, kind = "scoreboard", { teams = null, notices = null } = {}) {
  const def = PREVIEW_KINDS.find((k) => k.key === kind) || PREVIEW_KINDS[0];
  const ex = sampleSnapshot();
  const b = base?.match?.id ? base : ex;
  const p = pkg ? materializePackage(pkg, { teams }) : null;
  const variant = ["goal", "subtitle", "interview"].includes(def.key) ? "off" : def.led ? "scoreboard" : def.key;
  const snap = {
    ...b, variant, variantSince: 1, visibility: null, fade: null, qr: null, info: null, sponsorMedia: null, event: null, goal: null,
    ...(notices ? { notices } : {}),
    subtitle: { ...b.subtitle, onAir: def.key === "subtitle", epoch: 1, blocks: b.subtitle?.blocks?.length ? b.subtitle.blocks : ex.subtitle.blocks },
    interview: { ...b.interview, onAir: def.key === "interview", since: 1, title: b.interview?.title || "Maçın yıldızı", people: b.interview?.people?.length ? b.interview.people : [{ name: "Can Aydın", role: "Kaptan", side: "home", teamName: b.match.homeName }] },
  };
  if (def.key === "goal") {
    snap.goal = { id: 1, label: "Gol", player: "Mert Kılıç", number: "10", image: null, side: "home", team: b.match.homeName, minute: 38, nth: 1, since: 1, until: 1e15 };
    // Galeride bütün paketler aynı boyda; ayar ekranında seçilen boy.
    if (!notices) snap.notices = { goal: "bant", card: "satir", size: 100, pos: "bc" };
  }
  return { snapshot: applyPackageToSnapshot(snap, p), area: def.key === "interview" && (!p || p.skin === "klasik") ? KLASIK_INTERVIEW : def.area, led: Boolean(def.led) };
}
