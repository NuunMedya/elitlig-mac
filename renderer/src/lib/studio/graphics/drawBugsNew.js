// Yayın grafikleri · SKORBORD (paketli): üç yerleşim — üst çubuk, köşe kutusu, alt orta.
//
// Hepsi Elitlig'in ana skorbordundan türer: logo skorların arasında (ya da başında) satırdan taşan
// bir madalyadır (drawMark.js). Paketler renkle değil kuruluşla ayrılır: kalkan, altıgen, küp,
// eğik plaka, tabela, mercek, çizgisiz, yıldız.
import { clockText, periodLabel } from "../scorebug";
import { drawContain, drawText, fitText, roundRect } from "./canvas";
import { drawMark, markOn } from "./drawMark";
import { snapshotClockMs } from "./snapshot";
import { inkOn } from "./themes";
import { plate, scrim, shape } from "./drawThemes";

const colOf = (S, side) => (side === "home" ? S.home : S.away);
const nice = (p) => periodLabel(p).replace("YARI", "yarı").replace("UZATMA", "Uzatma");
export const bugClock = (snap, now) => (snap.match.finished ? { main: "Maç sonu", sub: "" } : { main: clockText(snapshotClockMs(snap.match.clock, now)), sub: nice(snap.match.period) });
const quad = (ctx, pts, fill) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } };
const soft = (ctx, fn) => { ctx.save(); ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = 22; ctx.shadowOffsetY = 7; fn(); ctx.restore(); };
const hg = (ctx, x0, x1, a, b) => { const g = ctx.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
const vg = (ctx, y0, y1, a, b) => { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
const gold = (ctx, S, y0, y1) => vg(ctx, y0, y1, "#fff1bf", S.accent);

/** Tabela rakam kutusu: ortasından menteşe çizgisi geçer. */
export function tile(ctx, S, x, y, w, h, text, font, color = S.digit) {
  roundRect(ctx, x, y, w, h, Math.min(8, h * 0.1));
  ctx.fillStyle = vg(ctx, y, y + h, "#0b0603", "#2a190c"); ctx.fill();
  ctx.fillStyle = "rgba(255,246,226,0.09)"; ctx.fillRect(x + 1, y + 1, w - 2, h / 2 - 1);
  drawText(ctx, text, x + w / 2, y + h / 2 + h * 0.03, { font, color, align: "center" });
  ctx.fillStyle = "rgba(0,0,0,0.6)"; ctx.fillRect(x, y + h / 2 - 1, w, 2);
}

/* ───────── üst çubuk ───────── */
export function rowNew(ctx, E, S, snap, { x, y: y0 }) {
  const m = snap.match;
  const k = S.key;
  const c = bugClock(snap, E.now);
  const mark = markOn(E);
  const thin = k === "cam" || k === "neon";
  const h = 62;
  const y = y0 + 24; // madalya üstten taşar
  const cy = y + h / 2 + 1;
  const cf = S.D(thin ? 24 : 34);
  const sf = S.D(thin ? 32 : 46);
  const kf = S.D(thin ? 22 : 30);
  const pf = S.F(14, 600);
  const cw = Math.max(E.M(m.homeCode, cf, 0.5), E.M(m.awayCode, cf, 0.5), 52);
  const tw = 16 + 38 + 11 + cw + 14;
  const sw = Math.max(48, E.M(String(m.homeScore), sf) + 22, E.M(String(m.awayScore), sf) + 22);
  const kw = Math.max(E.M(c.sub ? "00:00" : c.main, kf), E.M(c.main, kf)) + (c.sub ? 10 + E.M(c.sub, pf) : 0);
  const team = (side, tx, ink, align = "left") => {
    const left = align === "left";
    drawContain(ctx, E.img(snap.logos[side]), left ? tx : tx - 38, y + (h - 38) / 2, 38, 38);
    drawText(ctx, side === "home" ? m.homeCode : m.awayCode, left ? tx + 49 : tx - 49, cy, { font: cf, color: ink, align, spacing: 0.5 });
  };
  const score = (side, cx, ink) => drawText(ctx, String(side === "home" ? m.homeScore : m.awayScore), cx, cy + 1, { font: sf, color: ink, align: "center" });
  const clock = (kx, kcy, ink, sub = ink) => { drawText(ctx, c.main, kx, kcy, { font: kf, color: ink }); if (c.sub) drawText(ctx, c.sub, kx + kw, kcy + 1, { font: pf, color: sub, align: "right", alpha: 0.85 }); };

  if (k === "kesik") { // Kalkan ortada, uçlar sivri, altın çizgiler
    const r = mark ? 52 : 0; const mw = mark ? 104 : 26; const tip = 20;
    const w = tip * 2 + tw * 2 + sw * 2 + mw; const mx = x + w / 2;
    const body = () => quad(ctx, [[x, cy], [x + tip, y], [x + w - tip, y], [x + w, cy], [x + w - tip, y + h], [x + tip, y + h]]);
    soft(ctx, () => { body(); ctx.fillStyle = vg(ctx, y, y + h, "#33270c", S.deep); ctx.fill(); });
    body(); ctx.strokeStyle = S.accent; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = hg(ctx, x + tip, mx, S.home, S.deep); ctx.fillRect(x + tip, y + h - 7, w / 2 - tip, 4);
    ctx.fillStyle = hg(ctx, mx, x + w - tip, S.deep, S.away); ctx.fillRect(mx, y + h - 7, w / 2 - tip, 4);
    team("home", x + tip + 6, S.text); team("away", x + w - tip - 6, S.text, "right");
    const g = gold(ctx, S, y + 10, y + h - 8);
    score("home", mx - mw / 2 - sw / 2, g); score("away", mx + mw / 2 + sw / 2, g);
    if (mark) drawMark(ctx, E, S, mx, cy + 2, r);
    const kx = x + w + 8; const kww = kw + 48;
    soft(ctx, () => { quad(ctx, [[kx + 16, y + 9], [kx + kww, y + 9], [kx + kww + 16, cy], [kx + kww, y + h - 9], [kx + 16, y + h - 9], [kx, cy]]); ctx.fillStyle = gold(ctx, S, y, y + h); ctx.fill(); });
    clock(kx + 32, cy, "#1a1407");
    return { x, y: y0, w: w + kww + 24, h: h + (mark ? 50 : 24) };
  }
  if (k === "neon") { // Altıgenin iki yanında ayrı ışıklı çubuklar, saat altında asılı
    const r = mark ? 48 : 0; const mw = mark ? 88 : 12; const s = 16;
    const w = tw + sw + 10; const x2 = x + w + mw;
    [[x, x + w, S.home, 1], [x2, x2 + w, S.away, -1]].forEach(([a, b, col, d]) => {
      const p = () => { ctx.beginPath(); if (d > 0) { ctx.moveTo(a + 12, y); ctx.lineTo(b, y); ctx.lineTo(b + s, cy); ctx.lineTo(b, y + h); ctx.lineTo(a, y + h); ctx.lineTo(a, y + 12); } else { ctx.moveTo(a, y); ctx.lineTo(b - 12, y); ctx.lineTo(b, y + 12); ctx.lineTo(b, y + h); ctx.lineTo(a, y + h); ctx.lineTo(a - s, cy); } ctx.closePath(); };
      ctx.save(); ctx.shadowColor = col; ctx.shadowBlur = 20; p(); ctx.fillStyle = "rgba(8,5,20,0.94)"; ctx.fill(); ctx.restore();
      p(); ctx.save(); ctx.clip(); ctx.fillStyle = hg(ctx, d > 0 ? a : b, d > 0 ? b : a, rgba(col, 0.42), rgba(col, 0)); ctx.fillRect(a - s, y, w + s * 2, h); ctx.restore();
      p(); ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.stroke();
    });
    team("home", x + 16, "#fff"); team("away", x2 + w - 16, "#fff", "right");
    score("home", x + w - sw / 2, "#fff"); score("away", x2 + sw / 2, "#fff");
    const mx = x + w + mw / 2; const kww = kw + 40;
    soft(ctx, () => { quad(ctx, [[mx - kww / 2, y + h + 12], [mx + kww / 2, y + h + 12], [mx + kww / 2 - 14, y + h + 50], [mx - kww / 2 + 14, y + h + 50]]); ctx.fillStyle = S.accent; ctx.fill(); });
    if (mark) drawMark(ctx, E, S, mx, cy - 6, r);
    clock(mx - kw / 2, y + h + 32, inkOn(S.accent));
    return { x, y: y0, w: w * 2 + mw, h: h + 70 };
  }
  if (k === "blok") { // Siyah logo küpü, beyaz gövde, takım renginde dolu skor kareleri
    const q = mark ? 86 : 0; const bx = x + q; const sq = Math.max(h, sw + 6);
    const w = tw * 2 + sq * 2; const kww = kw + 40;
    soft(ctx, () => { ctx.fillStyle = S.body; ctx.fillRect(bx, y, w, h); });
    team("home", bx + 16, S.text);
    ctx.fillStyle = S.home; ctx.fillRect(bx + tw, y, sq, h); ctx.fillStyle = S.away; ctx.fillRect(bx + tw + sq, y, sq, h);
    score("home", bx + tw + sq / 2, inkOn(S.home)); score("away", bx + tw + sq * 1.5, inkOn(S.away));
    team("away", bx + w - 16, S.text, "right");
    ctx.fillStyle = "#101218"; ctx.fillRect(bx + w, y, kww, h); clock(bx + w + 20, cy, "#fff");
    if (mark) drawMark(ctx, E, S, x + q / 2, cy - 1, q / 2);
    return { x, y: y0, w: q + w + kww, h: h + 36 };
  }
  if (k === "arena") { // Eğik plakalar: renkler dıştan gelir, logo plakası ortada önde
    const mw = mark ? 128 : 24; const d = 13; const w = tw * 2 + sw * 2 + mw + 36; const mx = x + w / 2;
    const P = (a, b, t, bt, fill) => quad(ctx, [[a + d, t], [b + d, t], [b - d, bt], [a - d, bt]], fill);
    soft(ctx, () => P(x + d, x + w - d, y, y + h, S.deep));
    P(x + d, x + tw + 16, y, y + h, hg(ctx, x, x + tw + 16, S.home, rgba(S.home, 0.55))); P(x + w - tw - 16, x + w - d, y, y + h, hg(ctx, x + w - tw - 16, x + w, rgba(S.away, 0.55), S.away));
    P(x + tw + 18, mx - 4, y, y + h, "#fff"); P(mx + 4, x + w - tw - 18, y, y + h, "#fff");
    team("home", x + 26, "#fff"); team("away", x + w - 24, "#fff", "right");
    score("home", mx - mw / 2 - sw / 2 - 1, "#101218"); score("away", mx + mw / 2 + sw / 2 + 1, "#101218");
    if (mark) drawMark(ctx, E, S, mx, cy, 45);
    const kx = x + w + 6; soft(ctx, () => P(kx, kx + kw + 44, y + 7, y + h - 7, S.strong)); clock(kx + 22, cy, inkOn(S.strong));
    return { x, y: y0, w: w + kw + 64, h: h + 38 };
  }
  if (k === "tabela") { // Ampullü madalya başta, menteşeli rakamlar, ışıklı saat
    const r = mark ? 50 : 0; const bx = x + (mark ? 98 : 0); const tw2 = Math.max(50, sw);
    const w = tw * 2 + tw2 * 2 + 24 + kw + 52;
    plate(ctx, bx - (mark ? 40 : 0), y, w + (mark ? 40 : 0), h, S, { r: 8 });
    ctx.fillStyle = S.home; ctx.fillRect(bx + 14, y + h - 7, tw - 24, 3); ctx.fillStyle = S.away; ctx.fillRect(bx + tw + tw2 * 2 + 26, y + h - 7, tw - 24, 3);
    team("home", bx + 16, S.text);
    tile(ctx, S, bx + tw + 6, y + 6, tw2, h - 12, String(m.homeScore), sf, "#fff6e2"); tile(ctx, S, bx + tw + tw2 + 12, y + 6, tw2, h - 12, String(m.awayScore), sf, "#fff6e2");
    team("away", bx + tw * 2 + tw2 * 2 + 12, S.text, "right");
    const kx = bx + tw * 2 + tw2 * 2 + 24; ctx.fillStyle = "#0b0603"; roundRect(ctx, kx, y + 6, kw + 44, h - 12, 5); ctx.fill(); clock(kx + 22, cy, S.digit);
    if (mark) drawMark(ctx, E, S, x + r, cy, r);
    return { x, y: y0, w: w + (bx - x), h: h + 44 };
  }
  if (k === "cam") { // İki saydam kapsül, aralarında mercek; saat ince kapsülde
    const r = mark ? 47 : 0; const mw = mark ? 82 : 10; const w = tw + sw + 12; const x2 = x + w + mw; const mx = x + w + mw / 2;
    [[x, S.home], [x2, S.away]].forEach(([a, col], i) => { soft(ctx, () => { roundRect(ctx, a, y + 2, w, h - 4, h / 2); ctx.fillStyle = S.body; ctx.fill(); }); ctx.save(); roundRect(ctx, a, y + 2, w, h - 4, h / 2); ctx.clip(); ctx.fillStyle = hg(ctx, i ? a : a + w, i ? a + w : a, rgba(col, 0.7), rgba(col, 0)); ctx.fillRect(a, y, w, h); ctx.fillStyle = "rgba(255,255,255,0.1)"; ctx.fillRect(a, y, w, h * 0.42); ctx.restore(); roundRect(ctx, a, y + 2, w, h - 4, h / 2); ctx.strokeStyle = S.border; ctx.lineWidth = 1.5; ctx.stroke(); });
    team("home", x + 18, "#fff"); team("away", x2 + w - 18, "#fff", "right");
    score("home", x + w - sw / 2 - 8, "#fff"); score("away", x2 + sw / 2 + 8, "#fff");
    if (mark) drawMark(ctx, E, S, mx, cy, r);
    const kx = x2 + w + 10; soft(ctx, () => { roundRect(ctx, kx, y + 9, kw + 40, h - 18, 22); ctx.fillStyle = S.body; ctx.fill(); }); clock(kx + 20, cy, "#fff");
    return { x, y: y0, w: w * 2 + mw + kw + 50, h: h + 38 };
  }
  if (k === "cizgi") { // Kutusuz: serbest logo, ince dikey çizgi, üstte saat altta skor
    const lx = x + (mark ? 104 : 0); const w = tw * 2 + sw * 2 + 14;
    scrim(ctx, x - 40, y0 - 10, w + 330, 116, 0.72);
    if (mark) drawMark(ctx, E, S, x + 44, y0 + 46, 44);
    ctx.fillStyle = S.accent; ctx.fillRect(lx - 4, y0 + 6, 3, 84);
    drawText(ctx, [c.main, c.sub].filter(Boolean).join("  "), lx + 16, y0 + 16, { font: S.F(19, 700), color: "#fff" });
    ctx.save(); ctx.translate(0, 8);
    team("home", lx + 14, "#fff"); score("home", lx + tw + sw / 2, "#fff"); score("away", lx + tw + sw * 1.5 + 14, "#fff"); team("away", lx + w, "#fff", "right");
    ctx.fillStyle = "rgba(255,255,255,0.6)"; ctx.fillRect(lx + tw + sw + 2, cy - 2, 10, 3);
    ctx.fillStyle = S.home; ctx.fillRect(lx + 14, y + h - 5, tw + sw - 22, 4); ctx.fillStyle = S.away; ctx.fillRect(lx + tw + sw + 20, y + h - 5, tw + sw - 20, 4);
    ctx.restore();
    return { x, y: y0, w: w + (lx - x), h: 100 };
  }
  // Katman: iki kaydırılmış takım katı, üstlerinde büyük yıldız
  const r = mark ? 46 : 0; const bx = x + (mark ? 92 : 0); const rh = 48; const w = tw + sw + 26; const top = y0 + 4;
  const rowAt = (side, rx, ry, col) => {
    soft(ctx, () => { roundRect(ctx, rx - 60, ry, w + 60, rh, [0, 10, 10, 0]); ctx.fillStyle = S.deep; ctx.fill(); });
    ctx.save(); roundRect(ctx, rx - 60, ry, w + 60, rh, [0, 10, 10, 0]); ctx.clip(); ctx.fillStyle = hg(ctx, rx - 60, rx + w * 0.8, col, S.deep); ctx.fillRect(rx - 60, ry, w + 60, rh); ctx.fillStyle = "#fff"; quad(ctx, [[rx + w - sw - 4, ry], [rx + w, ry], [rx + w, ry + rh], [rx + w - sw - 16, ry + rh]], "#fff"); ctx.restore();
    drawContain(ctx, E.img(snap.logos[side]), rx + 14, ry + 6, 36, 36);
    drawText(ctx, side === "home" ? m.homeCode : m.awayCode, rx + 62, ry + rh / 2 + 1, { font: S.D(32), color: "#fff", spacing: 0.6 });
    drawText(ctx, String(side === "home" ? m.homeScore : m.awayScore), rx + w - sw / 2 - 3, ry + rh / 2 + 2, { font: S.D(42), color: "#101218", align: "center" });
  };
  rowAt("home", bx, top, S.home); rowAt("away", bx + 26, top + rh + 5, S.away);
  const kx = bx + w + 32; soft(ctx, () => { roundRect(ctx, kx, top + rh + 5, kw + 36, rh, 10); ctx.fillStyle = "#fff"; ctx.fill(); }); clock(kx + 18, top + rh * 1.5 + 6, "#101218");
  if (mark) drawMark(ctx, E, S, x + 48, top + rh + 4, r);
  return { x, y: y0, w: w + 26 + (bx - x) + kw + 42, h: rh * 2 + 14 };
}
const rgba = (hex, a) => { const q = /^#([0-9a-f]{6})$/i.exec(String(hex || "")); return q ? `rgba(${[0, 2, 4].map((i) => parseInt(q[1].slice(i, i + 2), 16)).join(",")},${a})` : hex; };

/* ───────── köşe kutusu ───────── */
export function stackNew(ctx, E, S, snap, { x, y: y0 }) {
  const m = snap.match;
  const k = S.key;
  const c = bugClock(snap, E.now);
  const mark = markOn(E);
  const thin = k === "cam" || k === "neon";
  const nf = S.D(thin ? 21 : 30);
  const sf = S.D(thin ? 31 : 44);
  const kf = S.D(thin ? 20 : 28);
  const pf = S.F(14, 600);
  const rowH = 58;
  const nameW = Math.min(290, Math.max(150, E.M(m.homeName, nf), E.M(m.awayName, nf)));
  const sw = 66;
  const w = 14 + 40 + 14 + nameW + 14 + sw;
  // Logonun yeri: üstte ortada (kupa, tabela), solda sütun (diğerleri), sağda taşan yıldız (katman)
  const up = mark && (k === "kesik" || k === "tabela");
  const star = mark && k === "katman";
  const col = mark && !up && !star ? (k === "cizgi" ? 118 : k === "arena" ? 128 : 116) : 0;
  const bx = x + col;
  const y = y0 + (up ? 112 : 0);
  const h = rowH * 2;
  const text = c.main;
  const ink = k === "blok" ? S.text : "#fff";
  const lineS = { ...S, skew: 0, cut: 0 };

  // Gövde
  if (k === "cizgi") scrim(ctx, x - 40, y - 14, col + w + 170, h + 66, 0.74);
  else if (k === "neon") { ctx.save(); ctx.shadowColor = S.accent; ctx.shadowBlur = 20; roundRect(ctx, x, y, col + w, h, 14); ctx.fillStyle = "rgba(8,5,20,0.94)"; ctx.fill(); ctx.restore(); roundRect(ctx, x, y, col + w, h, 14); ctx.strokeStyle = hg(ctx, x, x + col + w, S.home, S.away); ctx.lineWidth = 2.5; ctx.stroke(); }
  else if (k === "cam") { soft(ctx, () => { roundRect(ctx, x, y, col + w, h, 30); ctx.fillStyle = S.body; ctx.fill(); }); roundRect(ctx, x, y, col + w, h, 30); ctx.strokeStyle = S.border; ctx.lineWidth = 1.5; ctx.stroke(); }
  else if (k === "arena") { const d = 14; soft(ctx, () => quad(ctx, [[x + 30, y], [bx + w + d, y], [bx + w - d, y + h], [x + 4, y + h]], S.deep)); }
  else plate(ctx, k === "blok" ? x : bx, y, w + (k === "blok" ? col : 0), h, lineS, { r: k === "katman" ? 12 : k === "tabela" ? 8 : 0, border: k === "kesik" || k === "tabela" ? S.border : null });

  ["home", "away"].forEach((side, i) => {
    const ry = y + i * rowH; const cc = colOf(S, side); const cy = ry + rowH / 2 + 1;
    const v = String(side === "home" ? m.homeScore : m.awayScore);
    if (k === "arena") { ctx.save(); quad(ctx, [[bx - 6 - i * 7, ry], [bx + w + 14 - i * 14, ry], [bx + w - i * 14, ry + rowH], [bx - 20 - i * 7, ry + rowH]]); ctx.clip(); ctx.fillStyle = hg(ctx, bx, bx + w, cc, S.deep); ctx.fillRect(bx - 30, ry, w + 60, rowH - 1.5); quad(ctx, [[bx + w - sw + 8 - i * 14, ry], [bx + w + 20, ry], [bx + w + 20, ry + rowH - 1.5], [bx + w - sw - 6 - i * 14, ry + rowH - 1.5]], "#fff"); ctx.restore(); }
    else if (k === "blok") { ctx.fillStyle = cc; ctx.fillRect(bx + w - sw, ry, sw, rowH); if (i) { ctx.fillStyle = S.line; ctx.fillRect(bx, ry - 1, w - sw, 2); } }
    else if (k === "katman") { ctx.save(); roundRect(ctx, bx, y, w, h, 12); ctx.clip(); ctx.fillStyle = hg(ctx, bx, bx + w * 0.8, cc, S.deep); ctx.fillRect(bx, ry, w, rowH); ctx.fillStyle = "#fff"; ctx.fillRect(bx + w - sw, ry + (i ? 1 : 0), sw, rowH); ctx.restore(); }
    else if (k === "cam") { ctx.save(); roundRect(ctx, x, y, col + w, h, 30); ctx.clip(); ctx.fillStyle = hg(ctx, bx + w, bx + w * 0.3, rgba(cc, 0.65), rgba(cc, 0)); ctx.fillRect(bx, ry, w, rowH); ctx.restore(); if (i) { ctx.fillStyle = S.line; ctx.fillRect(bx, ry, w - 18, 1.5); } }
    else { ctx.fillStyle = cc; ctx.fillRect(k === "cizgi" ? bx + 4 : bx, ry + (k === "neon" ? 12 : k === "cizgi" ? 10 : 0), k === "cizgi" ? 4 : 6, rowH - (k === "neon" ? 24 : k === "cizgi" ? 20 : 0)); if (i) { ctx.fillStyle = S.line; ctx.fillRect(bx + 14, ry, w - 28, 1.5); } }
    drawContain(ctx, E.img(snap.logos[side]), bx + 16, ry + 9, 40, 40);
    drawText(ctx, fitText(side === "home" ? m.homeName : m.awayName, nameW, nf, E.M), bx + 70, cy, { font: nf, color: ink });
    const sx = bx + w - sw / 2 - (k === "arena" ? 2 + i * 7 : 0);
    if (S.tiles) tile(ctx, S, bx + w - sw + 4, ry + 5, sw - 12, rowH - 10, v, sf, "#fff6e2");
    else drawText(ctx, v, sx, cy + 1, { font: sf, color: k === "blok" ? inkOn(cc) : k === "arena" || k === "katman" ? "#101218" : k === "kesik" ? gold(ctx, S, ry + 8, ry + rowH - 8) : "#fff", align: "center" });
  });

  // Saat
  const kw = E.M(c.main, kf) + (c.sub ? 12 + E.M(c.sub, pf) : 0) + 44;
  const ky = y + h;
  const kx = k === "neon" || k === "cam" ? x + 26 : k === "kesik" || k === "tabela" ? bx + (w - kw) / 2 : k === "blok" ? x : k === "arena" ? bx - 8 : k === "katman" ? bx + 14 : bx + 4;
  const kFill = k === "kesik" ? gold(ctx, S, ky, ky + 40) : k === "neon" ? S.accent : k === "blok" ? "#101218" : k === "arena" ? S.strong : k === "tabela" ? "#0b0603" : k === "katman" ? "#fff" : k === "cam" ? S.body : null;
  const kInk = k === "kesik" ? "#1a1407" : k === "neon" ? inkOn(S.accent) : k === "arena" ? inkOn(S.strong) : k === "tabela" ? S.digit : k === "katman" ? "#101218" : "#fff";
  const kwid = k === "blok" ? col + w : kw;
  if (kFill) {
    if (k === "arena") quad(ctx, [[kx, ky], [kx + kw + 8, ky], [kx + kw - 2, ky + 40], [kx - 10, ky + 40]], kFill);
    else if (k === "kesik") quad(ctx, [[kx, ky], [kx + kw, ky], [kx + kw - 16, ky + 40], [kx + 16, ky + 40]], kFill);
    else { roundRect(ctx, kx, ky + (k === "cam" ? 8 : 0), kwid, 40, k === "blok" ? 0 : k === "cam" ? 20 : [0, 0, 10, 10]); ctx.fillStyle = kFill; ctx.fill(); }
  }
  const kcy = ky + 21 + (k === "cam" ? 8 : 0);
  drawText(ctx, text, kx + (k === "cizgi" ? 14 : 22), kcy, { font: kf, color: kInk });
  if (c.sub) drawText(ctx, c.sub, kx + kw - 22 - (k === "cizgi" ? 8 : 0), kcy + 1, { font: pf, color: kInk, align: "right", alpha: 0.85 });
  if (k === "blok" && m.league) drawText(ctx, fitText(m.league, 200, pf, E.M), x + kwid - 20, kcy, { font: pf, color: "#fff", align: "right", alpha: 0.8 });

  // Logo
  if (up) drawMark(ctx, E, S, bx + w / 2, y - 58, k === "kesik" ? 56 : 58);
  else if (star) drawMark(ctx, E, S, bx + w + 60, y + rowH, 50);
  else if (mark) drawMark(ctx, E, S, x + col / 2 - (k === "arena" ? 6 : 0), y + h / 2, k === "blok" ? h / 2 : k === "arena" ? 52 : k === "cizgi" ? 50 : 50);
  return { x, y: y0, w: col + w + (star ? 126 : 0), h: (y - y0) + h + 48 };
}

/* ───────── alt orta ───────── */
const minutesText = (r) => `${r.name} ${r.minutes.map((v) => `${v}'`).join(", ")}`;

/** Bütün paketlerde tam adlar, ortada logo ve skor, saat ve golcüler. */
export function bugWide(ctx, E, S, snap, { bottom }) {
  const m = snap.match;
  const k = S.key;
  const c = bugClock(snap, E.now);
  const mark = markOn(E);
  const thin = k === "cam" || k === "neon";
  const h = 84;
  const nf = S.D(thin ? 28 : 40);
  const sf = S.D(thin ? 46 : 66);
  const gf = S.F(17, 600);
  const rows = { home: snap.scorers?.home || [], away: snap.scorers?.away || [] };
  const teamW = Math.min(480, Math.max(300, 26 + 58 + 16 + Math.max(E.M(m.homeName, nf), E.M(m.awayName, nf)) + 30));
  const sw = Math.max(88, E.M(String(Math.max(m.homeScore, m.awayScore)), sf) + 40);
  const mw = mark ? { kesik: 150, neon: 138, blok: 128, arena: 170, tabela: 150, cam: 140, cizgi: 150, katman: 168 }[k] || 140 : 24;
  const w = teamW * 2 + sw * 2 + mw;
  const x = (E.W - w) / 2;
  const mid = E.W / 2;
  const hasG = rows.home.length || rows.away.length;
  const gh = hasG ? 36 : 0;
  const foot = mark ? Math.max(gh, 38) : gh;
  const y = bottom - h - foot;
  const cy = y + h / 2 + 1;
  const xs = { hs: mid - mw / 2 - sw / 2, as: mid + mw / 2 + sw / 2 };
  const kf = S.D(thin ? 22 : 30);
  const pf = S.F(15, 600);
  const kw = E.M(c.main, kf) + (c.sub ? 12 + E.M(c.sub, pf) : 0);
  let tInk = { home: S.text, away: S.text };
  let sInk = S.text;
  const strip = (fill) => { if (hasG) { roundRect(ctx, x + 40, y + h - 6, w - 80, gh + 6, [0, 0, 8, 8]); ctx.fillStyle = fill; ctx.fill(); } };

  if (k === "kesik") {
    strip("rgba(16,12,4,0.9)");
    const body = () => quad(ctx, [[x, cy], [x + 30, y], [x + w - 30, y], [x + w, cy], [x + w - 30, y + h], [x + 30, y + h]]);
    soft(ctx, () => { body(); ctx.fillStyle = vg(ctx, y, y + h, "#33270c", S.deep); ctx.fill(); });
    body(); ctx.strokeStyle = S.accent; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = hg(ctx, x + 30, mid, S.home, S.deep); ctx.fillRect(x + 30, y + h - 8, w / 2 - 30, 5); ctx.fillStyle = hg(ctx, mid, x + w - 30, S.deep, S.away); ctx.fillRect(mid, y + h - 8, w / 2 - 30, 5);
    sInk = gold(ctx, S, y + 14, y + h - 12);
  } else if (k === "neon") {
    strip("rgba(8,5,20,0.88)");
    [[x, mid - mw / 2 + 24, S.home, 1], [mid + mw / 2 - 24, x + w, S.away, -1]].forEach(([a, b, col, d]) => {
      const p = () => (d > 0 ? quad(ctx, [[a + 16, y], [b - 22, y], [b, cy], [b - 22, y + h], [a, y + h], [a, y + 16]]) : quad(ctx, [[a + 22, y], [b - 16, y], [b, y + 16], [b, y + h], [a + 22, y + h], [a, cy]]));
      ctx.save(); ctx.shadowColor = col; ctx.shadowBlur = 24; p(); ctx.fillStyle = "rgba(8,5,20,0.94)"; ctx.fill(); ctx.restore();
      ctx.save(); p(); ctx.clip(); ctx.fillStyle = hg(ctx, d > 0 ? a : b, d > 0 ? b : a, rgba(col, 0.45), rgba(col, 0)); ctx.fillRect(a, y, b - a, h); ctx.restore();
      p(); ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.stroke();
    });
  } else if (k === "blok") {
    strip(S.body2);
    soft(ctx, () => { ctx.fillStyle = S.body; ctx.fillRect(x, y, w, h); });
    ctx.fillStyle = S.home; ctx.fillRect(mid - mw / 2 - sw, y, sw, h); ctx.fillStyle = S.away; ctx.fillRect(mid + mw / 2, y, sw, h);
    sInk = null;
  } else if (k === "arena") {
    strip("rgba(6,12,24,0.9)");
    const d = 18; const P = (a, b, fill) => quad(ctx, [[a + d, y], [b + d, y], [b - d, y + h], [a - d, y + h]], fill);
    soft(ctx, () => P(x + d, x + w - d, S.deep));
    P(x + d, mid - mw / 2 - sw - 2, hg(ctx, x, x + teamW, S.home, rgba(S.home, 0.45))); P(mid + mw / 2 + sw + 2, x + w - d, hg(ctx, x + w - teamW, x + w, rgba(S.away, 0.45), S.away));
    P(mid - mw / 2 - sw + 4, mid + mw / 2 + sw - 4, "#fff"); sInk = "#101218"; tInk = { home: "#fff", away: "#fff" };
  } else if (k === "tabela") {
    strip("rgba(11,6,3,0.92)");
    plate(ctx, x, y, w, h, S, { r: 8 }); ctx.fillStyle = S.home; ctx.fillRect(x + 24, y + h - 8, teamW - 40, 4); ctx.fillStyle = S.away; ctx.fillRect(x + w - teamW + 16, y + h - 8, teamW - 40, 4);
  } else if (k === "cam") {
    if (hasG) { roundRect(ctx, x + 60, y + h + 4, w - 120, gh, 18); ctx.fillStyle = S.body; ctx.fill(); }
    soft(ctx, () => { roundRect(ctx, x, y, w, h, h / 2); ctx.fillStyle = S.body; ctx.fill(); });
    ctx.save(); roundRect(ctx, x, y, w, h, h / 2); ctx.clip(); ctx.fillStyle = hg(ctx, x, x + w * 0.4, rgba(S.home, 0.75), rgba(S.home, 0)); ctx.fillRect(x, y, w / 2, h); ctx.fillStyle = hg(ctx, x + w * 0.6, x + w, rgba(S.away, 0), rgba(S.away, 0.75)); ctx.fillRect(mid, y, w / 2, h); ctx.fillStyle = "rgba(255,255,255,0.1)"; ctx.fillRect(x, y, w, h * 0.42); ctx.restore();
    roundRect(ctx, x, y, w, h, h / 2); ctx.strokeStyle = S.border; ctx.lineWidth = 1.5; ctx.stroke();
  } else if (k === "cizgi") {
    const g = ctx.createLinearGradient(x - 160, 0, x + w + 160, 0); [[0, 0], [0.16, 0.74], [0.84, 0.74], [1, 0]].forEach(([at, a]) => g.addColorStop(at, `rgba(6,6,10,${a})`)); ctx.fillStyle = g; ctx.fillRect(x - 160, y - 14, w + 320, h + foot + 26);
    ctx.fillStyle = S.home; ctx.fillRect(x + 20, y + h - 4, w / 2 - mw / 2 - 30, 4); ctx.fillStyle = S.away; ctx.fillRect(mid + mw / 2 + 10, y + h - 4, w / 2 - mw / 2 - 30, 4);
  } else {
    strip(S.deep);
    // Katman: takım renginde arka kat, üstünde koyu ön kat ve beyaz skor
    soft(ctx, () => { roundRect(ctx, x - 14, y + 12, w / 2, h - 12, 12); ctx.fillStyle = S.home; ctx.fill(); roundRect(ctx, mid + 14, y + 12, w / 2, h - 12, 12); ctx.fillStyle = S.away; ctx.fill(); });
    roundRect(ctx, x, y, w, h, 12); ctx.fillStyle = hg(ctx, x, x + w, rgba(S.home, 1), rgba(S.away, 1)); ctx.fill();
    ctx.save(); roundRect(ctx, x, y, w, h, 12); ctx.clip(); ctx.fillStyle = hg(ctx, x, mid, rgba(S.deep, 0.35), S.deep); ctx.fillRect(x, y, w / 2, h); ctx.fillStyle = hg(ctx, mid, x + w, S.deep, rgba(S.deep, 0.35)); ctx.fillRect(mid, y, w / 2, h); quad(ctx, [[mid - mw / 2 - sw + 10, y], [mid + mw / 2 + sw + 10, y], [mid + mw / 2 + sw - 10, y + h], [mid - mw / 2 - sw - 10, y + h]], "#fff"); ctx.restore();
    sInk = "#101218"; tInk = { home: "#fff", away: "#fff" };
  }

  // Takımlar
  const room = teamW - 26 - 58 - 16 - 18;
  const pad = k === "kesik" || k === "arena" ? 36 : 26;
  drawContain(ctx, E.img(snap.logos.home), x + pad, y + 13, 58, 58);
  drawText(ctx, fitText(m.homeName, room - (pad - 26), nf, E.M), x + pad + 74, cy - 1, { font: nf, color: tInk.home });
  drawContain(ctx, E.img(snap.logos.away), x + w - pad - 58, y + 13, 58, 58);
  drawText(ctx, fitText(m.awayName, room - (pad - 26), nf, E.M), x + w - pad - 74, cy - 1, { font: nf, color: tInk.away, align: "right" });
  [["home", xs.hs, m.homeScore], ["away", xs.as, m.awayScore]].forEach(([side, sx, v]) => {
    if (S.tiles) tile(ctx, S, sx - sw / 2 + 4, y + 7, sw - 8, h - 14, String(v), sf, "#fff6e2");
    else drawText(ctx, String(v), sx, cy + 1, { font: sf, color: sInk || inkOn(colOf(S, side)), align: "center" });
  });
  // Golcüler
  if (hasG) {
    const gc = k === "blok" ? S.text : "#fff";
    const gw = w / 2 - Math.max(90, kw / 2 + 40) - 60;
    const gy = y + h + gh / 2 + (k === "cam" ? 4 : 0);
    drawText(ctx, fitText(rows.home.map(minutesText).join(", "), gw, gf, E.M), x + 78, gy, { font: gf, color: gc });
    drawText(ctx, fitText(rows.away.map(minutesText).join(", "), gw, gf, E.M), x + w - 78, gy, { font: gf, color: gc, align: "right" });
  }
  // Saat: logonun altında; logo yoksa üstte sekme
  const kcy = mark ? y + h + 20 : y - 18;
  const kww = kw + 48;
  const kFill = k === "kesik" ? gold(ctx, S, kcy - 19, kcy + 19) : k === "neon" ? S.accent : k === "blok" ? "#101218" : k === "arena" ? S.strong : k === "tabela" ? "#0b0603" : k === "cam" ? S.strong : k === "katman" ? "#fff" : null;
  if (kFill) {
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,0.4)"; ctx.shadowBlur = 12;
    if (k === "arena") quad(ctx, [[mid - kww / 2 + 8, kcy - 19], [mid + kww / 2 + 8, kcy - 19], [mid + kww / 2 - 8, kcy + 19], [mid - kww / 2 - 8, kcy + 19]], kFill);
    else if (k === "kesik" || k === "neon") quad(ctx, [[mid - kww / 2, kcy - 19], [mid + kww / 2, kcy - 19], [mid + kww / 2 - 14, kcy + 19], [mid - kww / 2 + 14, kcy + 19]], kFill);
    else { roundRect(ctx, mid - kww / 2, kcy - 19, kww, 38, k === "cam" ? 19 : k === "blok" ? 0 : 8); ctx.fillStyle = kFill; ctx.fill(); }
    ctx.restore();
  }
  const kInk = k === "kesik" ? "#1a1407" : k === "neon" ? inkOn(S.accent) : k === "arena" || k === "cam" ? inkOn(S.strong) : k === "tabela" ? S.digit : k === "katman" ? "#101218" : "#fff";
  drawText(ctx, c.main, mid - kw / 2, kcy + 1, { font: kf, color: kInk });
  if (c.sub) drawText(ctx, c.sub, mid + kw / 2, kcy + 2, { font: pf, color: kInk, align: "right", alpha: 0.85 });
  if (mark) drawMark(ctx, E, S, mid, cy - (k === "blok" ? 16 : k === "arena" ? 26 : 32), k === "blok" ? 64 : k === "arena" ? 62 : k === "cizgi" ? 62 : 66);
  return { x, y, w, h: h + foot, top: y - (mark ? 64 : 38) };
}
