// Panorama yayını · KART TASARIMLARI: aynı içeriğin farklı anlatımları (card.opts.look) ve lig özetleri.
//
//   puan durumu     zirve (ilk üç + kalanlar) · yarış (puan çubukları)
//   krallıklar      kürsü (ilk üç fotoğraflı) · tek tek (sayfa başına bir oyuncu)
//   maç listeleri   kutular · tek tek (sayfa başına bir maç, büyük)
//   numbers / form / attack / today   lig rakamları · formda takımlar · hücum ve savunma · günün maçları
// Renkler ve yazı tipleri temadan (T); gövde kutusu b, E: { T, M, now, card }.
import { drawCover, drawText, fillRound, initialsOf, roundRect } from "../graphics/canvas";
import { F, FC, crest, dayLabel, dots, emptyMsg, img, pageDots, pageOf, text, weekDay } from "./drawKit";

export const CARD_LOOKS = Object.freeze({
  standings: [["", "Tablo"], ["zirve", "Zirve"], ["yaris", "Puan yarışı"]],
  scorers: [["", "Liste"], ["kursu", "Kürsü"], ["tek", "Tek tek"]],
  assists: [["", "Liste"], ["kursu", "Kürsü"], ["tek", "Tek tek"]],
  mvp: [["", "Liste"], ["kursu", "Kürsü"], ["tek", "Tek tek"]],
  fixtures: [["", "Liste"], ["kutu", "Kutular"], ["tek", "Tek tek"]],
  results: [["", "Liste"], ["kutu", "Kutular"], ["tek", "Tek tek"]],
  live: [["", "Liste"], ["kutu", "Kutular"], ["tek", "Tek tek"]],
  today: [["", "Kutular"], ["tek", "Tek tek"]],
});
export const lookOf = (kind, v) => (CARD_LOOKS[kind]?.some(([k]) => k === v) ? v : "");

const UNIT = { goals: "gol", assists: "asist", points: "puan" };
const pager = (b, E, n, per) => { const pg = pageOf(n, per, E.now, E.card.since, E.card.sec); return pg; };
const dotsUnder = (ctx, pg, b, T) => pageDots(ctx, pg, b.x + b.w - 12, b.y + b.h + 20, T);
/** Uzun ad: önce punto küçülür, sonra kısalır. */
function name(ctx, M, t, x, y, maxW, px, w, color, align) {
  let s = px;
  for (const k of [0.88, 0.76, 0.66]) { ctx.font = FC(s, w); if (ctx.measureText(t).width <= maxW) break; s = px * k; }
  text(ctx, M, t, x, y, maxW, FC(s, w), color, align);
}
function photo(ctx, p, x, y, w, h, r, T) {
  ctx.save(); roundRect(ctx, x, y, w, h, r); ctx.clip();
  ctx.fillStyle = T.rowAlt; ctx.fillRect(x, y, w, h);
  if (!drawCover(ctx, img(p.image), x, y, w, h)) {
    if (img(p.teamLogo)) crest(ctx, p.teamLogo, x + w / 2 - Math.min(w, h) * 0.3, y + h / 2 - Math.min(w, h) * 0.3, Math.min(w, h) * 0.6, T, p.teamName);
    else drawText(ctx, initialsOf(p.name), x + w / 2, y + h / 2, { font: FC(Math.min(w, h) * 0.4, 800), color: T.muted, align: "center" });
  }
  ctx.restore();
}

/* ───────── puan durumu ───────── */
function standingsTop(ctx, b, d, E) {
  const { T, M } = E;
  const rows = d.rows || [];
  if (rows.length < 3) return emptyMsg(ctx, b, T, "Puan durumu henüz yok.");
  const wide = b.w >= 900;
  const topW = wide ? b.w * 0.56 : b.w;
  const topH = wide ? b.h : b.h * 0.5;
  const order = [1, 0, 2];
  const cw = (topW - 20) / 3;
  order.forEach((ri, i) => {
    const r = rows[ri];
    const h = topH * (ri === 0 ? 0.94 : ri === 1 ? 0.82 : 0.74);
    const x = b.x + 10 + i * cw + 6; const w = cw - 12; const y = b.y + topH - h - 6;
    fillRound(ctx, x, y, w, h, 16, ri === 0 ? T.head : T.rowAlt);
    const fg = ri === 0 ? T.headText : T.text; const cx = x + w / 2;
    const s = Math.min(w * 0.56, h * 0.36);
    crest(ctx, r.teamLogo, cx - s / 2, y + h * 0.08, s, T, r.teamName);
    name(ctx, M, r.teamName, cx, y + h * 0.54, w - 20, Math.min(34, h * 0.1), 700, fg, "center");
    drawText(ctx, String(r.points), cx, y + h * 0.74, { font: FC(Math.min(96, h * 0.26), 800), color: ri === 0 ? T.headText : T.accent, align: "center" });
    drawText(ctx, `${r.rank}. sıra, puan`, cx, y + h * 0.91, { font: F(Math.min(18, h * 0.055), 600), color: ri === 0 ? T.headText : T.muted, align: "center" });
  });
  const lb = wide ? { x: b.x + topW, y: b.y, w: b.w - topW, h: b.h } : { x: b.x, y: b.y + topH + 6, w: b.w, h: b.h - topH - 6 };
  const rest = rows.slice(3);
  const per = Math.max(2, Math.min(8, Math.floor(lb.h / 58)));
  const pg = pager(b, E, rest.length, per);
  const rh = lb.h / per;
  rest.slice(pg.page * per, pg.page * per + per).forEach((r, i) => {
    const cy = lb.y + i * rh + rh / 2; const s = Math.min(42, rh - 14);
    if (i) { ctx.fillStyle = T.line; ctx.fillRect(lb.x + 12, lb.y + i * rh, lb.w - 24, 1); }
    drawText(ctx, String(r.rank), lb.x + 36, cy, { font: FC(28, 700), color: T.muted, align: "center" });
    crest(ctx, r.teamLogo, lb.x + 62, cy - s / 2, s, T, r.teamName);
    text(ctx, M, r.teamName, lb.x + 62 + s + 14, cy, lb.w - s - 160, F(22, 700), T.text);
    drawText(ctx, String(r.points), lb.x + lb.w - 24, cy, { font: FC(34, 800), color: T.text, align: "right" });
  });
  dotsUnder(ctx, pg, b, T);
}
function bars(ctx, b, E, list, { value, max, label, sub }) {
  const { T, M } = E;
  const per = Math.max(3, Math.min(8, Math.floor(b.h / 66)));
  const pg = pager(b, E, list.length, per);
  const n = Math.min(per, list.length);
  const rh = b.h / n;
  const top = Math.max(1, max ?? Math.max(...list.map(value)));
  const grow = Math.min(1, Math.max(0, (E.now - (E.card.since || 0)) / 900));
  const lw = Math.min(b.w * 0.36, 420);
  list.slice(pg.page * per, pg.page * per + per).forEach((r, i) => {
    const cy = b.y + i * rh + rh / 2; const s = Math.min(52, rh - 16);
    crest(ctx, r.teamLogo, b.x + 16, cy - s / 2, s, T, r.teamName);
    text(ctx, M, r.teamName, b.x + 30 + s, sub ? cy - 10 : cy, lw - s - 30, F(Math.min(23, rh * 0.34), 700), T.text);
    if (sub) text(ctx, M, sub(r), b.x + 30 + s, cy + 16, lw - s - 30, F(16, 600), T.muted);
    const bx = b.x + lw + 14; const bw = b.w - lw - 120; const bh = Math.min(30, rh * 0.42);
    fillRound(ctx, bx, cy - bh / 2, bw, bh, bh / 2, T.rowAlt);
    fillRound(ctx, bx, cy - bh / 2, Math.max(bh, bw * (value(r) / top) * grow), bh, bh / 2, pg.page === 0 && i === 0 ? T.accent : T.head);
    drawText(ctx, label ? label(r) : String(value(r)), b.x + b.w - 20, cy, { font: FC(Math.min(44, rh * 0.62), 800), color: T.text, align: "right" });
  });
  dotsUnder(ctx, pg, b, T);
}
const standingsRace = (ctx, b, d, E) => (d.rows?.length ? bars(ctx, b, E, d.rows, { value: (r) => Math.max(0, r.points), sub: (r) => (r === d.rows[0] ? "Lider" : `Lidere ${d.rows[0].points - r.points} puan`) }) : emptyMsg(ctx, b, E.T, "Puan durumu henüz yok."));

/* ───────── krallıklar ───────── */
function podium(ctx, b, d, E) {
  const { T, M } = E;
  const list = (d.players || []).slice(0, 3); const m = d.metric || "goals";
  if (!list.length) return emptyMsg(ctx, b, T, "Bu kapsamda istatistik yok.");
  const order = list.length === 3 ? [1, 0, 2] : list.map((_, i) => i);
  const cw = Math.min(b.w / order.length, b.h * 0.86);
  const x0 = b.x + (b.w - cw * order.length) / 2;
  order.forEach((pi, i) => {
    const p = list[pi]; const first = pi === 0;
    const h = b.h * (first ? 0.98 : 0.86); const x = x0 + i * cw + 9; const w = cw - 18; const y = b.y + b.h - h;
    const ph = h - Math.min(150, h * 0.34);
    photo(ctx, p, x, y, w, h, 18, T);
    fillRound(ctx, x, y + ph, w, h - ph, 0, first ? T.accent : T.head);
    const fg = first ? T.accentText : T.headText; const fh = h - ph;
    fillRound(ctx, x, y, 58, 58, 0, first ? T.accent : T.head);
    drawText(ctx, String(pi + 1), x + 29, y + 30, { font: FC(42, 800), color: fg, align: "center" });
    name(ctx, M, p.name, x + 20, y + ph + fh * 0.36, w - 130, Math.min(38, fh * 0.32), 700, fg);
    text(ctx, M, p.teamName || "", x + 20, y + ph + fh * 0.7, w - 130, F(Math.min(19, fh * 0.17), 600), fg);
    drawText(ctx, String(p[m] ?? 0), x + w - 20, y + ph + fh * 0.4, { font: FC(Math.min(74, fh * 0.6), 800), color: fg, align: "right" });
    drawText(ctx, UNIT[m], x + w - 20, y + ph + fh * 0.8, { font: F(Math.min(18, fh * 0.16), 600), color: fg, align: "right" });
  });
}
function playerSolo(ctx, b, d, E) {
  const { T, M } = E;
  const list = (d.players || []).slice(0, 5); const m = d.metric || "goals";
  if (!list.length) return emptyMsg(ctx, b, T, "Bu kapsamda istatistik yok.");
  const pg = pager(b, E, list.length, 1); const p = list[pg.page];
  const tall = b.w < b.h * 1.15;
  const pw = tall ? b.w - 24 : Math.min(b.w * 0.42, b.h * 0.9); const ph = tall ? b.h * 0.5 : b.h - 16;
  photo(ctx, p, b.x + 12, b.y + 8, pw, ph, 18, T);
  const x = tall ? b.x + 26 : b.x + pw + 48; const w = b.x + b.w - x - 24; const y = tall ? b.y + ph + 20 : b.y; const h = tall ? b.h - ph - 20 : b.h;
  drawText(ctx, `${pg.page + 1}. sırada`, x, y + h * 0.14, { font: F(Math.min(26, h * 0.07), 700), color: T.accent });
  name(ctx, M, p.name, x, y + h * 0.3, w, Math.min(76, h * 0.2), 800, T.text);
  crest(ctx, p.teamLogo, x, y + h * 0.42, Math.min(44, h * 0.12), T, p.teamName);
  text(ctx, M, p.teamName || "", x + Math.min(44, h * 0.12) + 14, y + h * 0.42 + Math.min(44, h * 0.12) / 2, w - 60, F(Math.min(26, h * 0.075), 600), T.muted);
  const st = [[p[m] ?? 0, UNIT[m]], [p.matches, "maç"]].filter(([v]) => v != null && v !== "");
  if (p.matches > 0 && m !== "points") st.push([((p[m] || 0) / p.matches).toFixed(1).replace(".", ","), "maç başına"]);
  const cw = w / 3;
  st.forEach(([v, l], i) => {
    drawText(ctx, String(v), x + i * cw, y + h * 0.7, { font: FC(Math.min(i ? 72 : 110, h * (i ? 0.18 : 0.27)), 800), color: i ? T.text : T.accent });
    drawText(ctx, l, x + i * cw, y + h * 0.88, { font: F(Math.min(22, h * 0.065), 600), color: T.muted });
  });
  dotsUnder(ctx, pg, b, T);
}

/* ───────── maçlar ───────── */
const when = (m) => [`${dayLabel(m.date)} ${weekDay(m.date)}`.trim(), m.time].filter(Boolean).join(", ");
const played = (m) => m.homeScore != null && m.awayScore != null;
function matchTiles(ctx, b, d, E) {
  const { T, M } = E;
  const list = d.matches?.length ? d.matches : d.next || [];
  if (!list.length) return emptyMsg(ctx, b, T, "Gösterilecek maç yok.");
  const cols = b.w >= 1300 ? 3 : b.w >= 720 ? 2 : 1;
  const rowsN = Math.max(1, Math.min(cols === 1 ? 4 : 3, Math.floor(b.h / 190)));
  const per = cols * rowsN; const pg = pager(b, E, list.length, per);
  const page = list.slice(pg.page * per, pg.page * per + per);
  const cw = b.w / cols; const ch = Math.min(b.h / Math.ceil(page.length / cols), 330);
  page.forEach((m, i) => {
    const x = b.x + (i % cols) * cw + 7; const y = b.y + Math.floor(i / cols) * ch + 7; const w = cw - 14; const h = ch - 14;
    fillRound(ctx, x, y, w, h, 16, T.rowAlt);
    if (m.live) drawText(ctx, "Canlı", x + w / 2, y + h * 0.13, { font: F(18, 700), color: T.live, align: "center" });
    else text(ctx, M, when(m), x + w / 2, y + h * 0.13, w - 30, F(17, 600), T.muted, "center");
    const s = Math.min(h * 0.36, w * 0.22); const cy = y + h * 0.42;
    crest(ctx, m.homeLogo, x + w * 0.2 - s / 2, cy - s / 2, s, T, m.homeName); crest(ctx, m.awayLogo, x + w * 0.8 - s / 2, cy - s / 2, s, T, m.awayName);
    drawText(ctx, played(m) ? `${m.homeScore} - ${m.awayScore}` : m.time || "vs", x + w / 2, cy, { font: FC(Math.min(played(m) ? 72 : 48, h * 0.32), 800), color: m.live ? T.live : T.text, align: "center" });
    text(ctx, M, m.homeName, x + w * 0.2, y + h * 0.8, w * 0.36, F(Math.min(21, h * 0.1), 700), T.text, "center"); text(ctx, M, m.awayName, x + w * 0.8, y + h * 0.8, w * 0.36, F(Math.min(21, h * 0.1), 700), T.text, "center");
  });
  dotsUnder(ctx, pg, b, T);
}
function matchSolo(ctx, b, d, E) {
  const { T, M } = E;
  const list = (d.matches?.length ? d.matches : d.next || []).slice(0, 6);
  if (!list.length) return emptyMsg(ctx, b, T, "Gösterilecek maç yok.");
  const pg = pager(b, E, list.length, 1); const m = list[pg.page];
  const s = Math.min(b.h * 0.42, b.w * 0.24); const cy = b.y + b.h * 0.42;
  for (const [cx, logo, nm, sc, o] of [[b.x + b.w * 0.2, m.homeLogo, m.homeName, m.homeScore, m.awayScore], [b.x + b.w * 0.8, m.awayLogo, m.awayName, m.awayScore, m.homeScore]]) {
    crest(ctx, logo, cx - s / 2, cy - s / 2, s, T, nm);
    name(ctx, M, nm, cx, b.y + b.h * 0.77, b.w * 0.36, Math.min(46, b.h * 0.1), 800, !played(m) || sc >= o ? T.text : T.muted, "center");
  }
  drawText(ctx, played(m) ? `${m.homeScore} - ${m.awayScore}` : m.time || "vs", b.x + b.w / 2, cy, { font: FC(Math.min(played(m) ? 170 : 110, b.h * 0.34, b.w * 0.15), 800), color: m.live ? T.live : T.text, align: "center" });
  text(ctx, M, m.live ? "Canlı" : [when(m), m.field].filter(Boolean).join(", "), b.x + b.w / 2, b.y + b.h * 0.92, b.w - 80, F(Math.min(24, b.h * 0.055), 600), m.live ? T.live : T.muted, "center");
  dotsUnder(ctx, pg, b, T);
}

/* ───────── lig özetleri ───────── */
function numbers(ctx, b, d, E) {
  const { T, M } = E;
  if (!d.stats?.length) return emptyMsg(ctx, b, T, "Bu lig için henüz maç yok.");
  const cols = b.w >= 860 ? 3 : 2; const rowsN = Math.ceil(d.stats.length / cols); const cw = b.w / cols; const ch = b.h / rowsN;
  const grow = 1 - (1 - Math.min(1, Math.max(0, (E.now - (E.card.since || 0)) / 1200))) ** 3;
  d.stats.forEach((s, i) => {
    const x = b.x + (i % cols) * cw + 7; const y = b.y + Math.floor(i / cols) * ch + 7; const w = cw - 14; const h = ch - 14; const hot = i === 0;
    fillRound(ctx, x, y, w, h, 16, hot ? T.accent : T.rowAlt);
    const v = s.dec ? (s.value * grow).toFixed(1).replace(".", ",") : String(Math.round(s.value * grow));
    drawText(ctx, v, x + 26, y + h * 0.42, { font: FC(Math.min(120, h * 0.56), 800), color: hot ? T.accentText : T.text });
    text(ctx, M, s.label, x + 28, y + h * 0.82, w - 50, F(Math.min(24, h * 0.12), 600), hot ? T.accentText : T.muted);
  });
}
function form(ctx, b, d, E) {
  const { T, M } = E;
  const list = d.rows || [];
  if (!list.length) return emptyMsg(ctx, b, T, "Form bilgisi henüz yok.");
  const rh = b.h / list.length; const dd = Math.min(46, rh * 0.5, b.w * 0.055);
  list.forEach((r, i) => {
    const cy = b.y + i * rh + rh / 2; const s = Math.min(60, rh - 18);
    if (i) { ctx.fillStyle = T.line; ctx.fillRect(b.x + 14, b.y + i * rh, b.w - 28, 1); }
    crest(ctx, r.teamLogo, b.x + 18, cy - s / 2, s, T, r.teamName);
    const dw = 5 * (dd + 5); const rx = b.x + b.w - 20;
    text(ctx, M, r.teamName, b.x + 36 + s, cy - 12, b.w - s - dw - 190, F(Math.min(25, rh * 0.32), 700), T.text);
    text(ctx, M, r.streak > 1 ? `${r.streak} maçtır kazanıyor` : `Son ${r.last5.length} maçta ${r.formPts} puan`, b.x + 36 + s, cy + 18, b.w - s - dw - 190, F(17, 600), T.muted);
    dots(ctx, r.last5, rx - 110 - dw, cy, dd, T);
    drawText(ctx, String(r.formPts), rx, cy, { font: FC(Math.min(56, rh * 0.62), 800), color: i ? T.text : T.accent, align: "right" });
  });
}
function attack(ctx, b, d, E) {
  const { T, M } = E;
  if (!d.best?.length) return emptyMsg(ctx, b, T, "Bu lig için henüz maç yok.");
  const half = b.w / 2;
  [["En çok gol atanlar", d.best, "goalsFor"], ["En az gol yiyenler", d.wall, "goalsAgainst"]].forEach(([t, list, k], c) => {
    const x = b.x + c * half + 10; const w = half - 20; const head = 52; const rh = (b.h - head) / Math.max(1, list.length);
    drawText(ctx, t, x + 14, b.y + 26, { font: F(Math.min(25, w * 0.05), 700), color: c ? T.text : T.accent });
    list.forEach((r, i) => {
      const y = b.y + head + i * rh; const cy = y + rh / 2; const s = Math.min(50, rh - 18);
      fillRound(ctx, x, y + 4, w, rh - 8, 12, i ? T.rowAlt : c ? T.head : T.accent);
      const fg = i ? T.text : c ? T.headText : T.accentText;
      crest(ctx, r.teamLogo, x + 14, cy - s / 2, s, T, r.teamName);
      text(ctx, M, r.teamName, x + 28 + s, cy, w - s - 130, F(Math.min(23, rh * 0.32), 700), fg);
      drawText(ctx, String(r[k]), x + w - 20, cy, { font: FC(Math.min(52, rh * 0.64), 800), color: fg, align: "right" });
    });
  });
}

const LOOKS = { zirve: standingsTop, yaris: standingsRace, kursu: podium };
/** Seçilen tasarımın çizicisi (yoksa null: türün kendi çizimi). */
export function lookBody(kind, look) {
  if (!lookOf(kind, look)) return null;
  if (look === "kutu") return matchTiles;
  if (look === "tek") return ["scorers", "assists", "mvp"].includes(kind) ? playerSolo : matchSolo;
  return LOOKS[look] || null;
}
export const SHOW_BODIES = { numbers, form, attack, today: matchTiles };

/** Lig özetlerinin verisi (saf). */
export function leagueNumbers(rows, players = []) {
  const played = Math.round(rows.reduce((s, r) => s + r.played, 0) / 2);
  if (!played) return [];
  const goals = rows.reduce((s, r) => s + r.goalsFor, 0);
  const draws = Math.round(rows.reduce((s, r) => s + r.draws, 0) / 2);
  return [
    { label: "Atılan gol", value: goals }, { label: "Oynanan maç", value: played }, { label: "Maç başına gol", value: goals / played, dec: true },
    { label: "Takım", value: rows.length }, { label: "Berabere biten maç", value: draws }, { label: players[0] ? `${players[0].name} attı` : "En golcü takımın golü", value: players[0]?.goals || Math.max(...rows.map((r) => r.goalsFor)) },
  ];
}
export function formRows(rows, n = 5) {
  return rows.filter((r) => r.last5).map((r) => {
    const l = r.last5; let streak = 0;
    for (let i = l.length - 1; i >= 0 && l[i] === "W"; i -= 1) streak += 1;
    return { teamId: r.teamId, teamName: r.teamName, teamLogo: r.teamLogo, last5: l, streak, formPts: [...l].reduce((s, c) => s + (c === "W" ? 3 : c === "D" ? 1 : 0), 0) };
  }).sort((a, b) => b.formPts - a.formPts || b.streak - a.streak).slice(0, n);
}
export function attackRows(rows, n = 5) {
  const p = rows.filter((r) => r.played > 0);
  return { best: [...p].sort((a, b) => b.goalsFor - a.goalsFor).slice(0, n), wall: [...p].sort((a, b) => a.goalsAgainst - b.goalsAgainst || b.played - a.played).slice(0, n) };
}
export function dayMatches(data, today) {
  const seen = new Set();
  return [...(data?.live || []).map((m) => ({ ...m, live: true })), ...(data?.results || []), ...(data?.fixtures || [])].filter((m) => (m.live || m.date === today) && !seen.has(m.id) && seen.add(m.id)).slice(0, 12);
}
