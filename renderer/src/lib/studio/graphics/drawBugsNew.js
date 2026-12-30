// Yayın grafikleri · SKORBORD: Kupa, Neon, Tabela, Katman biçimleri (yatay ve iki satırlı) ve
// bütün temalı biçimlerin ortak ALT ORTA skorbordu (tam adlar, saat, golcüler).
import { clockText, periodLabel } from "../scorebug";
import { drawContain, drawText, fitText, roundRect } from "./canvas";
import { snapshotClockMs } from "./snapshot";
import { inkOn } from "./themes";
import { plate, shape } from "./drawThemes";

export const NEW_SKINS = new Set(["kesik", "neon", "tabela", "katman"]);
const sq = (S) => ({ ...S, skew: 0 });
const colOf = (S, side) => (side === "home" ? S.home : S.away);
const nice = (p) => periodLabel(p).replace("YARI", "yarı").replace("UZATMA", "Uzatma");
const clockOf = (snap, now) => (snap.match.finished ? { main: "Maç sonu", sub: "" } : { main: clockText(snapshotClockMs(snap.match.clock, now)), sub: nice(snap.match.period) });

/** Tabela rakam kutusu: ortasından ince çizgi geçer. */
export function tile(ctx, S, x, y, w, h, text, font, color = S.digit) {
  roundRect(ctx, x, y, w, h, Math.min(8, h * 0.1));
  ctx.fillStyle = S.body2; ctx.fill();
  drawText(ctx, text, x + w / 2, y + h / 2 + h * 0.03, { font, color, align: "center" });
  ctx.fillStyle = "rgba(0,0,0,0.5)"; ctx.fillRect(x, y + h / 2 - 0.75, w, 1.5);
}
const glowOn = (ctx, S, col) => { if (S.glow) { ctx.shadowColor = col; ctx.shadowBlur = 12; } };

/** Yatay skorbord. */
export function rowNew(ctx, E, S, snap, { x, y }) {
  const m = snap.match;
  const c = clockOf(snap, E.now);
  const h = 56;
  const sans = S.key === "neon";
  const cf = S.D(sans ? 21 : 30, sans ? 700 : 800);
  const sf = S.D(sans ? 28 : 38, 800);
  const kf = S.F(20, 700);
  const pf = S.F(13, 600);
  const team = (code) => 16 + 32 + 11 + Math.max(50, E.M(code, cf, 0.5)) + 16;
  const hw = team(m.homeCode);
  const aw = team(m.awayCode);
  const sw = Math.max(50, E.M(String(m.homeScore), sf) + 26, E.M(String(m.awayScore), sf) + 26);
  const mainW = hw + sw * 2 + aw;
  const kw = 16 + Math.max(E.M("00:00", kf), E.M(c.main, kf)) + (c.sub ? 9 + E.M(c.sub, pf) : 0) + 16;
  const below = S.ledge;
  const cy = y + h / 2 + 1;
  const sx = x + hw;
  if (below) { // Katman: saat, bandın altına takılı ikinci kat
    plate(ctx, x + 14, y + h - 6, mainW - 28, 40, S, { fill: S.body2, r: [0, 0, S.r, S.r] });
  }
  plate(ctx, x, y, below ? mainW : mainW + kw, h, S, { r: S.r });
  ctx.save();
  shape(ctx, x, y, below ? mainW : mainW + kw, h, S, S.r); ctx.clip();
  if (S.key === "kesik") {
    ctx.fillStyle = S.accent; ctx.fillRect(sx, y, sw * 2, h);
    ctx.fillStyle = "rgba(0,0,0,0.25)"; ctx.fillRect(sx + sw - 0.75, y + 12, 1.5, h - 24);
    ctx.fillStyle = S.body2; ctx.fillRect(x + mainW, y, kw, h);
  } else if (S.key === "katman") {
    ctx.fillStyle = "#ffffff"; ctx.fillRect(sx, y, sw * 2, h);
    ctx.fillStyle = "#d9dce3"; ctx.fillRect(sx + sw - 0.75, y + 12, 1.5, h - 24);
    ctx.fillStyle = S.home; ctx.fillRect(x, y, 8, h);
    ctx.fillStyle = S.away; ctx.fillRect(x + mainW - 8, y, 8, h);
  } else if (S.key === "neon") {
    ctx.fillStyle = S.line; ctx.fillRect(sx, y + 10, 1.5, h - 20); ctx.fillRect(sx + sw * 2, y + 10, 1.5, h - 20); ctx.fillRect(x + mainW, y + 10, 1.5, h - 20);
  } else {
    ctx.fillStyle = S.line; ctx.fillRect(x + mainW - 0.75, y + 10, 1.5, h - 20);
  }
  ctx.restore();
  if (S.key !== "katman") {
    ctx.save(); glowOn(ctx, S, S.home);
    ctx.fillStyle = S.home; ctx.fillRect(x + 16, y + h - 7, hw - 32, 3);
    glowOn(ctx, S, S.away);
    ctx.fillStyle = S.away; ctx.fillRect(sx + sw * 2 + 16, y + h - 7, aw - 32, 3);
    ctx.restore();
  }
  const ty = cy - (S.key === "katman" ? 0 : 2);
  drawContain(ctx, E.img(snap.logos.home), x + 16, y + 10, 32, 32);
  drawText(ctx, m.homeCode, x + 59, ty, { font: cf, color: S.text, spacing: 0.5 });
  drawContain(ctx, E.img(snap.logos.away), x + mainW - 48, y + 10, 32, 32);
  drawText(ctx, m.awayCode, x + mainW - 59, ty, { font: cf, color: S.text, align: "right", spacing: 0.5 });
  [m.homeScore, m.awayScore].forEach((v, i) => {
    const bx = sx + sw * i;
    if (S.tiles) tile(ctx, S, bx + 3, y + 6, sw - 6, h - 12, String(v), sf);
    else drawText(ctx, String(v), bx + sw / 2, cy, { font: sf, color: S.key === "kesik" ? inkOn(S.accent) : S.key === "katman" ? "#101218" : S.accent, align: "center" });
  });
  if (below) {
    drawText(ctx, c.main, x + 34, y + h + 15, { font: S.F(18, 700), color: S.chipText });
    drawText(ctx, c.sub || snap.match.league, x + mainW - 34, y + h + 15, { font: S.F(14, 600), color: S.chipText, align: "right" });
    return { x, y, w: mainW, h: h + 34 };
  }
  drawText(ctx, c.main, x + mainW + 16, cy, { font: kf, color: S.tiles ? S.digit : S.text });
  if (c.sub) drawText(ctx, c.sub, x + mainW + kw - 16, cy, { font: pf, color: S.sub, align: "right" });
  return { x, y, w: mainW + kw, h };
}

/** İki satırlı skorbord (V2). */
export function stackNew(ctx, E, S, snap, { x, y }) {
  const m = snap.match;
  const c = clockOf(snap, E.now);
  const rowH = 54;
  const sans = S.key === "neon";
  const nf = S.D(sans ? 19 : 28, 700);
  const sf = S.D(sans ? 27 : 37, 800);
  const nameW = Math.min(260, Math.max(130, E.M(m.homeName, nf), E.M(m.awayName, nf)));
  const w = 22 + 34 + 12 + nameW + 16 + 62;
  const headH = S.key === "kesik" ? 38 : 0;
  const footH = S.key === "kesik" ? 0 : 38;
  const h = rowH * 2 + headH + (S.ledge ? 0 : footH);
  const text = [c.main, c.sub].filter(Boolean).join("  ");
  if (S.ledge) plate(ctx, x + 12, y + rowH * 2 - 6, w - 24, footH + 6, S, { fill: S.body2, r: [0, 0, S.r, S.r] });
  plate(ctx, x, y, w, h, S, { r: S.r });
  ctx.save();
  shape(ctx, x, y, w, h, S, S.r); ctx.clip();
  if (headH) { ctx.fillStyle = S.accent; ctx.fillRect(x, y, w, headH); }
  ["home", "away"].forEach((side, i) => {
    const ry = y + headH + i * rowH;
    const col = colOf(S, side);
    if (S.key === "katman") { ctx.fillStyle = "#fff"; ctx.fillRect(x + w - 62, ry, 62, rowH); }
    ctx.save(); glowOn(ctx, S, col);
    ctx.fillStyle = col; ctx.fillRect(x + (sans ? 8 : 0), ry + (sans ? 11 : 0), sans ? 4 : 8, rowH - (sans ? 22 : 0));
    ctx.restore();
    if (i) { ctx.fillStyle = S.line; ctx.fillRect(x + 8, ry, w - 8, 1.5); }
    drawContain(ctx, E.img(snap.logos[side]), x + 22, ry + 10, 34, 34);
    drawText(ctx, fitText(side === "home" ? m.homeName : m.awayName, nameW, nf, E.M), x + 68, ry + rowH / 2 + 1, { font: nf, color: S.text });
    const v = String(side === "home" ? m.homeScore : m.awayScore);
    if (S.tiles) tile(ctx, S, x + w - 58, ry + 5, 50, rowH - 10, v, sf);
    else drawText(ctx, v, x + w - 31, ry + rowH / 2 + 1, { font: sf, color: S.key === "katman" ? "#101218" : S.accent, align: "center" });
  });
  if (!headH && !S.ledge) { ctx.fillStyle = S.body2; ctx.fillRect(x, y + rowH * 2, w, footH); }
  ctx.restore();
  const ky = headH ? y + headH / 2 + 1 : y + rowH * 2 + footH / 2 + 1;
  const kc = headH ? inkOn(S.accent) : S.ledge ? S.chipText : S.tiles ? S.digit : S.text;
  drawText(ctx, text, x + (S.ledge ? 30 : 22), ky, { font: S.F(18, 700), color: kc });
  if (snap.match.league) drawText(ctx, fitText(snap.match.league, w - 80 - E.M(text, S.F(18, 700)), S.F(14, 600), E.M), x + w - (S.ledge ? 30 : 18), ky, { font: S.F(14, 600), color: headH || S.ledge ? kc : S.sub, align: "right" });
  return { x, y, w, h: rowH * 2 + headH + footH };
}

const minutesText = (r) => `${r.name} ${r.minutes.map((v) => `${v}'`).join(", ")}`;

/** Alt orta skorbord: bütün temalı biçimlerde tam adlar, ortada skor, saat ve golcüler. */
export function bugWide(ctx, E, S0, snap, { bottom }) {
  const m = snap.match;
  const S = S0;
  const c = clockOf(snap, E.now);
  const h = 74;
  const thin = S.key === "cam" || S.key === "neon";
  const nf = S.D(thin ? 25 : 35, thin ? 700 : 800);
  const sf = S.D(thin ? 40 : 54, 800);
  const gf = S.F(16, 600);
  const rows = { home: snap.scorers?.home || [], away: snap.scorers?.away || [] };
  const teamW = Math.min(430, Math.max(250, 16 + 48 + 16 + Math.max(E.M(m.homeName, nf), E.M(m.awayName, nf)) + 34 + h * S.skew));
  const sw = Math.max(78, E.M(String(Math.max(m.homeScore, m.awayScore)), sf) + 40);
  const w = teamW * 2 + sw * 2;
  const x = (E.W - w) / 2;
  const hasG = rows.home.length || rows.away.length;
  const gh = hasG ? 34 : 0;
  const y = bottom - h - gh;
  const cy = y + h / 2 + 1;
  const mid = E.W / 2;
  const kf = S.F(18, 700);
  const kText = [c.main, c.sub].filter(Boolean).join("  ");
  const kw = Math.max(150, E.M(kText, kf) + 44);
  const ky = y - 33;
  const r = S.key === "cam" ? h / 2 : S.r;
  const line = { ...S, cut: 0 };

  // Saat: üstte ortada sekme
  if (S.key === "cizgi") {
    // Kutusuz: iki yana eşit açılan gölge
    const g = ctx.createLinearGradient(x - 140, 0, x + w + 140, 0);
    [[0, 0], [0.16, 0.7], [0.84, 0.7], [1, 0]].forEach(([at, a]) => g.addColorStop(at, `rgba(6,6,10,${a})`));
    ctx.fillStyle = g; ctx.fillRect(x - 140, ky - 10, w + 280, bottom - ky + 18);
  }
  else plate(ctx, mid - kw / 2, ky, kw, 38, line, { fill: S.bar || S.key === "kesik" ? (S.key === "kesik" ? S.accent : S.strong) : S.body, r: S.key === "cam" ? [16, 16, 0, 0] : [Math.min(8, S.r), Math.min(8, S.r), 0, 0], shadow: false });
  const kFill = S.key === "kesik" ? S.accent : S.bar ? S.strong : null;
  drawText(ctx, kText, mid, ky + 18, { font: kf, color: kFill ? inkOn(kFill) : S.tiles ? S.digit : "#fff", align: "center" });

  // Golcüler: bandın altında ince şerit
  if (hasG && S.key !== "cizgi") plate(ctx, x + (S.key === "cam" ? 44 : 18), y + h - 4, w - (S.key === "cam" ? 88 : 36), gh + 4, { ...line, skew: 0 }, { fill: S.key === "cam" || S.key === "neon" ? S.body : S.key === "blok" ? S.body2 : S.deep, r: [0, 0, 8, 8], shadow: false, border: null });

  // Gövde
  if (S.key !== "cizgi") {
    plate(ctx, x, y, w, h, S, { r });
    ctx.save(); shape(ctx, x, y, w, h, S, r); ctx.clip();
    if (S.key === "blok") { ctx.fillStyle = S.home; ctx.fillRect(x, y, teamW, h); ctx.fillStyle = S.away; ctx.fillRect(x + w - teamW, y, teamW, h); } else if (S.key === "arena") {
      const g = (x0, x1, col) => { const q = ctx.createLinearGradient(x0, 0, x1, 0); q.addColorStop(0, col); q.addColorStop(1, S.deep); return q; };
      ctx.fillStyle = g(x, x + teamW + 30, S.home); ctx.fillRect(x, y, teamW + 30, h);
      ctx.fillStyle = g(x + w, x + w - teamW - 30, S.away); ctx.fillRect(x + w - teamW - 30, y, teamW + 30, h);
    } else {
      ctx.save(); glowOn(ctx, S, S.home); ctx.fillStyle = S.home; ctx.fillRect(x, y + h - 5, w / 2 - 1, 5); glowOn(ctx, S, S.away); ctx.fillStyle = S.away; ctx.fillRect(mid + 1, y + h - 5, w / 2, 5); ctx.restore();
    }
    const white = S.key === "arena" || S.key === "katman" || (S.key === "blok" && !S.dark);
    const fill = white ? "#fff" : S.key === "kesik" ? S.accent : S.key === "cam" ? "rgba(255,255,255,0.1)" : S.key === "blok" ? S.body : null;
    if (fill) {
      const d = h * S.skew;
      ctx.beginPath(); ctx.moveTo(x + teamW + d / 2, y); ctx.lineTo(x + w - teamW + d / 2, y); ctx.lineTo(x + w - teamW - d / 2, y + h); ctx.lineTo(x + teamW - d / 2, y + h); ctx.closePath();
      ctx.fillStyle = fill; ctx.fill();
      ctx.fillStyle = white ? "#d9dce3" : "rgba(127,127,127,0.4)"; ctx.fillRect(mid - 0.75, y + 16, 1.5, h - 32);
    }
    ctx.restore();
  } else {
    ctx.fillStyle = S.home; ctx.fillRect(x + 10, y + h - 6, w / 2 - 20, 4);
    ctx.fillStyle = S.away; ctx.fillRect(mid + 10, y + h - 6, w / 2 - 20, 4);
  }
  const pad = 18 + h * S.skew;
  const room = teamW - pad - 48 - 16 - 20;
  const tc = (side) => (S.key === "blok" ? inkOn(colOf(S, side)) : S.text);
  drawContain(ctx, E.img(snap.logos.home), x + pad, y + 12, 48, 48);
  drawText(ctx, fitText(m.homeName, room, nf, E.M), x + pad + 62, cy - 1, { font: nf, color: tc("home") });
  drawContain(ctx, E.img(snap.logos.away), x + w - pad - 48, y + 12, 48, 48);
  drawText(ctx, fitText(m.awayName, room, nf, E.M), x + w - pad - 62, cy - 1, { font: nf, color: tc("away"), align: "right" });
  const sc = S.key === "arena" || S.key === "katman" || (S.key === "blok" && !S.dark) ? "#101218" : S.key === "kesik" ? inkOn(S.accent) : S.key === "neon" ? S.accent : S.text;
  [m.homeScore, m.awayScore].forEach((v, i) => {
    const bx = x + teamW + i * sw;
    if (S.tiles) tile(ctx, S, bx + 4, y + 6, sw - 8, h - 16, String(v), sf);
    else drawText(ctx, String(v), bx + sw / 2, cy, { font: sf, color: sc, align: "center" });
  });
  if (hasG) {
    const gy = y + h + gh / 2 - 1;
    const gc = S.key === "blok" ? S.text : "#fff";
    const gw = w / 2 - 74;
    drawText(ctx, fitText(rows.home.map(minutesText).join(", "), gw, gf, E.M), x + 54, gy, { font: gf, color: gc });
    drawText(ctx, fitText(rows.away.map(minutesText).join(", "), gw, gf, E.M), x + w - 54, gy, { font: gf, color: gc, align: "right" });
  }
  return { x, y, w, h: h + gh, top: ky };
}
