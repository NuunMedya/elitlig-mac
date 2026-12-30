// Yayın grafikleri · TEMALI skorbord, altyazı ve röportaj bandı (themes.js).
import { clockText, lowerColor, periodLabel } from "../scorebug";
import { drawAvatar, drawContain, drawCover, drawText, fitText, imgReady, initialsOf, roundRect, shortenName } from "./canvas";
import { snapshotClockMs } from "./snapshot";
import { easeOut, inkOn, skinOf } from "./themes";
import { NEW_SKINS, bugWide, rowNew, stackNew } from "./drawBugsNew";
import { rotationPhase, tickerOffset, tickerRowLayout, wallClock } from "./ticker";

/* ───────── ortak parçalar ───────── */

/** Kutu (eğik temada paralelkenar). */
export function shape(ctx, x, y, w, h, S, r = S.r) {
  if (S.cut) {
    const c = Math.min(S.cut, h * 0.3, w * 0.2);
    ctx.beginPath();
    ctx.moveTo(x + c, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h - c); ctx.lineTo(x + w - c, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + c); ctx.closePath();
    return;
  }
  if (!S.skew) { roundRect(ctx, x, y, w, h, r); return; }
  const d = h * S.skew;
  ctx.beginPath();
  ctx.moveTo(x + d, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w - d, y + h); ctx.lineTo(x, y + h); ctx.closePath();
}
export function plate(ctx, x, y, w, h, S, { fill = S.body, r = S.r, shadow = true, border = S.border } = {}) {
  ctx.save();
  if (shadow) { ctx.shadowColor = S.shadow; ctx.shadowBlur = 26; ctx.shadowOffsetY = 8; }
  shape(ctx, x, y, w, h, S, r);
  ctx.fillStyle = fill; ctx.fill();
  ctx.restore();
  if (border) {
    ctx.save();
    shape(ctx, x + 0.75, y + 0.75, w - 1.5, h - 1.5, S, Array.isArray(r) ? r : Math.max(0, r - 0.75));
    ctx.strokeStyle = border; ctx.lineWidth = S.glow ? 2 : 1.5;
    if (S.glow && shadow) { ctx.shadowColor = S.glow; ctx.shadowBlur = 16; }
    ctx.stroke();
    if (S.inset && h > 60) { shape(ctx, x + 6, y + 6, w - 12, h - 12, S, 0); ctx.shadowBlur = 0; ctx.strokeStyle = S.inset; ctx.lineWidth = 1; ctx.stroke(); }
    ctx.restore();
  }
}
/** Kutusuz tema: yazının arkasına yumuşak karartma. */
export function scrim(ctx, x, y, w, h, a = 0.62) {
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, `rgba(6,6,10,${a})`); g.addColorStop(0.72, `rgba(6,6,10,${a * 0.78})`); g.addColorStop(1, "rgba(6,6,10,0)");
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
}
export const sideCol = (S, side) => (side === "home" ? S.home : side === "away" ? S.away : S.accent);

/* ───────── skorbord ───────── */

/** Küçük olay satırı (kart, değişiklik; gol kartı kapalıysa gol). */
function eventRow(ctx, E, S, ev, x, y) {
  const k = ev.scale || 1;
  if (k !== 1) { ctx.save(); ctx.translate(x, y); ctx.scale(k, k); eventRow(ctx, E, S, { ...ev, scale: 1 }, 0, 0); ctx.restore(); return; }
  const f = S.D(21, 800);
  const tw = E.M(ev.label, f, 0.4) + 28;
  const nf = S.F(17, 700);
  const nw = ev.player ? E.M(ev.player, nf) + 32 : 0;
  const col = lowerColor(ev.kind);
  if (S.key === "cizgi") scrim(ctx, x, y, tw + nw + 60, 34);
  else plate(ctx, x, y, tw + nw, 34, S, { r: S.key === "cam" ? 17 : S.r });
  ctx.save(); shape(ctx, x, y, tw + nw, 34, S, S.key === "cam" ? 17 : S.r); ctx.clip();
  ctx.fillStyle = col; ctx.fillRect(x, y, S.key === "cizgi" ? 4 : tw, 34);
  ctx.restore();
  drawText(ctx, ev.label, x + 14, y + 18, { font: f, color: S.key === "cizgi" ? "#fff" : inkOn(col), spacing: 0.4 });
  if (ev.player) drawText(ctx, ev.player, x + tw + 14, y + 18, { font: nf, color: S.text });
}

export function clockParts(snap, now) {
  const m = snap.match;
  return m.finished ? { main: "Maç sonu", sub: "" } : { main: clockText(snapshotClockMs(m.clock, now)), sub: periodLabel(m.period).replace("YARI", "yarı").replace("UZATMA", "Uzatma") };
}

/** Yatay temalı skorbord. pos: { x, y, center } — ortadaki biçimde kutu ekrana ortalanır. */
function bugRow(ctx, E, S, snap, pos) {
  const m = snap.match;
  const c = clockParts(snap, E.now);
  const h = S.key === "cizgi" ? 46 : 54;
  const cf = S.D(S.key === "cam" ? 21 : 29, S.key === "cam" ? 700 : 800);
  const sf = S.D(S.key === "cam" ? 27 : 37, 800);
  const kf = S.F(20, 700);
  const pf = S.F(13, 600);
  const team = (code) => 14 + 32 + 11 + Math.max(50, E.M(code, cf, 0.5)) + 14;
  const hw = team(m.homeCode);
  const aw = team(m.awayCode);
  const scoreW = Math.max(46, E.M(String(m.homeScore), sf) + 24, E.M(String(m.awayScore), sf) + 24);
  const kw = 18 + Math.max(E.M("00:00", kf), E.M(c.main, kf)) + (c.sub ? 9 + E.M(c.sub, pf) : 0) + 18;
  const gap = S.key === "cam" ? 10 : S.key === "arena" ? -h * S.skew + 5 : 0;
  const mainW = hw + scoreW * 2 + aw;
  const total = mainW + gap + kw;
  const x = pos.center ? (E.W - total) / 2 : pos.x;
  const y = pos.center ? pos.y - h : pos.y;
  const cy = y + h / 2 + 1;
  const crest = (side, cx) => drawContain(ctx, E.img(snap.logos[side]), cx, y + (h - 32) / 2, 32, 32);
  const xs = [x, x + hw, x + hw + scoreW, x + hw + scoreW * 2];
  const kx = x + mainW + gap;

  if (S.key === "cizgi") {
    scrim(ctx, x - 26, y - 8, total + 190, h + 20, 0.66);
    ctx.fillStyle = S.home; ctx.fillRect(xs[0] + 6, y + h, hw + scoreW - 14, 4);
    ctx.fillStyle = S.away; ctx.fillRect(xs[2] + 8, y + h, aw + scoreW - 14, 4);
  } else {
    plate(ctx, x, y, mainW, h, S, { r: S.key === "cam" ? h / 2 : [S.r, 0, 0, S.r] });
    ctx.save();
    shape(ctx, x, y, mainW, h, S, S.key === "cam" ? h / 2 : [S.r, 0, 0, S.r]);
    ctx.clip();
    if (S.key === "blok") {
      ctx.fillStyle = S.home; ctx.fillRect(xs[0], y, hw, h);
      ctx.fillStyle = S.away; ctx.fillRect(xs[3], y, aw, h);
      ctx.fillStyle = S.line; ctx.fillRect(xs[2] - 0.75, y + 11, 1.5, h - 22);
    } else if (S.key === "arena") {
      const d = h * S.skew;
      const grad = (x0, x1, col) => { const g = ctx.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, col); g.addColorStop(1, S.deep); return g; };
      ctx.fillStyle = grad(xs[0], xs[1] + 26, S.home); ctx.fillRect(xs[0], y, hw, h);
      ctx.fillStyle = grad(xs[3] + aw, xs[3] - 26, S.away); ctx.fillRect(xs[3], y, aw, h);
      ctx.beginPath(); ctx.moveTo(xs[1] + d / 2, y); ctx.lineTo(xs[3] + d / 2, y); ctx.lineTo(xs[3] - d / 2, y + h); ctx.lineTo(xs[1] - d / 2, y + h); ctx.closePath();
      ctx.fillStyle = "#fff"; ctx.fill();
      ctx.fillStyle = "#d9dce3"; ctx.fillRect(xs[2] - 0.75, y + 11, 1.5, h - 22);
    } else {
      ctx.fillStyle = "rgba(255,255,255,0.1)"; ctx.fillRect(xs[1], y, scoreW * 2, h);
      ctx.fillStyle = S.home; ctx.fillRect(xs[1], y + h - 4, scoreW - 1, 4);
      ctx.fillStyle = S.away; ctx.fillRect(xs[2] + 1, y + h - 4, scoreW - 1, 4);
    }
    ctx.restore();
    const kFill = S.key === "blok" ? "#101218" : S.key === "arena" ? S.strong : S.body;
    plate(ctx, kx, y, kw, h, S, { fill: kFill, r: S.key === "cam" ? h / 2 : [0, S.r, S.r, 0] });
  }
  const tc = (side) => (S.key === "blok" ? inkOn(sideCol(S, side)) : S.text);
  const sc = S.key === "blok" || S.key === "arena" ? "#101218" : S.text;
  crest("home", xs[0] + 14);
  drawText(ctx, m.homeCode, xs[0] + 57, cy, { font: cf, color: tc("home"), spacing: 0.5 });
  drawText(ctx, String(m.homeScore), xs[1] + scoreW / 2, cy, { font: sf, color: sc, align: "center" });
  drawText(ctx, String(m.awayScore), xs[2] + scoreW / 2, cy, { font: sf, color: sc, align: "center" });
  drawText(ctx, m.awayCode, xs[3] + aw - 57, cy, { font: cf, color: tc("away"), align: "right", spacing: 0.5 });
  crest("away", xs[3] + aw - 46);
  drawText(ctx, c.main, kx + 18, cy, { font: kf, color: "#fff" });
  if (c.sub) drawText(ctx, c.sub, kx + kw - 18, cy, { font: pf, color: "rgba(255,255,255,0.82)", align: "right" });
  return { x, y, w: total, h };
}

/** Dikey (iki satır) temalı skorbord. */
function bugStack(ctx, E, S, snap, pos) {
  const m = snap.match;
  const c = clockParts(snap, E.now);
  const rowH = 52;
  const nf = S.D(S.key === "cam" ? 19 : 27, 700);
  const sf = S.D(S.key === "cam" ? 26 : 35, 800);
  const nameW = Math.min(250, Math.max(120, E.M(m.homeName, nf), E.M(m.awayName, nf)));
  const w = 18 + 34 + 12 + nameW + 18 + 58;
  const { x, y } = pos;
  const h = rowH * 2;
  const flat = { ...S, skew: 0, r: S.key === "cam" ? 16 : S.r };
  if (S.key === "cizgi") scrim(ctx, x - 26, y - 10, w + 150, h + 54, 0.66);
  else plate(ctx, x, y, w, h, flat, { r: [flat.r, flat.r, flat.r, 0] });
  ctx.save();
  shape(ctx, x, y, w, h, flat, [flat.r, flat.r, flat.r, 0]); ctx.clip();
  ["home", "away"].forEach((side, i) => {
    const ry = y + i * rowH;
    const col = sideCol(S, side);
    if (S.key === "arena") { const g = ctx.createLinearGradient(x, 0, x + w * 0.75, 0); g.addColorStop(0, col); g.addColorStop(1, S.deep); ctx.fillStyle = g; ctx.fillRect(x, ry, w, rowH); }
    if (S.key === "blok") { ctx.fillStyle = col; ctx.fillRect(x + w - 58, ry, 58, rowH); }
    ctx.fillStyle = col; ctx.fillRect(x, ry + (S.key === "cizgi" ? 9 : 0), 6, rowH - (S.key === "cizgi" ? 18 : 0));
    drawContain(ctx, E.img(snap.logos[side]), x + 18, ry + 9, 34, 34);
    drawText(ctx, fitText(side === "home" ? m.homeName : m.awayName, nameW, nf, E.M), x + 64, ry + rowH / 2 + 1, { font: nf, color: S.text });
    drawText(ctx, String(side === "home" ? m.homeScore : m.awayScore), x + w - 29, ry + rowH / 2 + 1, { font: sf, color: S.key === "blok" ? inkOn(col) : S.text, align: "center" });
    if (i && S.key !== "arena") { ctx.fillStyle = S.line; ctx.fillRect(x + 6, ry, w - 6 - (S.key === "blok" ? 58 : 0), 1.5); }
  });
  ctx.restore();
  const kf = S.F(18, 700);
  const text = [c.main, c.sub].filter(Boolean).join("  ");
  const kw = E.M(text, kf) + 32;
  if (S.key !== "cizgi") plate(ctx, x, y + h, kw, 34, flat, { fill: S.key === "blok" ? "#101218" : S.key === "arena" ? S.strong : S.body, r: [0, 0, flat.r / 2, flat.r / 2], shadow: false });
  drawText(ctx, text, x + (S.key === "cizgi" ? 18 : 16), y + h + 18, { font: kf, color: "#fff" });
  return { x, y, w, h: h + 34 };
}

/** Temalı skorbord; dönüş kapladığı kutu. variant: scoreboard | scoreboardv2 | bottomboard. */
export function drawThemedBug(ctx, E, snap, theme, { lift = 0 } = {}) {
  const S = skinOf(theme, E.B);
  const v = snap.variant;
  ctx.save();
  const box = v === "bottomboard" ? bugWide(ctx, E, S, snap, { bottom: E.H - 50 - lift })
    : v === "scoreboardv2" ? (NEW_SKINS.has(S.key) ? stackNew : bugStack)(ctx, E, S, snap, { x: 60, y: 54 })
      : (NEW_SKINS.has(S.key) ? rowNew : bugRow)(ctx, E, S, snap, { x: 60, y: 50 });
  if (snap.event?.label) {
    if (v === "bottomboard") eventRow(ctx, E, S, snap.event, box.x, box.top - 44);
    else eventRow(ctx, E, S, snap.event, box.x, box.y + box.h + 10);
  }
  ctx.restore();
  return box;
}

/* ───────── altyazı ───────── */

/** Temanın şerit ölçüleri: kenardan pay, alttan pay, yükseklik. */
export const tickerGeo = (theme) => ({ cam: { side: 60, bottom: 34, h: 56 }, blok: { side: 0, bottom: 0, h: 60 }, cizgi: { side: 0, bottom: 0, h: 54 }, arena: { side: 44, bottom: 34, h: 60 }, kesik: { side: 60, bottom: 34, h: 58 }, neon: { side: 60, bottom: 34, h: 56 }, tabela: { side: 0, bottom: 0, h: 60 }, katman: { side: 0, bottom: 0, h: 58 } }[theme] || { side: 48, bottom: 36, h: 56 });
export const themedTickerLift = (theme) => { const g = tickerGeo(theme); return g.bottom + g.h + 16; };

function tickerRow(ctx, E, S, row, h, from = -Infinity, to = Infinity) {
  const cy = h / 2 + 1;
  const fonts = tickerFonts(S);
  const mark = S.key === "blok" ? S.strong : S.accent;
  for (const it of row.items) {
    if (it.x + it.w + 40 < from || it.x > to) continue;
    const b = it.block;
    if (b.type === "cat") {
      if (S.key === "cizgi") { ctx.fillStyle = mark; ctx.fillRect(it.x, cy - 12, 4, 24); drawText(ctx, sentence(b.label), it.x + 14, cy, { font: fonts.cat, color: S.text }); } else {
        plate(ctx, it.x, cy - 16, it.w - 10, 32, { ...S, cut: 0 }, { fill: mark, r: S.key === "cam" ? 16 : 3, shadow: false, border: null });
        drawText(ctx, sentence(b.label), it.x + (it.w - 10) / 2, cy, { font: fonts.cat, color: inkOn(mark), align: "center" });
      }
      continue;
    }
    let x = it.x;
    if (b.tag) { drawText(ctx, b.tag, x, cy, { font: fonts.tag, color: S.key === "blok" && !S.dark ? S.strong : S.sub }); x += it.tagW - 4; }
    drawText(ctx, b.text.replaceAll(" · ", ", "), x, cy, { font: b.type === "message" ? fonts.message : fonts.text, color: S.text });
    ctx.fillStyle = S.line; ctx.fillRect(it.x + it.w + 19, cy - 9, 2, 18);
  }
}
const tickerFonts = (S) => ({ cat: S.F(15, 700), tag: S.F(18, 700), text: S.F(20, S.key === "blok" ? 600 : 500), message: S.F(20, 700) });
/** "GOL KRALLIĞI" → "Gol krallığı". */
const sentence = (s) => { const t = String(s || "").toLocaleLowerCase("tr-TR"); return t.charAt(0).toLocaleUpperCase("tr-TR") + t.slice(1); };

export function drawThemedTicker(ctx, E, snap, theme) {
  const S = skinOf(theme, E.B);
  const st = snap.subtitle;
  const G = tickerGeo(theme);
  const x = G.side;
  const y = E.H - G.bottom - G.h;
  const w = E.W - G.side * 2;
  const { h } = G;
  const phase = rotationPhase({ mode: st.mode, rotate: st.rotate, hasSponsor: Boolean(st.sponsor), everyMin: st.everyMin, seconds: st.seconds, now: E.now, epoch: st.rotateEpoch || st.epoch });
  const sponsor = phase.onSponsor ? st.sponsor : null;
  if (sponsor?.lowerThird) { const img = E.img(sponsor.lowerThird); if (img && drawContain(ctx, img, 0, E.H - 184, E.W, 160)) return; }
  ctx.save();
  const r = S.key === "cam" ? h / 2 : S.key === "neon" ? S.r : 0;
  if (S.key === "cizgi") {
    const g = ctx.createLinearGradient(0, y - 34, 0, y + h); g.addColorStop(0, "rgba(6,6,10,0)"); g.addColorStop(0.42, "rgba(6,6,10,0.78)"); g.addColorStop(1, "rgba(6,6,10,0.9)");
    ctx.fillStyle = g; ctx.fillRect(0, y - 34, w, h + 34);
  } else plate(ctx, x, y, w, h, S, { r });
  ctx.save(); shape(ctx, x, y, w, h, S, r); ctx.clip();
  // Sol: marka
  const bf = S.D(S.key === "cam" ? 19 : 28, 800);
  const logo = E.B.logoPosition !== "off" ? 40 : 0;
  const pad = S.key === "cam" ? 24 : S.key === "cizgi" ? 40 : 26;
  const brandW = pad + logo + (logo ? 12 : 0) + E.M(E.B.brandName, bf) + 24;
  const brandFill = S.bar ? S.strong : S.key === "kesik" ? S.accent : null;
  if (brandFill) { ctx.save(); shape(ctx, x - 20, y, brandW + 20 + h * S.skew, h, { ...S, cut: 0 }, 0); ctx.fillStyle = brandFill; ctx.fill(); ctx.restore(); }
  if (logo) drawContain(ctx, E.img(E.B.logoUrl), x + pad, y + (h - logo) / 2, logo, logo);
  drawText(ctx, E.B.brandName, x + pad + (logo ? logo + 12 : 0), y + h / 2 + 1, { font: bf, color: brandFill ? inkOn(brandFill) : S.text });
  // Sağ: lig ve saat
  const wc = wallClock(E.now);
  const kf = S.D(S.key === "cam" ? 23 : 32, 700);
  const lf = S.F(15, 600);
  const time = st.showClock ? `${wc.hh}:${wc.mm}` : "";
  const league = st.showLeague && st.leagueText ? fitText(st.leagueText.replace(" · ", ", "), 260, lf, E.M) : "";
  const sideW = (time ? E.M("00:00", kf) + 26 : 0) + (league ? E.M(league, lf) + 26 : 0) + (time || league ? (S.key === "cizgi" ? 40 : 22) : 0);
  let rx = x + w - (S.key === "cizgi" ? 40 : 26);
  if (time) { drawText(ctx, time, rx, y + h / 2 + 1, { font: kf, color: S.text, align: "right" }); rx -= E.M("00:00", kf) + 22; }
  if (league) drawText(ctx, league, rx, y + h / 2 + 1, { font: lf, color: S.sub, align: "right" });
  // Orta: kayan içerik
  const x0 = x + brandW + h * S.skew;
  const cw = w - brandW - sideW - h * S.skew - 8;
  ctx.save(); ctx.beginPath(); ctx.rect(x0, y, cw, h); ctx.clip();
  if (sponsor) {
    const nf = S.D(28, 700);
    const nw = E.M(sponsor.name, nf);
    let sx = x0 + Math.max(20, (cw - 170 - nw) / 2);
    roundRect(ctx, sx, y + 8, 150, h - 16, 4); ctx.fillStyle = "#fff"; ctx.fill();
    drawContain(ctx, E.img(sponsor.logo), sx + 12, y + 13, 126, h - 26); sx += 170;
    drawText(ctx, sponsor.name, sx, y + h / 2 + 1, { font: nf, color: S.text });
  } else if (st.blocks.length) {
    const fonts = tickerFonts(S);
    const row = tickerRowLayout(st.blocks.map((b) => (b.type === "cat" ? { ...b, label: sentence(b.label) } : b)), E.M, fonts);
    const copyW = Math.max(row.width, cw);
    const off = tickerOffset({ copyWidth: copyW, speed: st.speed, now: E.now, epoch: st.epoch });
    for (let i = 0; i < 2; i += 1) {
      const dx = x0 - off + i * copyW;
      if (dx > x0 + cw || dx + copyW < x0) continue;
      ctx.save(); ctx.translate(dx, y); tickerRow(ctx, E, S, row, h, x0 - dx, x0 - dx + cw); ctx.restore();
    }
  }
  ctx.restore(); ctx.restore();
  if (S.key === "blok" || S.ledge || S.tiles) { ctx.fillStyle = S.accent; ctx.fillRect(0, y - 4, w, 4); }
  if (S.key === "cizgi") { ctx.fillStyle = S.line; ctx.fillRect(40, y, w - 80, 1.5); }
  ctx.restore();
}

/* ───────── röportaj bandı ───────── */

/** Temalı bant kutuları (saf): solda başlık, konuklar yan yana. */
export function themedInterviewLayout(iv, { W = 1920, H = 1080, lift = 0, theme = "cam", measure, S }) {
  const people = (iv.people || []).slice(0, 4);
  const n = Math.max(1, people.length);
  const size = n > 2 ? 30 : n === 2 ? 36 : 46;
  const nf = S.D(theme === "cam" ? size * 0.74 : size, 700);
  const mf = S.F(n > 2 ? 16 : 19, 600);
  const h = n > 2 ? 96 : 116;
  const photo = theme === "cam" || theme === "cizgi" ? h - 28 : h;
  const maxW = (W - 160) / n - 14;
  const cells = people.map((p) => {
    const sub = [p.role, p.team].filter(Boolean).join(", ");
    const w = Math.min(maxW, Math.max(260, photo + 44 + Math.max(measure(p.name, nf), measure(sub, mf)) + 40 + h * (S.skew || 0) * 2));
    return { p, sub, w };
  });
  let x = 80;
  const y = H - 74 - lift - h;
  for (const c of cells) { c.x = x; x += c.w + 14; }
  return { cells, y, h, photo, nf, mf, titleY: y - 46 };
}

export function drawThemedInterview(ctx, E, snap, theme, { lift = 0 } = {}) {
  const S = skinOf(theme, E.B);
  const iv = snap.interview;
  const L = themedInterviewLayout(iv, { W: E.W, H: E.H, lift, theme: S.key, measure: E.M, S });
  if (!L.cells.length) return;
  const t = (d) => easeOut((E.now - (iv.since || 0) - d) / 520);
  ctx.save();
  L.cells.forEach((c, i) => {
    const e = t(i * 110);
    if (e <= 0) return;
    const { x, w, p } = c;
    const { y, h, photo } = L;
    const col = sideCol(S, p.side);
    const img = E.img(p.image);
    const crest = p.side === "home" ? E.img(snap.logos.home) : p.side === "away" ? E.img(snap.logos.away) : null;
    ctx.save();
    ctx.globalAlpha *= Math.min(1, e * 1.4);
    ctx.beginPath(); ctx.rect(x - 60, y - 40, (w + 120) * e, h + 90); ctx.clip();
    let tx;
    if (S.key === "cizgi") {
      scrim(ctx, x - 40, y - (i ? 0 : 48), w + 60, h + (i ? 0 : 48), i ? 0.4 : 0.68);
      ctx.fillStyle = col; ctx.fillRect(x, y + 8, 5, h - 16);
      tx = x + 24;
      if (imgReady(img)) { drawAvatar(ctx, { x: tx, y: y + 16, d: h - 32, photo: img, bg: S.deep, ring: "#fff", ringW: 2 }); tx += h - 10; }
    } else if (S.key === "cam") {
      plate(ctx, x, y, w, h, S, { r: h / 2 });
      drawAvatar(ctx, { x: x + 14, y: y + 14, d: photo, photo: img, crest, initials: initialsOf(p.name), bg: "rgba(255,255,255,0.12)", ring: col, ringW: 4, family: "Inter, sans-serif" });
      tx = x + 14 + photo + 22;
    } else {
      plate(ctx, x, y, w, h, S);
      ctx.save(); shape(ctx, x, y, w, h, S); ctx.clip();
      const pw = photo + (S.skew ? h * S.skew : 0);
      ctx.fillStyle = col; ctx.fillRect(x, y, pw, h);
      if (!drawCover(ctx, img, x, y, pw, h) && !drawContain(ctx, crest, x + 18, y + 18, pw - 36, h - 36)) drawText(ctx, initialsOf(p.name), x + pw / 2, y + h / 2, { font: S.D(48, 800), color: inkOn(col), align: "center" });
      ctx.fillStyle = col; ctx.fillRect(x + pw, y, 6, h);
      if (S.key === "blok") { ctx.fillStyle = S.body2; ctx.fillRect(x + pw + 6, y + h * 0.62, w, h); }
      ctx.restore();
      tx = x + pw + 28;
    }
    const room = x + w - tx - 24 - h * S.skew;
    const name = E.M(p.name, L.nf) > room ? shortenName(p.name) : p.name;
    drawText(ctx, fitText(name, room, L.nf, E.M), tx, y + h * (c.sub ? (S.key === "blok" ? 0.34 : 0.39) : 0.52), { font: L.nf, color: S.text });
    if (c.sub) drawText(ctx, fitText(c.sub, room, L.mf, E.M), tx, y + h * (S.key === "blok" ? 0.82 : 0.71), { font: L.mf, color: S.sub });
    ctx.restore();
  });
  // Başlık ve sponsor
  const titleFill = S.key === "blok" || S.ledge ? S.strong : S.key === "arena" || S.cut ? S.accent : S.body;
  const title = sentence(iv.title || "Röportaj");
  const tf = S.F(18, 700);
  const tw = E.M(title, tf) + 32;
  ctx.save();
  ctx.globalAlpha *= t(180);
  if (S.key !== "cizgi") plate(ctx, 80, L.titleY, tw, 36, S, { fill: titleFill, r: S.key === "cam" ? 18 : S.glow ? 8 : 0, shadow: false });
  drawText(ctx, title, 80 + (S.key === "cizgi" ? 22 : 16), L.titleY + 19, { font: tf, color: S.key === "cizgi" ? "#fff" : /^#/.test(titleFill) ? inkOn(titleFill) : "#fff" });
  if (iv.sponsor) {
    const sx = 80 + tw + 12;
    roundRect(ctx, sx, L.titleY, 126, 36, S.key === "cam" ? 12 : 2); ctx.fillStyle = "#fff"; ctx.fill();
    if (!drawContain(ctx, E.img(iv.sponsor.logo), sx + 10, L.titleY + 5, 106, 26)) drawText(ctx, fitText(iv.sponsor.name, 106, S.F(14, 700), E.M), sx + 63, L.titleY + 19, { font: S.F(14, 700), color: "#101218", align: "center" });
  }
  ctx.restore();
  ctx.restore();
}
